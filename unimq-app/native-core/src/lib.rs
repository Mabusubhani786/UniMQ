//! Native protected storage for the desktop workbench.

use std::{
    fmt::Write as _,
    fs::{self, DirBuilder, File, OpenOptions},
    io::ErrorKind,
    path::Path,
    time::Duration,
};

#[cfg(unix)]
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt, PermissionsExt};
#[cfg(windows)]
use std::os::windows::fs::MetadataExt;

use rusqlite::{Connection, OpenFlags, OptionalExtension};
use zeroize::Zeroizing;

const APPLICATION_ID: i64 = 0x554e4d51;
const SCHEMA_VERSION: i64 = 1;
const MIGRATION: &str = include_str!("../../app/database/UniMQ_Schema_v1.0.sql");
const KEY_SERVICE: &str = "dev.unimq.desktop.database";

#[derive(Debug, PartialEq, Eq)]
pub enum StoreError {
    UnsafeLocation,
    AlreadyOpen,
    Io,
    VaultUnavailable,
    KeyMissing,
    InvalidKey,
    CipherUnavailable,
    UnreadableDatabase,
    UnsupportedSchema,
    IntegrityCheckFailed,
}

pub struct ProtectedStore {
    db: Connection,
    _owner: File,
}

impl ProtectedStore {
    pub fn open(directory: &Path) -> Result<Self, StoreError> {
        Self::open_with_key(directory, platform_key)
    }

    pub fn schema_version(&self) -> Result<i64, StoreError> {
        self.db
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .map_err(|_| StoreError::UnreadableDatabase)
    }

    pub fn workbench_snapshot(&self) -> Result<Option<(i64, Vec<u8>)>, StoreError> {
        self.db.query_row(
            "SELECT revision, image FROM desktop_workbench WHERE id=1",
            [],
            |row| Ok((row.get(0)?, row.get(1)?)),
        ).optional().map_err(|_| StoreError::UnreadableDatabase)
    }

    pub fn save_workbench_snapshot(&self, revision: i64, image: &[u8]) -> Result<bool, StoreError> {
        if revision < 0 || image.len() > 2 * 1024 * 1024 || !image.starts_with(b"SQLite format 3\0") {
            return Err(StoreError::UnsupportedSchema);
        }
        let changed = if revision == 0 {
            self.db.execute(
                "INSERT INTO desktop_workbench VALUES (1, 1, ?1) ON CONFLICT(id) DO NOTHING",
                [image],
            )
        } else {
            self.db.execute(
                "UPDATE desktop_workbench SET revision=revision+1, image=?1 WHERE id=1 AND revision=?2",
                rusqlite::params![image, revision],
            )
        };
        changed.map(|count| count == 1).map_err(|_| StoreError::UnreadableDatabase)
    }

    fn open_with_key(
        directory: &Path,
        load: impl FnOnce(&Path, bool) -> Result<Zeroizing<Vec<u8>>, StoreError>,
    ) -> Result<Self, StoreError> {
        let mut builder = DirBuilder::new();
        builder.recursive(true);
        #[cfg(unix)]
        builder.mode(0o700);
        builder.create(directory).map_err(|_| StoreError::Io)?;
        let metadata = fs::symlink_metadata(directory).map_err(|_| StoreError::Io)?;
        if !metadata.is_dir() || !is_private(&metadata) {
            return Err(StoreError::UnsafeLocation);
        }
        let directory = directory.canonicalize().map_err(|_| StoreError::Io)?;
        let lock = directory.join("owner.lock");
        private_file_exists(&lock)?;
        let owner = private_open_options()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .open(lock)
            .map_err(|_| StoreError::Io)?;
        owner.try_lock().map_err(|_| StoreError::AlreadyOpen)?;

        let path = directory.join("unimq.sqlite");
        let exists = private_file_exists(&path)?;
        let key = load(&directory, exists)?;
        if key.len() != 32 {
            return Err(StoreError::InvalidKey);
        }
        if !exists {
            private_open_options()
                .write(true)
                .create_new(true)
                .open(&path)
                .map_err(|_| StoreError::Io)?;
        }
        let db = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_NOFOLLOW)
            .map_err(|_| StoreError::UnreadableDatabase)?;
        let mut passphrase = Zeroizing::new(String::with_capacity(64));
        for byte in key.iter() {
            write!(passphrase, "{byte:02x}").map_err(|_| StoreError::InvalidKey)?;
        }
        db.pragma_update(None, "key", passphrase.as_str())
            .map_err(|_| StoreError::InvalidKey)?;
        db.pragma_query_value(None, "cipher_version", |row| row.get::<_, String>(0))
            .map_err(|_| StoreError::CipherUnavailable)?;
        db.busy_timeout(Duration::from_secs(5))
            .map_err(|_| StoreError::Io)?;
        db.execute_batch("PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF; PRAGMA recursive_triggers=ON; PRAGMA synchronous=FULL; PRAGMA temp_store=MEMORY;")
            .map_err(|_| StoreError::UnreadableDatabase)?;

        let (application, version, objects): (i64, i64, i64) = db.query_row(
            "SELECT (SELECT application_id FROM pragma_application_id), (SELECT user_version FROM pragma_user_version), (SELECT count(*) FROM sqlite_schema)",
            [],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        ).map_err(|_| StoreError::UnreadableDatabase)?;
        if (application, version, objects) == (0, 0, 0) {
            db.execute_batch(MIGRATION).map_err(|_| StoreError::UnsupportedSchema)?;
        } else if (application, version) != (APPLICATION_ID, SCHEMA_VERSION) {
            return Err(StoreError::UnsupportedSchema);
        }

        let migration = db.query_row(
            "SELECT name FROM schema_migrations WHERE version=?1",
            [SCHEMA_VERSION],
            |row| row.get::<_, String>(0),
        ).map_err(|_| StoreError::UnsupportedSchema)?;
        if migration != "initial_schema" {
            return Err(StoreError::UnsupportedSchema);
        }
        let integrity: String = db.pragma_query_value(None, "integrity_check", |row| row.get(0))
            .map_err(|_| StoreError::IntegrityCheckFailed)?;
        let foreign_key_error = db.prepare("PRAGMA foreign_key_check")
            .and_then(|mut check| check.exists([])).map_err(|_| StoreError::IntegrityCheckFailed)?;
        let cipher_error = db.prepare("PRAGMA cipher_integrity_check")
            .and_then(|mut check| check.exists([])).map_err(|_| StoreError::IntegrityCheckFailed)?;
        if integrity != "ok" || foreign_key_error || cipher_error {
            return Err(StoreError::IntegrityCheckFailed);
        }
        db.execute_batch(
            "CREATE TABLE IF NOT EXISTS desktop_workbench (
                id INTEGER PRIMARY KEY CHECK(id=1),
                revision INTEGER NOT NULL CHECK(revision>0),
                image BLOB NOT NULL CHECK(length(image)<=2097152)
            ) STRICT;",
        ).map_err(|_| StoreError::UnreadableDatabase)?;
        Ok(Self { db, _owner: owner })
    }
}

fn private_file_exists(path: &Path) -> Result<bool, StoreError> {
    match fs::symlink_metadata(path) {
        Ok(metadata) if metadata.is_file() && is_private(&metadata) => Ok(true),
        Ok(_) => Err(StoreError::UnsafeLocation),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(false),
        Err(_) => Err(StoreError::Io),
    }
}

fn private_open_options() -> OpenOptions {
    let options = OpenOptions::new();
    #[cfg(unix)]
    let options = {
        let mut options = options;
        options.mode(0o600);
        options
    };
    // On Windows, new files inherit the per-user LocalAppData permissions.
    options
}

#[cfg(unix)]
fn is_private(metadata: &fs::Metadata) -> bool {
    metadata.permissions().mode() & 0o077 == 0
}

#[cfg(windows)]
fn is_private(metadata: &fs::Metadata) -> bool {
    const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
    metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT == 0
}

fn generate_key() -> Result<Zeroizing<Vec<u8>>, StoreError> {
    let mut key = Zeroizing::new(vec![0; 32]);
    getrandom::fill(&mut key).map_err(|_| StoreError::VaultUnavailable)?;
    Ok(key)
}

#[cfg(target_os = "macos")]
fn platform_key(directory: &Path, exists: bool) -> Result<Zeroizing<Vec<u8>>, StoreError> {
    use security_framework::os::macos::keychain::SecKeychain;
    use security_framework::passwords::{PasswordOptions, generic_password};
    use security_framework_sys::base::errSecItemNotFound;

    let account = directory.to_str().ok_or(StoreError::UnsafeLocation)?;
    match generic_password(PasswordOptions::new_generic_password(KEY_SERVICE, account)) {
        Ok(key) => Ok(Zeroizing::new(key)),
        Err(error) if error.code() == errSecItemNotFound => {
            if exists {
                return Err(StoreError::KeyMissing);
            }
            let key = generate_key()?;
            SecKeychain::default()
                .and_then(|keychain| keychain.add_generic_password(KEY_SERVICE, account, &key))
                .map_err(|_| StoreError::VaultUnavailable)?;
            Ok(key)
        }
        Err(_) => Err(StoreError::VaultUnavailable),
    }
}

#[cfg(any(target_os = "windows", target_os = "linux"))]
fn platform_key(directory: &Path, exists: bool) -> Result<Zeroizing<Vec<u8>>, StoreError> {
    let account = directory.to_str().ok_or(StoreError::UnsafeLocation)?;
    let entry =
        keyring::Entry::new(KEY_SERVICE, account).map_err(|_| StoreError::VaultUnavailable)?;
    match entry.get_secret() {
        Ok(key) => Ok(Zeroizing::new(key)),
        Err(keyring::Error::NoEntry) if exists => Err(StoreError::KeyMissing),
        Err(keyring::Error::NoEntry) => {
            let key = generate_key()?;
            entry
                .set_secret(&key)
                .map_err(|_| StoreError::VaultUnavailable)?;
            Ok(key)
        }
        Err(_) => Err(StoreError::VaultUnavailable),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn protected_store_initializes_reopens_and_preserves_data_on_rejected_keys() {
        let tmp = tempfile::tempdir().unwrap();
        let directory = tmp.path().join("app-data").join("store");
        let key = |_: &Path, _: bool| Ok(Zeroizing::new(vec![42; 32]));
        assert_eq!(
            ProtectedStore::open_with_key(&directory, |_, exists| {
                assert!(!exists);
                Err(StoreError::VaultUnavailable)
            })
            .err(),
            Some(StoreError::VaultUnavailable)
        );
        assert!(!directory.join("unimq.sqlite").exists());
        let store = ProtectedStore::open_with_key(&directory, key).unwrap();
        assert_eq!(store.schema_version().unwrap(), SCHEMA_VERSION);
        let image = b"SQLite format 3\0workbench-snapshot";
        assert_eq!(store.workbench_snapshot().unwrap(), None);
        assert!(store.save_workbench_snapshot(0, image).unwrap());
        assert!(!store.save_workbench_snapshot(0, image).unwrap());
        assert!(store.save_workbench_snapshot(1, image).unwrap());
        assert!(!store.save_workbench_snapshot(1, image).unwrap());
        store.db.execute("INSERT INTO app_settings VALUES ('test',?1,1,0)", ["\"qualification-canary\""]).unwrap();
        assert_eq!(ProtectedStore::open_with_key(&directory, key).err(), Some(StoreError::AlreadyOpen));
        drop(store);

        let database = directory.join("unimq.sqlite");
        let original = fs::read(&database).unwrap();
        assert!(!original.starts_with(b"SQLite format 3\0"));
        assert!(!original.windows(b"qualification-canary".len()).any(|window| window == b"qualification-canary"));
        assert_eq!(ProtectedStore::open_with_key(&directory, |_, exists| {
            assert!(exists);
            Err(StoreError::KeyMissing)
        }).err(), Some(StoreError::KeyMissing));
        assert!(ProtectedStore::open_with_key(&directory, |_, _| Ok(Zeroizing::new(vec![43; 32]))).is_err());
        assert_eq!(fs::read(database).unwrap(), original);
        let reopened = ProtectedStore::open_with_key(&directory, key).unwrap();
        let value: String = reopened.db.query_row("SELECT json_extract(value_json, '$') FROM app_settings WHERE setting_key='test'", [], |row| row.get(0)).unwrap();
        assert_eq!(value, "qualification-canary");
        assert_eq!(reopened.workbench_snapshot().unwrap(), Some((2, image.to_vec())));
        assert!(!original.windows(image.len()).any(|window| window == image));
    }
}

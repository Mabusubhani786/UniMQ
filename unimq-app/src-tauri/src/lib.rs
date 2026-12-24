use serde::Serialize;
use std::sync::Mutex;
use tauri::{Manager, State};

use unimq_native_core::{ProtectedStore, StoreError};

#[derive(Serialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
struct Readiness {
    state: &'static str,
    schema_version: Option<i64>,
    reason: Option<&'static str>,
}

#[derive(Default)]
struct NativeStorage {
    readiness: Mutex<Option<Readiness>>,
    store: Mutex<Option<ProtectedStore>>,
}

#[tauri::command]
fn storage_readiness(window: tauri::WebviewWindow, storage: State<'_, NativeStorage>) -> Result<Readiness, &'static str> {
    if window.label() != "main" {
        return Err("Storage readiness is scoped to the main window");
    }
    let readiness = storage.readiness.lock().map_err(|_| "Storage is unavailable")?;
    Ok(readiness.clone().unwrap_or(Readiness { state: "opening", ..Readiness::default() }))
}

fn initialize(app: tauri::AppHandle) {
    let state = app.state::<NativeStorage>();
    let result = app
        .path()
        .app_local_data_dir()
        .map_err(|_| StoreError::UnsafeLocation)
        .and_then(|directory| ProtectedStore::open(&directory))
        .and_then(|store| store.schema_version().map(|version| (store, version)));
    let readiness = match result {
        Ok((store, version)) => {
            if let Ok(mut slot) = state.store.lock() {
                *slot = Some(store);
            }
            Readiness {
                state: "ready",
                schema_version: Some(version),
                ..Readiness::default()
            }
        }
        Err(error) => Readiness {
            state: "error",
            schema_version: None,
            reason: Some(match error {
                StoreError::KeyMissing => {
                    "The database key is missing from the system credential store."
                }
                StoreError::VaultUnavailable => {
                    "Unlock or start the system credential store and launch UniMQ again."
                }
                StoreError::AlreadyOpen => "Another UniMQ process owns the local store.",
                _ => "The encrypted store could not be opened safely.",
            }),
        },
    };
    if let Ok(mut slot) = state.readiness.lock() {
        *slot = Some(readiness);
    }
}

pub fn run() {
    tauri::Builder::default()
        .manage(NativeStorage::default())
        .setup(|app| {
            let handle = app.handle().clone();
            tauri::async_runtime::spawn_blocking(move || initialize(handle));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![storage_readiness])
        .run(tauri::generate_context!())
        .expect("Unable to launch UniMQ desktop");
}

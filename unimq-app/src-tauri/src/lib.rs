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

fn with_workbench<T>(
    window: &tauri::WebviewWindow,
    storage: &NativeStorage,
    run: impl FnOnce(&ProtectedStore) -> Result<T, StoreError>,
) -> Result<T, &'static str> {
    if window.label() != "main" {
        return Err("Workspace storage is scoped to the main window.");
    }
    let slot = storage.store.lock().map_err(|_| "Workspace storage is unavailable.")?;
    let store = slot.as_ref().ok_or("Workspace storage is unavailable.")?;
    run(store).map_err(|_| "The encrypted workspace database could not be accessed.")
}

#[tauri::command]
async fn workbench_snapshot(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
) -> Result<Option<(i64, Vec<u8>)>, &'static str> {
    tauri::async_runtime::spawn_blocking(move || {
        let storage = app.state::<NativeStorage>();
        with_workbench(&window, &storage, ProtectedStore::workbench_snapshot)
    }).await.map_err(|_| "Workspace storage is unavailable.")?
}

#[tauri::command]
async fn save_workbench_snapshot(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
    revision: i64,
    image: Vec<u8>,
) -> Result<bool, &'static str> {
    tauri::async_runtime::spawn_blocking(move || {
        let storage = app.state::<NativeStorage>();
        with_workbench(&window, &storage, |store| store.save_workbench_snapshot(revision, &image))
    }).await.map_err(|_| "Workspace storage is unavailable.")?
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
        .invoke_handler(tauri::generate_handler![storage_readiness, workbench_snapshot, save_workbench_snapshot])
        .run(tauri::generate_context!())
        .expect("Unable to launch UniMQ desktop");
}

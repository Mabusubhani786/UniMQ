fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new().commands(&["storage_readiness", "workbench_snapshot", "save_workbench_snapshot"]),
        ),
    )
    .expect("Unable to prepare UniMQ desktop permissions");
}

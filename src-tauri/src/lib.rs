//! Ferrofin Admin Android (Tauri v2) library entry point.

pub mod client;
pub mod commands;
pub mod profiles;

use tauri::Manager as _;
use tokio::sync::Mutex;

use crate::client::FerrofinHttpClient;
use crate::commands::AppState;
use crate::profiles::ProfileStore;

/// Launches the Tauri v2 application on Android and Desktop.
///
/// # Panics
///
/// Panics only if Tauri fails to boot or the TLS HTTP client cannot initialize.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("ferrofin-admin"));
            let store = ProfileStore::load(&data_dir);
            let http = FerrofinHttpClient::new().map_err(std::io::Error::other)?;
            app.manage(AppState {
                store: Mutex::new(store),
                http,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::test_connection,
            commands::api_request,
            commands::api_fetch_image,
            commands::list_profiles,
            commands::save_profile,
            commands::delete_profile,
            commands::set_active_profile,
            commands::set_theme,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Ferrofin Admin");
}

//! Tauri IPC commands exposed to the mobile frontend.

use serde::Serialize;
use serde_json::Value;
use tauri::State;
use tokio::sync::Mutex;

use crate::client::{ApiResponseOutput, FerrofinHttpClient, HttpRequestSpec, ImageBytesOutput};
use crate::profiles::{ProfileStore, ProfileStorePublic, SaveProfileInput};

/// Shared application state managed by Tauri.
pub struct AppState {
    pub store: Mutex<ProfileStore>,
    pub http: FerrofinHttpClient,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerTestResult {
    pub server_name: String,
    pub version: String,
    pub server_id: String,
    pub normalized_url: String,
}

#[tauri::command]
pub async fn test_connection(
    state: State<'_, AppState>,
    server_url: String,
    api_key: String,
) -> Result<ServerTestResult, String> {
    let normalized_url = crate::client::normalize_server_url(&server_url)?;
    let device_id = {
        let guard = state.store.lock().await;
        guard.device_id().to_owned()
    };
    let spec = HttpRequestSpec {
        method: "GET".to_owned(),
        path: "/System/Info".to_owned(),
        query: Vec::new(),
        body: None,
        timeout_ms: Some(15_000),
        expect_text: false,
        server_url: None,
        api_key: None,
    };
    let resp = state
        .http
        .request(&normalized_url, &api_key, &device_id, &spec)
        .await?;
    let server_name = resp
        .data
        .get("ServerName")
        .and_then(Value::as_str)
        .unwrap_or("Ferrofin")
        .to_owned();
    let version = resp
        .data
        .get("Version")
        .and_then(Value::as_str)
        .unwrap_or("unknown")
        .to_owned();
    let server_id = resp
        .data
        .get("Id")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_owned();
    Ok(ServerTestResult {
        server_name,
        version,
        server_id,
        normalized_url,
    })
}

#[tauri::command]
pub async fn api_request(
    state: State<'_, AppState>,
    req: HttpRequestSpec,
) -> Result<ApiResponseOutput, String> {
    let (server_url, api_key, device_id) = {
        let guard = state.store.lock().await;
        let device_id = guard.device_id().to_owned();
        if let (Some(url), Some(key)) = (&req.server_url, &req.api_key) {
            (url.clone(), key.clone(), device_id)
        } else {
            let active = guard
                .active_profile()
                .ok_or_else(|| "尚未登录服务器，请先填写服务器地址和管理员 API Key".to_owned())?;
            (active.server_url.clone(), active.api_key.clone(), device_id)
        }
    };
    state
        .http
        .request(&server_url, &api_key, &device_id, &req)
        .await
}

#[tauri::command]
pub async fn api_fetch_image(
    state: State<'_, AppState>,
    path: String,
    query: Option<Vec<(String, String)>>,
) -> Result<ImageBytesOutput, String> {
    let (server_url, api_key, device_id) = {
        let guard = state.store.lock().await;
        let device_id = guard.device_id().to_owned();
        let active = guard
            .active_profile()
            .ok_or_else(|| "尚未登录服务器".to_owned())?;
        (active.server_url.clone(), active.api_key.clone(), device_id)
    };
    state
        .http
        .fetch_image(
            &server_url,
            &api_key,
            &device_id,
            &path,
            query.as_deref().unwrap_or(&[]),
        )
        .await
}

#[tauri::command]
pub async fn list_profiles(state: State<'_, AppState>) -> Result<ProfileStorePublic, String> {
    let guard = state.store.lock().await;
    Ok(guard.public_view())
}

#[tauri::command]
pub async fn save_profile(
    state: State<'_, AppState>,
    input: SaveProfileInput,
) -> Result<ProfileStorePublic, String> {
    let mut guard = state.store.lock().await;
    guard.save_profile(input)
}

#[tauri::command]
pub async fn delete_profile(
    state: State<'_, AppState>,
    id: String,
) -> Result<ProfileStorePublic, String> {
    let mut guard = state.store.lock().await;
    guard.delete_profile(&id)
}

#[tauri::command]
pub async fn set_active_profile(
    state: State<'_, AppState>,
    id: String,
) -> Result<ProfileStorePublic, String> {
    let mut guard = state.store.lock().await;
    guard.set_active(&id)
}

#[tauri::command]
pub async fn set_theme(state: State<'_, AppState>, theme: String) -> Result<String, String> {
    let mut guard = state.store.lock().await;
    guard.set_theme(&theme)
}

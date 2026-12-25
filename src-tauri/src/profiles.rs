//! Local multi-server profile store persisted privately in the app data directory.

use std::fmt;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::client::normalize_server_url;

/// Stored server connection profile. Raw `api_key` is redacted in `Debug`.
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerProfile {
    pub id: String,
    pub name: String,
    pub server_url: String,
    pub api_key: String,
    pub created_at_ms: u64,
}

impl fmt::Debug for ServerProfile {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("ServerProfile")
            .field("id", &self.id)
            .field("name", &self.name)
            .field("server_url", &self.server_url)
            .field("api_key", &mask_api_key(&self.api_key))
            .field("created_at_ms", &self.created_at_ms)
            .finish()
    }
}

/// Safe projection returned to the WebView (raw API key never leaves Rust).
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PublicProfile {
    pub id: String,
    pub name: String,
    pub server_url: String,
    pub api_key_masked: String,
    pub created_at_ms: u64,
}

impl From<&ServerProfile> for PublicProfile {
    fn from(p: &ServerProfile) -> Self {
        Self {
            id: p.id.clone(),
            name: p.name.clone(),
            server_url: p.server_url.clone(),
            api_key_masked: mask_api_key(&p.api_key),
            created_at_ms: p.created_at_ms,
        }
    }
}

/// Input payload when saving or updating a server profile.
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveProfileInput {
    #[serde(default)]
    pub id: Option<String>,
    pub name: String,
    pub server_url: String,
    pub api_key: String,
}

/// Public snapshot of stored profiles and app preferences.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileStorePublic {
    pub profiles: Vec<PublicProfile>,
    pub active_profile_id: Option<String>,
    pub theme: String,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoreFile {
    #[serde(default)]
    profiles: Vec<ServerProfile>,
    #[serde(default)]
    active_profile_id: Option<String>,
    #[serde(default = "default_theme")]
    theme: String,
    #[serde(default = "new_device_id")]
    device_id: String,
}

fn default_theme() -> String {
    "cyanrose".to_owned()
}

fn new_device_id() -> String {
    format!("ferrofin-admin-{}", Uuid::new_v4().simple())
}

fn now_ms() -> u64 {
    let ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_millis());
    u64::try_from(ms).unwrap_or(u64::MAX)
}

/// Masks an API key down to prefix + suffix for UI display and logs.
#[must_use]
pub fn mask_api_key(key: &str) -> String {
    let chars: Vec<char> = key.trim().chars().collect();
    if chars.len() <= 8 {
        return "••••••••".to_owned();
    }
    let head: String = chars[..4].iter().collect();
    let tail: String = chars[chars.len() - 4..].iter().collect();
    format!("{head}••••{tail}")
}

/// Persisted store for server profiles and UI theme preference.
pub struct ProfileStore {
    path: PathBuf,
    data: StoreFile,
}

impl ProfileStore {
    pub fn load(dir: &Path) -> Self {
        let path = dir.join("profiles.json");
        let data = fs::read_to_string(&path)
            .ok()
            .and_then(|raw| serde_json::from_str::<StoreFile>(&raw).ok())
            .unwrap_or_else(|| StoreFile {
                profiles: Vec::new(),
                active_profile_id: None,
                theme: default_theme(),
                device_id: new_device_id(),
            });
        Self { path, data }
    }

    pub fn device_id(&self) -> &str {
        &self.data.device_id
    }

    pub fn public_view(&self) -> ProfileStorePublic {
        ProfileStorePublic {
            profiles: self.data.profiles.iter().map(PublicProfile::from).collect(),
            active_profile_id: self.data.active_profile_id.clone(),
            theme: self.data.theme.clone(),
        }
    }

    pub fn active_profile(&self) -> Option<&ServerProfile> {
        let id = self.data.active_profile_id.as_deref()?;
        self.data.profiles.iter().find(|p| p.id == id)
    }

    pub fn save_profile(&mut self, input: SaveProfileInput) -> Result<ProfileStorePublic, String> {
        let server_url = normalize_server_url(&input.server_url)?;
        let api_key = input.api_key.trim().to_owned();
        if api_key.is_empty() {
            return Err("管理员 API Key 不能为空".to_owned());
        }
        let name = if input.name.trim().is_empty() {
            server_url
                .trim_start_matches("https://")
                .trim_start_matches("http://")
                .to_owned()
        } else {
            input.name.trim().to_owned()
        };

        let target_id = if let Some(id) = input.id.filter(|s| !s.trim().is_empty()) {
            if let Some(existing) = self.data.profiles.iter_mut().find(|p| p.id == id) {
                existing.name = name;
                existing.server_url = server_url;
                existing.api_key = api_key;
            } else {
                self.data.profiles.push(ServerProfile {
                    id: id.clone(),
                    name,
                    server_url,
                    api_key,
                    created_at_ms: now_ms(),
                });
            }
            id
        } else if let Some(existing) = self
            .data
            .profiles
            .iter_mut()
            .find(|p| p.server_url.eq_ignore_ascii_case(&server_url))
        {
            existing.name = name;
            existing.api_key = api_key;
            existing.id.clone()
        } else {
            let id = Uuid::new_v4().to_string();
            self.data.profiles.push(ServerProfile {
                id: id.clone(),
                name,
                server_url,
                api_key,
                created_at_ms: now_ms(),
            });
            id
        };

        self.data.active_profile_id = Some(target_id);
        self.persist()?;
        Ok(self.public_view())
    }

    pub fn set_active(&mut self, id: &str) -> Result<ProfileStorePublic, String> {
        if id.trim().is_empty() {
            self.data.active_profile_id = None;
            self.persist()?;
            return Ok(self.public_view());
        }
        if !self.data.profiles.iter().any(|p| p.id == id) {
            return Err("未找到对应的服务器配置".to_owned());
        }
        self.data.active_profile_id = Some(id.to_owned());
        self.persist()?;
        Ok(self.public_view())
    }

    pub fn delete_profile(&mut self, id: &str) -> Result<ProfileStorePublic, String> {
        self.data.profiles.retain(|p| p.id != id);
        if self.data.active_profile_id.as_deref() == Some(id) {
            self.data.active_profile_id = self.data.profiles.first().map(|p| p.id.clone());
        }
        self.persist()?;
        Ok(self.public_view())
    }

    pub fn set_theme(&mut self, theme: &str) -> Result<String, String> {
        let normalized = match theme.trim().to_ascii_lowercase().as_str() {
            "dark" => "dark",
            _ => "cyanrose",
        };
        self.data.theme = normalized.to_owned();
        self.persist()?;
        Ok(self.data.theme.clone())
    }

    fn persist(&self) -> Result<(), String> {
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("创建配置目录失败: {e}"))?;
        }
        let raw =
            serde_json::to_string_pretty(&self.data).map_err(|e| format!("序列化配置失败: {e}"))?;
        let tmp = self.path.with_extension("json.tmp");
        fs::write(&tmp, raw).map_err(|e| format!("写入配置失败: {e}"))?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt as _;
            let _ = fs::set_permissions(&tmp, fs::Permissions::from_mode(0o600));
        }
        fs::rename(&tmp, &self.path).map_err(|e| format!("保存配置失败: {e}"))?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_profiles_and_masks_debug() {
        let dir = tempfile::tempdir().unwrap();
        let mut store = ProfileStore::load(dir.path());
        let saved = store
            .save_profile(SaveProfileInput {
                id: None,
                name: "演示主服".to_owned(),
                server_url: "media.example.com/web/".to_owned(),
                api_key: "secret-key-abcdef123456".to_owned(),
            })
            .unwrap();
        assert_eq!(saved.profiles.len(), 1);
        assert_eq!(saved.profiles[0].server_url, "https://media.example.com");
        assert!(!saved.profiles[0].api_key_masked.contains("abcdef"));

        let dbg = format!("{:?}", store.active_profile().unwrap());
        assert!(!dbg.contains("secret-key-abcdef123456"));

        let reloaded = ProfileStore::load(dir.path());
        assert_eq!(reloaded.public_view().profiles.len(), 1);
        assert_eq!(
            reloaded.active_profile().unwrap().api_key,
            "secret-key-abcdef123456"
        );
    }

    #[test]
    fn falls_back_active_profile_on_delete() {
        let dir = tempfile::tempdir().unwrap();
        let mut store = ProfileStore::load(dir.path());
        let first = store
            .save_profile(SaveProfileInput {
                id: None,
                name: "A".to_owned(),
                server_url: "https://a.example.com".to_owned(),
                api_key: "key-aaaa11112222".to_owned(),
            })
            .unwrap();
        let id_a = first.active_profile_id.unwrap();
        let second = store
            .save_profile(SaveProfileInput {
                id: None,
                name: "B".to_owned(),
                server_url: "https://b.example.com".to_owned(),
                api_key: "key-bbbb33334444".to_owned(),
            })
            .unwrap();
        let id_b = second.active_profile_id.unwrap();
        let after = store.delete_profile(&id_b).unwrap();
        assert_eq!(after.active_profile_id.as_deref(), Some(id_a.as_str()));
    }

    #[test]
    fn masks_api_key_cleanly() {
        assert_eq!(mask_api_key("short"), "••••••••");
        assert_eq!(mask_api_key("1234567890abcdef"), "1234••••cdef");
    }
}

//! Pure-Rust Ferrofin HTTP transport using `reqwest` (`rustls-tls`).
//!
//! All API requests from the mobile UI route through here so:
//! - Android never hits browser CORS limits,
//! - the administrator API key stays inside Rust memory/storage, and
//! - timeouts and error redaction are enforced uniformly.

use std::time::Duration;

use base64::Engine as _;
use reqwest::header::{HeaderMap, HeaderValue, ACCEPT, AUTHORIZATION, CONTENT_TYPE};
use reqwest::{Client, Method};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use url::Url;

const DEFAULT_TIMEOUT_MS: u64 = 30_000;
const MIN_TIMEOUT_MS: u64 = 3_000;
const MAX_TIMEOUT_MS: u64 = 180_000;

/// Incoming IPC payload for `api_request`.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpRequestSpec {
    pub method: String,
    pub path: String,
    #[serde(default)]
    pub query: Vec<(String, String)>,
    #[serde(default)]
    pub body: Option<Value>,
    #[serde(default)]
    pub timeout_ms: Option<u64>,
    #[serde(default)]
    pub expect_text: bool,
    #[serde(default)]
    pub server_url: Option<String>,
    #[serde(default)]
    pub api_key: Option<String>,
}

/// Outgoing IPC response for `api_request`.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiResponseOutput {
    pub status: u16,
    pub content_type: String,
    pub data: Value,
}

/// Outgoing IPC response for `api_fetch_image`.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageBytesOutput {
    pub mime_type: String,
    pub data_base64: String,
}

/// Normalizes a user-supplied Ferrofin server URL.
///
/// - Trims whitespace and rejects empty/non-HTTP(S) schemes.
/// - Defaults bare hostnames (`media.example.com`) to `https://`.
/// - Strips trailing `/web`, `/web/index.html`, and trailing slashes.
pub fn normalize_server_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("请输入服务器地址".to_owned());
    }
    let with_scheme = if trimmed.contains("://") {
        trimmed.to_owned()
    } else {
        format!("https://{trimmed}")
    };
    let mut parsed =
        Url::parse(&with_scheme).map_err(|err| format!("服务器地址格式无效: {err}"))?;
    match parsed.scheme() {
        "http" | "https" => {}
        other => return Err(format!("仅支持 http:// 或 https:// 协议，收到 {other}://")),
    }
    if parsed.host_str().is_none_or(str::is_empty) {
        return Err("服务器地址缺少主机名".to_owned());
    }
    parsed.set_query(None);
    parsed.set_fragment(None);

    let mut path = parsed.path().trim_end_matches('/').to_owned();
    for suffix in ["/web/index.html", "/web"] {
        if let Some(stripped) = path.strip_suffix(suffix) {
            path = stripped.trim_end_matches('/').to_owned();
            break;
        }
    }
    parsed.set_path(&path);
    Ok(parsed.as_str().trim_end_matches('/').to_owned())
}

/// Clamps per-call timeout to `[3s, 180s]`, defaulting to `30s`.
#[must_use]
pub fn clamp_timeout_ms(timeout_ms: Option<u64>) -> u64 {
    timeout_ms
        .unwrap_or(DEFAULT_TIMEOUT_MS)
        .clamp(MIN_TIMEOUT_MS, MAX_TIMEOUT_MS)
}

/// Builds the standard Jellyfin/Ferrofin `Authorization` client header.
#[must_use]
pub fn build_auth_header(device_id: &str) -> String {
    let safe_id: String = device_id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    let id = if safe_id.is_empty() {
        "ferrofin-android".to_owned()
    } else {
        safe_id
    };
    format!(
        "MediaBrowser Client=\"Ferrofin Admin\", Device=\"Android\", DeviceId=\"{id}\", Version=\"{}\"",
        env!("CARGO_PKG_VERSION")
    )
}

/// Removes any raw API key occurrences from error strings before returning them.
#[must_use]
pub fn redact_secret(text: &str, api_key: &str) -> String {
    let trimmed = api_key.trim();
    if trimmed.is_empty() {
        return text.to_owned();
    }
    text.replace(trimmed, "***")
}

/// Reusable async HTTP client for Ferrofin admin calls.
#[derive(Clone)]
pub struct FerrofinHttpClient {
    http: Client,
}

impl FerrofinHttpClient {
    pub fn new() -> Result<Self, String> {
        let http = Client::builder()
            .user_agent(format!(
                "Ferrofin-Admin-Android/{}",
                env!("CARGO_PKG_VERSION")
            ))
            .pool_idle_timeout(Duration::from_secs(60))
            .build()
            .map_err(|err| format!("初始化 HTTP 客户端失败: {err}"))?;
        Ok(Self { http })
    }

    fn build_url(server_url: &str, path: &str, query: &[(String, String)]) -> Result<Url, String> {
        let base = normalize_server_url(server_url)?;
        let clean_path = if path.starts_with('/') {
            path.to_owned()
        } else {
            format!("/{path}")
        };
        let mut url =
            Url::parse(&format!("{base}{clean_path}")).map_err(|e| format!("无效请求路径: {e}"))?;
        if !query.is_empty() {
            let mut pairs = url.query_pairs_mut();
            for (k, v) in query {
                pairs.append_pair(k, v);
            }
        }
        Ok(url)
    }

    fn build_headers(api_key: &str, device_id: &str) -> Result<HeaderMap, String> {
        let key = api_key.trim();
        if key.is_empty() {
            return Err("请输入管理员 API Key".to_owned());
        }
        let mut headers = HeaderMap::new();
        headers.insert(
            "x-emby-token",
            HeaderValue::from_str(key).map_err(|_| "API Key 包含非法字符".to_owned())?,
        );
        let auth = build_auth_header(device_id);
        headers.insert(
            AUTHORIZATION,
            HeaderValue::from_str(&auth).map_err(|_| "认证头构造失败".to_owned())?,
        );
        Ok(headers)
    }

    pub async fn request(
        &self,
        server_url: &str,
        api_key: &str,
        device_id: &str,
        spec: &HttpRequestSpec,
    ) -> Result<ApiResponseOutput, String> {
        let method = Method::from_bytes(spec.method.trim().to_ascii_uppercase().as_bytes())
            .map_err(|_| format!("不支持的 HTTP 方法: {}", spec.method))?;
        let url = Self::build_url(server_url, &spec.path, &spec.query)?;
        let mut headers = Self::build_headers(api_key, device_id)?;
        if !spec.expect_text {
            headers.insert(
                ACCEPT,
                HeaderValue::from_static("application/json, text/plain;q=0.8"),
            );
        }

        let timeout = Duration::from_millis(clamp_timeout_ms(spec.timeout_ms));
        let mut builder = self
            .http
            .request(method, url)
            .headers(headers)
            .timeout(timeout);
        if let Some(body) = &spec.body {
            builder = builder.header(CONTENT_TYPE, "application/json").json(body);
        }

        let resp = builder
            .send()
            .await
            .map_err(|err| redact_secret(&format!("网络请求失败: {err}"), api_key))?;
        let status = resp.status().as_u16();
        let content_type = resp
            .headers()
            .get(CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .to_owned();
        let raw_bytes = resp
            .bytes()
            .await
            .map_err(|err| redact_secret(&format!("读取响应失败: {err}"), api_key))?;
        let text = String::from_utf8_lossy(&raw_bytes).into_owned();

        if status >= 400 {
            let summary = extract_error_summary(status, &text, api_key);
            return Err(summary);
        }

        if raw_bytes.is_empty() || status == 204 {
            return Ok(ApiResponseOutput {
                status,
                content_type,
                data: Value::Null,
            });
        }

        if spec.expect_text {
            return Ok(ApiResponseOutput {
                status,
                content_type,
                data: Value::String(text),
            });
        }

        let data = serde_json::from_slice::<Value>(&raw_bytes).unwrap_or(Value::String(text));
        Ok(ApiResponseOutput {
            status,
            content_type,
            data,
        })
    }

    pub async fn fetch_image(
        &self,
        server_url: &str,
        api_key: &str,
        device_id: &str,
        path: &str,
        query: &[(String, String)],
    ) -> Result<ImageBytesOutput, String> {
        let url = Self::build_url(server_url, path, query)?;
        let headers = Self::build_headers(api_key, device_id)?;
        let resp = self
            .http
            .get(url)
            .headers(headers)
            .timeout(Duration::from_secs(30))
            .send()
            .await
            .map_err(|err| redact_secret(&format!("加载图片失败: {err}"), api_key))?;
        let status = resp.status().as_u16();
        let mime_type = resp
            .headers()
            .get(CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.split(';').next())
            .unwrap_or("image/jpeg")
            .trim()
            .to_owned();
        let bytes = resp
            .bytes()
            .await
            .map_err(|err| redact_secret(&format!("读取图片失败: {err}"), api_key))?;
        if status >= 400 {
            return Err(format!("图片请求返回 HTTP {status}"));
        }
        let data_base64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
        Ok(ImageBytesOutput {
            mime_type,
            data_base64,
        })
    }
}

fn extract_error_summary(status: u16, raw_body: &str, api_key: &str) -> String {
    let clean = redact_secret(raw_body.trim(), api_key);
    if status == 401 {
        return "认证失败 (HTTP 401)：API Key 无效或已失效".to_owned();
    }
    if status == 403 {
        return "权限不足 (HTTP 403)：需要管理员 API Key".to_owned();
    }
    if let Ok(json) = serde_json::from_str::<Value>(&clean) {
        for key in ["error", "Error", "title", "Title", "message", "Message"] {
            if let Some(msg) = json.get(key).and_then(Value::as_str) {
                if !msg.trim().is_empty() {
                    return format!("HTTP {status}: {}", truncate_chars(msg.trim(), 220));
                }
            }
        }
    }
    if clean.starts_with('<') {
        return format!("服务端或反代返回 HTTP {status}（HTML 错误页）");
    }
    if clean.is_empty() {
        return format!("请求失败 (HTTP {status})");
    }
    format!("HTTP {status}: {}", truncate_chars(&clean, 220))
}

fn truncate_chars(s: &str, max: usize) -> String {
    let mut out: String = s.chars().take(max).collect();
    if s.chars().count() > max {
        out.push('…');
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_server_urls() {
        assert_eq!(
            normalize_server_url("media.example.com").unwrap(),
            "https://media.example.com"
        );
        assert_eq!(
            normalize_server_url("  https://media.example.com/web/  ").unwrap(),
            "https://media.example.com"
        );
        assert_eq!(
            normalize_server_url("https://media.example.com/web/index.html").unwrap(),
            "https://media.example.com"
        );
        assert_eq!(
            normalize_server_url("http://192.168.1.10:8096/").unwrap(),
            "http://192.168.1.10:8096"
        );
        assert_eq!(
            normalize_server_url("https://media.example.com/ferrofin/").unwrap(),
            "https://media.example.com/ferrofin"
        );
    }

    #[test]
    fn rejects_invalid_urls() {
        assert!(normalize_server_url("").is_err());
        assert!(normalize_server_url("ftp://example.com").is_err());
    }

    #[test]
    fn redacts_api_key_in_errors() {
        let key = "super-secret-token-9988";
        let raw = format!("upstream echoed {key} in failure");
        let msg = extract_error_summary(500, &raw, key);
        assert!(!msg.contains(key));
        assert!(msg.contains("***"));
    }

    #[test]
    fn respects_custom_timeout_clamp() {
        assert_eq!(clamp_timeout_ms(None), 30_000);
        assert_eq!(clamp_timeout_ms(Some(500)), 3_000);
        assert_eq!(clamp_timeout_ms(Some(120_000)), 120_000);
        assert_eq!(clamp_timeout_ms(Some(999_999)), 180_000);
    }

    #[test]
    fn builds_mediabrowser_headers() {
        let hdr = build_auth_header("abc-123");
        assert!(hdr.contains("Client=\"Ferrofin Admin\""));
        assert!(hdr.contains("DeviceId=\"abc-123\""));
    }
}

# Ferrofin Admin Android — Design Spec

Date: 2026-12-25
Status: Approved (approach & scope approved by user: Tauri v2 Android + standalone repository `RenMu-V/ferrofin-admin-android`)

## 1. Intent & Why

Provide a standalone Android administration app built with Rust so the operator can manage every server-side Ferrofin administrator feature directly from a phone—without relying on a mobile browser (especially useful when regular web login is restricted or when operating on the go).

Entry login must stay frictionless: choose `https://` or `http://`, then enter **only** the Ferrofin server host (e.g. `media.example.com` or `192.168.1.10:8096`) and an **Administrator API Key** (`X-Emby-Token`). Verified in `ferrofin-api/src/auth.rs`, an API key satisfies `RequireAdmin`, `RequireAdminWithDefault`, and `is_administrator_identity` across all 29 admin handler modules and bypasses the non-admin web-login guard.

## 2. Goals, Non-Goals, Anti-Goals

### Goals
- **Login & Multi-Server Profiles**: URL + API Key login with live `/System/Info` verification; save, switch, edit, and delete multiple server profiles locally in app-private storage.
- **Full Admin Coverage**: Cover every Ferrofin administrator capability from mobile:
  1. **总览 (Overview)**: Server info & version, storage info, live sessions (send message, force stop playback), activity log feed, server log list & reader, restart & shutdown (with confirmation).
  2. **媒体库与动态封面 (Libraries & Cover Generator)**: Virtual folder list, real-time scan progress %, scan all / scan single library, add / rename / remove library, edit paths & library options, and full **16-style dynamic cover generator** (`/Ferrofin/LibraryCover/*`: static 1080p JPEG, animated WebP/GIF, duration/FPS, titles, 9 fonts, accent color, blur/tint, non-repeating shuffle, live preview, one-tap apply).
  3. **播放统计、用户与设备 (Users & Playback Stats)**:
     - Playback stats (`/Ferrofin/Playback/{Overview,Live,Users,Users/{id},Items,Items/{id}}`): live streams, KPI tiles, date range filter, top items, top users, drill-down.
     - Users (`/Users`, `/Users/New`, `/Users/{id}/Policy`, `/Users/Password`, `DELETE /Users/{id}`): create/delete user, password reset/update, disable account, admin toggle, transcoding permissions (video/audio/remux), max active sessions, library folder access.
     - Devices (`/Devices`, `DELETE /Devices?id=...`): list & revoke.
  4. **系统设置、安全、任务与插件 (System & Extensions)**:
     - Web login control (`/Ferrofin/WebAccess`: allow/block non-admin web login).
     - Server configuration (`/System/Configuration`, `/System/Configuration/network`, `/System/Configuration/encoding`, `/Ferrofin/Settings`, plus generic named config key viewer/editor `/System/Configuration/{key}` so 100% of server config keys are accessible).
     - Branding (`/System/Configuration/Branding`: login disclaimer, custom CSS, splashscreen).
     - API Keys (`/Auth/Keys`: list, copy, create, revoke).
     - Backups (`/Backup`, `/Backup/Create`, `/Backup/Restore`).
     - Scheduled Tasks (`/ScheduledTasks`, `/ScheduledTasks/Running/{id}`: progress, start/stop, triggers).
     - Plugins & Repositories (`/Plugins`, enable/disable/uninstall, `/Plugins/{id}/Configuration` structured & JSON editor, `/Plugins/{id}/HttpOrigins`, `/Repositories`, `/Packages`).
- **Matching Web Theme**: Light porcelain off-white (`#f6f8f9`) + pure white cards (`#ffffff`) + Cyan (`#1496a8`) / Slate Gray (`#5b6875`) / Rose Pink (`#e06b92`) accents, ambient radial wash, cyan-to-pink brand bar, plus an in-app toggle for Classic Dark mode.
- **Zero Local Build on arm1**: All Rust tests, lints (`clippy`, `fmt`), frontend builds, and signed Android APK builds run exclusively on GitHub Actions (`ubuntu-latest`).

### Non-Goals
- Media playback / video player (the user already uses Yamby / Infuse / VidHub / SenPlayer).
- Username/password end-user login (admin API key only, per user request).
- iOS build (Android APK only).

### Anti-Goals
- Never expose or log raw API keys in UI error banners, Rust `Debug` output, or git/CI logs.
- Never ship an unsigned APK that Android refuses to install.
- Never require CORS headers on the Ferrofin server (all HTTP calls go through Rust `reqwest`).

## 3. Approaches Considered

| Approach | Trade-offs | Decision |
|---|---|---|
| **A. Tauri v2 Android** (Rust core + embedded mobile web UI) | Rust owns all HTTPS transport (`reqwest` + `rustls`), URL normalization, header injection, profile persistence, and native Android packaging; UI matches the exact `cyanrose` CSS palette, renders Animated WebP/GIF previews natively, supports Chinese IME cleanly, and ships a signed arm64 APK (~10–15 MB) via GitHub Actions. | **Selected by user** |
| **B. Pure Rust UI** (Dioxus Mobile / Slint / egui Android) | 100% Rust code, but Android Chinese IME, Animated WebP playback, mobile scroll physics, and complex dynamic forms/plugin configs require disproportionate effort and diverge visually from the web theme. | Rejected |

**Repository Placement**: Standalone GitHub repository `RenMu-V/ferrofin-admin-android` (local clone at `/home/ferrofin-admin-android`) so Android SDK/NDK/APK CI is completely isolated from the Ferrofin server repo.

## 4. Technical Architecture

- **Rust Core (`src-tauri/`)**:
  - `tauri = "2"`, `reqwest` (`rustls-tls`, `json`), `serde`, `serde_json`, `tokio`, `base64`, `url`.
  - `client.rs`: Normalizes server URL (adds `https://` if missing, strips trailing `/`), builds `X-Emby-Token` + `Authorization: MediaBrowser Client="Ferrofin Admin", Device="Android", DeviceId="<stable>", Version="<pkg>"`, executes arbitrary JSON/text/binary requests with bounded timeouts (30s default, 180s for cover generation/backup), never leaks tokens in errors.
  - `profiles.rs`: Atomic JSON persistence in app-private data dir (`profiles.json`, `0600` on Unix), storing server profiles (`id`, `name`, `server_url`, `api_key`, `created_at`), `active_profile_id`, and `theme` (`"cyanrose"` | `"dark"`). Custom `Debug` redacts `api_key`.
  - `commands.rs`: Clean Tauri IPC surface (`test_connection`, `api_request`, `api_fetch_image`, `list_profiles`, `save_profile`, `delete_profile`, `set_active_profile`, `get_prefs`, `set_prefs`).
- **Mobile UI (`src/`)**:
  - React 19 + TypeScript + Vite 6 + `lucide-react` + Vitest.
  - Exact `cyanrose` CSS variables mirrored from Ferrofin's `web-themes/cyanrose/theme.scss`, plus dark mode, `100dvh` layout, safe-area padding, and 5-tab mobile navigation (`总览`, `媒体库`, `统计`, `用户`, `系统`).
- **CI & Signed Release APK (`.github/workflows/android-apk.yml`)**:
  - Runs `cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo test`, `npm test`, `npm run build`.
  - Builds `aarch64-linux-android` APK via Tauri v2 CLI + signs with persistent Android keystore stored in GitHub Actions secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASS`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASS`) so future APK updates install cleanly in-place without uninstalling.
  - Uploads APK artifact and publishes GitHub Release on `v*` tags / manual dispatch.

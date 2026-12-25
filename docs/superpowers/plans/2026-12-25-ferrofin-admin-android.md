# Ferrofin Admin Android Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and publish a standalone Rust (Tauri v2 Android) mobile administrator app (`RenMu-V/ferrofin-admin-android`) that logs in with only a server URL + admin API key, matches Ferrofin's cyan/gray/rose web theme, and manages all Ferrofin server admin functions.

**Architecture:** Tauri v2 Android app with a Rust core (`src-tauri/`) handling all HTTPS API calls via `reqwest` (`rustls-tls`) and private local profile storage, paired with a lightweight React + TypeScript + Vite mobile UI (`src/`) styled identically to Ferrofin's `cyanrose` theme (with dark mode toggle). All compilation, Rust/frontend unit tests, and signed arm64 APK builds execute on GitHub Actions (`ubuntu-latest`).

**Tech Stack:** Rust (Tauri v2, `reqwest` rustls, `serde`, `tokio`, `url`, `base64`), React 19, TypeScript 5, Vite 6, `lucide-react`, Vitest, GitHub Actions Android NDK/SDK + `apksigner`.

**Spec:** `docs/superpowers/specs/2026-12-25-ferrofin-admin-android-design.md`

## Global Constraints
- Standalone repository at `/home/ferrofin-admin-android` pushed to `RenMu-V/ferrofin-admin-android`.
- **NEVER run `cargo build` or `cargo test` locally on arm1**; run all Rust checks, tests, and Android APK builds on GitHub Actions (`ubuntu-latest`). Local checks are limited to lightweight syntax/lint/Vitest/Vite checks only when needed, or delegated to GitHub Actions.
- Login takes **only** Server URL + Admin API Key (`X-Emby-Token`), verified via `GET /System/Info`.
- Never log, echo, or serialize raw API keys into error strings, `Debug` output, or git/CI logs.
- UI theme uses exact Ferrofin `cyanrose` palette (`#f6f8f9`, `#ffffff`, `#1496a8`, `#5b6875`, `#e06b92`) plus a dark mode switch.
- Shipped APK must be release-signed (stable keystore stored in GitHub Actions secrets) so updates install cleanly over previous builds.

## Review Focus
1. **Dirty server URLs**: User enters `media.example.com`, `http://1.2.3.4:8096/`, or `https://media.example.com/web/` — URL normalizer must strip `/web` / trailing slashes and default bare hostnames to `https://` without breaking `http://` LAN IPs. (Pinned by `client::tests::normalizes_server_urls` in Task 1.)
2. **Invalid or revoked API key / non-admin token**: Server returns `401`/`403` or HTML error page (e.g. Cloudflare/BunkerWeb 502) — Rust client must surface a concise human-readable error without leaking the API key or crashing JSON parsing. (Pinned by `client::tests::redacts_api_key_in_errors` and `api_request` non-JSON handling in Task 1.)
3. **Long-running admin actions (cover generation, backup, library scan)**: Animated WebP/GIF cover generation can take 15–90s — `api_request` must support per-call `timeout_ms` up to 180s instead of timing out at 30s. (Pinned by `client::tests::respects_custom_timeout_clamp` in Task 1.)
4. **Empty/partial API payloads & missing optional fields**: Ferrofin endpoints like `/Ferrofin/Playback/Overview`, `/Backup`, `/Plugins`, or `/Users` may return empty arrays or omitted fields — UI panels must render clean empty states and never crash on `undefined`. (Pinned by frontend Vitest suite in Tasks 3–6.)
5. **Destructive actions & unsaved edits on touchscreens**: Restart/Shutdown, Delete User, Delete Library, Revoke API Key, and Restore Backup must require explicit confirmation dialogs so an accidental thumb tap never damages production. (Pinned by UI confirmation checks in Tasks 3–6.)

---

### Task 1: Standalone Repo Init, Rust Core (`client`, `profiles`, `commands`), and Tauri v2 Config

**Files:**
- Create: `src-tauri/Cargo.toml`
- Create: `src-tauri/build.rs`
- Create: `src-tauri/tauri.conf.json`
- Create: `src-tauri/capabilities/default.json`
- Create: `src-tauri/icons/` (generated cyan-rose app icon PNGs + ic_launcher source)
- Create: `src-tauri/src/main.rs`
- Create: `src-tauri/src/lib.rs`
- Create: `src-tauri/src/client.rs`
- Create: `src-tauri/src/profiles.rs`
- Create: `src-tauri/src/commands.rs`
- Create: `.gitignore`

**Interfaces:**
- Produces (Tauri IPC commands):
  - `test_connection(server_url: String, api_key: String) -> Result<ServerTestResult, String>`
  - `api_request(req: ApiRequestInput) -> Result<ApiResponseOutput, String>` (uses active profile or explicit `server_url`/`api_key`; supports `method`, `path`, `query`, `body`, `timeout_ms`, `expect_text`)
  - `api_fetch_image(path: String, query: Option<Vec<(String, String)>>) -> Result<ImageBytesOutput, String>` (returns `{ mime_type, data_base64 }`)
  - `list_profiles() -> Result<ProfileStorePublic, String>` (returns profiles with masked key preview + `active_profile_id` + `theme`)
  - `save_profile(input: SaveProfileInput) -> Result<ProfileStorePublic, String>`
  - `delete_profile(id: String) -> Result<ProfileStorePublic, String>`
  - `set_active_profile(id: String) -> Result<ProfileStorePublic, String>`
  - `set_theme(theme: String) -> Result<String, String>`

- [ ] **Step 1: Initialize standalone git repo `/home/ferrofin-admin-android` and create `.gitignore` + app icon assets**
  Generate a crisp 512×512 PNG icon (cyan-to-pink rounded emblem) via Python Pillow so `tauri` icon resources exist cleanly.
- [ ] **Step 2: Write `src-tauri/src/client.rs` with unit tests**
  Include `normalize_server_url`, `build_auth_header`, `clamp_timeout_ms`, `FerrofinHttpClient::request`, `FerrofinHttpClient::fetch_image`, and unit tests `normalizes_server_urls`, `redacts_api_key_in_errors`, `respects_custom_timeout_clamp`, `builds_mediabrowser_headers`.
- [ ] **Step 3: Write `src-tauri/src/profiles.rs` with unit tests**
  Include `ServerProfile` (custom `Debug` redacting `api_key`), `ProfileStore`, atomic file save (`0600` on Unix), `mask_api_key`, and unit tests `round_trips_profiles_and_masks_debug`, `falls_back_active_profile_on_delete`.
- [ ] **Step 4: Write `src-tauri/src/commands.rs`, `lib.rs`, `main.rs`, `build.rs`, `Cargo.toml`, `tauri.conf.json`, `capabilities/default.json`**
  Wire `tauri::Builder::default()` with `#[cfg_attr(mobile, tauri::mobile_entry_point)]`, `AppState` holding `ProfileStore` + `FerrofinHttpClient`, and register all 8 IPC commands.
- [ ] **Step 5: Commit Task 1**

---

### Task 2: Frontend Shell, Cyan/Gray/Rose + Dark Theme System, Typed API Layer, and Login/Profile Switcher

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`
- Create: `src/styles/theme.css`
- Create: `src/api/client.ts`
- Create: `src/api/types.ts`
- Create: `src/components/Layout.tsx` (top bar with server pill + theme toggle + 5-tab mobile bottom nav + confirm modal + toast)
- Create: `src/components/ConfirmDialog.tsx`
- Create: `src/pages/LoginPage.tsx`
- Create: `src/App.tsx`, `src/main.tsx`
- Test: `src/api/client.test.ts`

**Interfaces:**
- Consumes: Task 1 Tauri IPC commands (`test_connection`, `api_request`, `api_fetch_image`, `list_profiles`, `save_profile`, `delete_profile`, `set_active_profile`, `set_theme`).
- Produces:
  - `ferrofinApi.get<T>(path, query?)`, `post<T>(path, body?, opts?)`, `put<T>(path, body?)`, `del<T>(path, query?)`, `fetchImage(path, query?)`, `getText(path, query?)`
  - `ConfirmDialog`, `Card`, `Badge`, `SwitchRow`, `SectionHeader`, `EmptyState`, `ErrorBanner` shared UI primitives.

- [ ] **Step 1: Create `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`**
  React 19, TypeScript, Vite 6, `@tauri-apps/api` v2, `lucide-react`, `vitest`.
- [ ] **Step 2: Create `src/styles/theme.css`**
  Mirror Ferrofin's `cyanrose` tokens (`--bg-canvas: #f6f8f9`, `--bg-paper: #ffffff`, `--cyan-main: #1496a8`, `--pink-main: #e06b92`, `--ink-primary: #1f2933`, `--ink-secondary: #5b6875`, ambient radial wash, cyan-pink brand bar) plus `[data-theme="dark"]` tokens, safe-area insets, and mobile touch components.
- [ ] **Step 3: Create `src/api/types.ts`, `src/api/client.ts`, and `src/api/client.test.ts`**
  Cover query serialization, error extraction, empty 204 responses, and base64 data-URI formatting.
- [ ] **Step 4: Create `src/components/Layout.tsx`, `ConfirmDialog.tsx`, `LoginPage.tsx`, `App.tsx`, `main.tsx`**
  Login accepts only Server URL + API Key (+ optional display label), tests `/System/Info`, saves profile, supports switching among saved servers.
- [ ] **Step 5: Commit Task 2**

---

### Task 3: Overview Tab (Server Status, Storage, Live Sessions, Activity Log, Server Logs, Power Controls)

**Files:**
- Create: `src/pages/OverviewPage.tsx`
- Test: `src/pages/OverviewPage.test.ts` (data formatting & session helpers)

**Interfaces:**
- Consumes: `ferrofinApi` (`GET /System/Info`, `GET /System/Info/Storage`, `GET /Sessions`, `POST /Sessions/{id}/Message`, `POST /Sessions/{id}/Playing/Stop`, `GET /System/ActivityLog/Entries`, `GET /System/Logs`, `GET /System/Logs/Log`, `POST /System/Restart`, `POST /System/Shutdown`).
- Produces: `<OverviewPage />` tab component.

- [ ] **Step 1: Implement `src/pages/OverviewPage.tsx` with helper unit tests**
  Include server KPI summary, storage bars, active sessions list (send alert message modal + confirm stop playback), activity log feed with severity badges, server log file picker + tail viewer, and confirmed Restart / Shutdown buttons.
- [ ] **Step 2: Commit Task 3**

---

### Task 4: Libraries Tab & Built-in 16-Style Dynamic Cover Generator

**Files:**
- Create: `src/components/CoverGeneratorSheet.tsx`
- Create: `src/pages/LibrariesPage.tsx`
- Test: `src/components/CoverGeneratorSheet.test.ts` (non-repeating exclude-list cycle logic)

**Interfaces:**
- Consumes: `ferrofinApi` (`GET/POST/DELETE /Library/VirtualFolders`, `POST /Library/VirtualFolders/Name`, `POST /Library/VirtualFolders/LibraryOptions`, `POST/DELETE /Library/VirtualFolders/Paths`, `POST /Library/Refresh`, `POST /Items/{id}/Refresh`, `GET /ScheduledTasks`, `GET /Ferrofin/LibraryCover/Styles`, `GET /Ferrofin/LibraryCover/{id}/Config`, `POST /Ferrofin/LibraryCover/{id}/Preview`, `POST /Ferrofin/LibraryCover/{id}/Generate`, `api_fetch_image` for library thumbnails).
- Produces: `<LibrariesPage />` tab component and `<CoverGeneratorSheet />`.

- [ ] **Step 1: Implement `src/components/CoverGeneratorSheet.tsx` and shuffle-cycle unit test**
  Full mobile-first sheet for all 16 styles, Animated WebP/GIF vs 1080p JPEG, duration/FPS sliders, titles, 9 fonts, accent color, blur/tint, non-repeating「换一批素材」(`ExcludeItemIds`), preview pinning (`PinItemIds`), `180_000ms` timeout, and `采样 X/Y 部` status badge.
- [ ] **Step 2: Implement `src/pages/LibrariesPage.tsx`**
  Show all libraries with live `RefreshLibrary` progress bar & percentage, scan all / scan single library, add library modal, rename modal, path & metadata-options editor modal, confirmed delete library, and one-tap 「动态生成封面」 trigger on every library card.
- [ ] **Step 3: Commit Task 4**

---

### Task 5: Playback Stats Tab & Users/Devices Management Tab

**Files:**
- Create: `src/pages/StatsPage.tsx`
- Create: `src/pages/UsersPage.tsx`
- Test: `src/pages/statsHelpers.test.ts`

**Interfaces:**
- Consumes: `ferrofinApi`:
  - Stats: `GET /Ferrofin/Playback/Overview`, `/Live`, `/Users`, `/Users/{userId}`, `/Items`, `/Items/{itemId}`
  - Users: `GET /Users`, `POST /Users/New`, `POST /Users/{id}/Policy`, `POST /Users/Password`, `DELETE /Users/{id}`
  - Devices: `GET /Devices`, `DELETE /Devices?id=...`
- Produces: `<StatsPage />` and `<UsersPage />` tab components.

- [ ] **Step 1: Implement `src/pages/StatsPage.tsx` and helper tests**
  Range pills (`24h` / `7d` / `30d` / `all`), live now-playing strip, KPI stat tiles, top users & top items rankings, and tap-to-inspect detail drawer for any user or media item.
- [ ] **Step 2: Implement `src/pages/UsersPage.tsx`**
  Sub-tabs `用户列表` and `已登录设备`. Create user dialog, user policy editor drawer (IsAdministrator, IsDisabled, EnableVideoPlaybackTranscoding, EnableAudioPlaybackTranscoding, EnablePlaybackRemuxing, MaxActiveSessions, EnableAllFolders / EnabledFolders), password update dialog, confirmed delete user, and confirmed device revocation.
- [ ] **Step 3: Commit Task 5**

---

### Task 6: System Tab (Web Access Toggle, Server Config, Branding, API Keys, Backups, Scheduled Tasks, Plugins)

**Files:**
- Create: `src/pages/SystemPage.tsx`
- Create: `src/components/SystemSections.tsx` (modular panels for Tasks, Plugins, Config/Branding, Keys/Backups)

**Interfaces:**
- Consumes: `ferrofinApi`:
  - `GET/POST /Ferrofin/WebAccess`
  - `GET/POST /Ferrofin/Settings`
  - `GET/POST /System/Configuration`, `/System/Configuration/Branding`, `/System/Configuration/{key}`
  - `GET/POST /Auth/Keys`, `DELETE /Auth/Keys/{key}`
  - `GET /Backup`, `POST /Backup/Create`, `POST /Backup/Restore`
  - `GET /ScheduledTasks`, `POST/DELETE /ScheduledTasks/Running/{id}`
  - `GET /Plugins`, `POST /Plugins/{id}/{ver}/Enable`, `/Disable`, `DELETE /Plugins/{id}`, `GET/POST /Plugins/{id}/Configuration`, `GET/PUT /Plugins/{id}/HttpOrigins`, `GET/POST /Repositories`, `GET /Packages`, `POST /Packages/Installed/{name}`
- Produces: `<SystemPage />` tab component covering every remaining server admin panel + app server switcher / theme selector.

- [ ] **Step 1: Implement `src/components/SystemSections.tsx` and `src/pages/SystemPage.tsx`**
  Provide clean mobile sub-views inside the System tab:
  1. 网页端登录控制 (`allow_web_login` live toggle) & 服务器切换 / 主题切换
  2. 常规 / 网络 / 转码 / Ferrofin 核心设置 + 任意配置项 JSON 编辑器
  3. 品牌与个性化（登录公告、自定义 CSS）
  4. 计划任务（列表、实时进度、启动/停止）
  5. 插件与仓库（启停、卸载、配置读写、HTTP 白名单、仓库管理）
  6. API 密钥与数据备份（增删密钥、创建与确认恢复备份）
- [ ] **Step 2: Wire all 5 tabs in `src/App.tsx`**
- [ ] **Step 3: Commit Task 6**

---

### Task 7: GitHub Repository, Persistent Android Keystore, GitHub Actions CI + Signed APK Build & Live Verification

**Files:**
- Create: `.github/workflows/android-apk.yml`
- Create: `README.md`

**Interfaces:**
- Produces:
  - GitHub repo `RenMu-V/ferrofin-admin-android`
  - Persistent Android release keystore stored in `/root/.hermes/secrets/ferrofin_admin_android.jks` (`0600`) and uploaded to GitHub repo secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASS`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASS`)
  - Green GitHub Actions CI (`cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo test`, `npm test`, `npm run build`) + signed installable `ferrofin-admin-arm64.apk` published as workflow artifact and GitHub Release `v0.1.0`!

- [ ] **Step 1: Write `.github/workflows/android-apk.yml` and `README.md`**
- [ ] **Step 2: Generate persistent Android signing keystore (0600 in `/root/.hermes/secrets/`, never printed), create `RenMu-V/ferrofin-admin-android`, set repo secrets, and push `main` + tag `v0.1.0`**
- [ ] **Step 3: Monitor GitHub Actions `test-and-lint` and `build-android-apk` until 100% green**
  Fix any Rust/TS/Android Gradle issues until both jobs pass cleanly.
- [ ] **Step 4: Verify the published signed APK artifact & Release download link (`apksigner`/ZIP manifest inspection) and deliver download link to user**

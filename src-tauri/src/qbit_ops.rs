//! qBittorrent sidecar lifecycle: profile/config setup, port resolution,
//! spawn/adopt/stop. Mirrors the shape of `ensure_daemon_running` in
//! `lib.rs` but for the qbittorrent sidecar, using the shared helpers in
//! `sidecar.rs`.

use crate::config::{self, AppConfig};
use crate::sidecar;
use std::net::TcpListener;
use std::path::PathBuf;
use std::sync::Mutex;

#[derive(Default)]
pub struct QbitState {
    pid: Mutex<Option<u32>>,
}

/// qBittorrent's WebUI has no guarantee 8080 is free — try a small bounded
/// range before giving up. Widening this range is a follow-up if it ever
/// triggers in practice.
const CANDIDATE_PORTS: [u16; 4] = [8080, 8081, 8082, 8083];

fn resolve_free_port() -> Option<u16> {
    CANDIDATE_PORTS
        .into_iter()
        .find(|&port| TcpListener::bind(("127.0.0.1", port)).is_ok())
}

/// Isolated from any system qBittorrent install, consistent with the
/// existing config layout (`config::config_path()` == `~/.config/autonomi/ant-gui`
/// or the platform equivalent).
fn qbit_profile_dir() -> PathBuf {
    config::config_path().join("qbittorrent-profile")
}

/// Confirmed empirically (see CLAUDE.md): `--profile=<dir>` writes the ini
/// one folder deeper than `<dir>` itself, under a `qBittorrent` subfolder
/// (the default `--configuration` name).
fn qbit_config_file() -> PathBuf {
    qbit_profile_dir()
        .join("qBittorrent")
        .join("config")
        .join("qBittorrent.ini")
}

fn qbit_pidfile() -> PathBuf {
    config::config_path().join("qbit.pid")
}

pub const WEBUI_USERNAME: &str = "anttorrent";

/// Generate a fresh WebUI password (UUID4, per spec) plus its PBKDF2-HMAC-SHA512
/// hash in the exact format qBittorrent's `WebUI\Password_PBKDF2` expects:
/// `@ByteArray(<base64 16-byte salt>:<base64 64-byte hash>)`, 100000 rounds.
/// Verified empirically to round-trip through `POST /api/v2/auth/login`.
///
/// Returns `(plaintext_password, ini_field)` — the plaintext is what the
/// caller persists to `AppConfig.qbit_webui_password` for
/// `get_qbit_credentials` to hand back to the frontend; the ini only ever
/// stores the (non-reversible) hash.
fn generate_webui_credentials() -> (String, String) {
    use base64::Engine;
    use rand::RngCore;

    let password = uuid::Uuid::new_v4().to_string();

    let mut salt = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut salt);

    let mut hash = [0u8; 64];
    pbkdf2::pbkdf2_hmac::<sha2::Sha512>(password.as_bytes(), &salt, 100_000, &mut hash);

    let engine = base64::engine::general_purpose::STANDARD;
    let field = format!(
        "@ByteArray({}:{})",
        engine.encode(salt),
        engine.encode(hash)
    );
    (password, field)
}

/// Write (or update) the qBittorrent WebUI config. If the ini already
/// exists, only the `WebUI\Port=` line is rewritten in place — everything
/// else (including any in-app WebUI settings the user changed) is left
/// untouched, and `Ok(None)` is returned. Otherwise a fresh config is
/// written with freshly generated credentials (see
/// `generate_webui_credentials`) and `Ok(Some(plaintext_password))` is
/// returned so the caller can persist it.
fn write_qbit_config(port: u16) -> std::io::Result<Option<String>> {
    let path = qbit_config_file();
    if path.exists() {
        let content = std::fs::read_to_string(&path)?;
        let mut found = false;
        let mut lines: Vec<String> = content
            .lines()
            .map(|line| {
                if line.starts_with("WebUI\\Port=") {
                    found = true;
                    format!("WebUI\\Port={port}")
                } else {
                    line.to_string()
                }
            })
            .collect();
        if !found {
            if let Some(idx) = lines.iter().position(|l| l == "[Preferences]") {
                lines.insert(idx + 1, format!("WebUI\\Port={port}"));
            } else {
                lines.push("[Preferences]".to_string());
                lines.push(format!("WebUI\\Port={port}"));
            }
        }
        std::fs::write(&path, lines.join("\n") + "\n")?;
        Ok(None)
    } else {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let (password, password_field) = generate_webui_credentials();
        let content = format!(
            "[LegalNotice]\n\
             Accepted=true\n\
             \n\
             [Preferences]\n\
             WebUI\\Enabled=true\n\
             WebUI\\Port={port}\n\
             WebUI\\HostHeaderValidation=false\n\
             WebUI\\Username={WEBUI_USERNAME}\n\
             WebUI\\Password_PBKDF2=\"{password_field}\"\n\
             General\\StartMinimized=true\n"
        );
        std::fs::write(&path, content)?;
        Ok(Some(password))
    }
}

async fn probe(client: &reqwest::Client, port: u16) -> bool {
    client
        .get(format!("http://127.0.0.1:{port}/api/v2/app/version"))
        .send()
        .await
        .is_ok()
}

/// Start qBittorrent if it's not already running, and return its WebUI URL.
///
/// Flow: probe the last-known port (adopt via PID file if responsive) →
/// resolve a free port and write config → spawn detached → poll for
/// readiness. See CLAUDE.md for the empirically-confirmed config
/// requirements (profile path, WebUI credentials) this depends on.
#[tauri::command]
pub async fn ensure_qbittorrent_running(
    state: tauri::State<'_, QbitState>,
) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(3))
        .build()
        .map_err(|e| e.to_string())?;

    let mut app_config = AppConfig::load().map_err(|e| e.to_string())?;
    let pidfile = qbit_pidfile();

    if probe(&client, app_config.qbit_webui_port).await {
        if let Some(pid) = sidecar::read_pidfile(&pidfile) {
            *state.pid.lock().unwrap() = Some(pid);
        }
        return Ok(format!("http://127.0.0.1:{}", app_config.qbit_webui_port));
    }

    // Not responsive — any PID file present is stale (crashed previous
    // session or first run).
    let _ = std::fs::remove_file(&pidfile);

    let port = resolve_free_port()
        .ok_or_else(|| "No free WebUI port found in 8080-8083".to_string())?;
    let generated_password =
        write_qbit_config(port).map_err(|e| format!("Failed to write qBittorrent config: {e}"))?;

    app_config.qbit_webui_port = port;
    if let Some(password) = generated_password {
        app_config.qbit_webui_password = Some(password);
    }
    app_config.save().map_err(|e| e.to_string())?;

    let bin_path = sidecar::find_sidecar_binary("qbittorrent")
        .ok_or_else(|| "Cannot find bundled qbittorrent binary. Please reinstall.".to_string())?;

    let profile_arg = format!("--profile={}", qbit_profile_dir().display());
    let pid = sidecar::spawn_detached(&bin_path, &[&profile_arg])
        .map_err(|e| format!("Failed to start qbittorrent: {e}"))?;

    sidecar::write_pidfile(&pidfile, pid)
        .map_err(|e| format!("Failed to write qbittorrent PID file: {e}"))?;
    *state.pid.lock().unwrap() = Some(pid);

    for _ in 0..20 {
        tokio::time::sleep(std::time::Duration::from_millis(250)).await;
        if probe(&client, port).await {
            return Ok(format!("http://127.0.0.1:{port}"));
        }
    }
    Err("qbittorrent started but its WebUI did not become responsive".into())
}

/// Read the resolved WebUI port independently of `ensure_qbittorrent_running`
/// having run in this session (e.g. a later page mount).
#[tauri::command]
pub fn get_qbit_port() -> Result<u16, String> {
    AppConfig::load()
        .map(|c| c.qbit_webui_port)
        .map_err(|e| e.to_string())
}

#[derive(serde::Serialize)]
pub struct QbitCredentials {
    pub username: String,
    pub password: String,
}

/// Return the WebUI credentials so the frontend can authenticate against
/// `/api/v2/auth/login` itself — WebUI has no anonymous/localhost-bypass
/// access (see CLAUDE.md), so every caller needs a real session. Errors if
/// `ensure_qbittorrent_running` hasn't generated credentials yet (i.e. the
/// sidecar has never been started in this profile).
#[tauri::command]
pub fn get_qbit_credentials() -> Result<QbitCredentials, String> {
    let config = AppConfig::load().map_err(|e| e.to_string())?;
    let password = config
        .qbit_webui_password
        .ok_or_else(|| "qBittorrent WebUI credentials not yet generated".to_string())?;
    Ok(QbitCredentials {
        username: WEBUI_USERNAME.to_string(),
        password,
    })
}

/// Kill the stored PID (if any) and delete the PID file. Used both by the
/// `stop_qbittorrent` command and directly from the `RunEvent::Exit` hook in
/// `lib.rs`.
pub fn stop_qbittorrent_internal(state: &QbitState) {
    let pid = state.pid.lock().unwrap().take();
    if let Some(pid) = pid {
        sidecar::kill_pid(pid);
    }
    let _ = std::fs::remove_file(qbit_pidfile());
}

#[tauri::command]
pub fn stop_qbittorrent(state: tauri::State<'_, QbitState>) -> Result<(), String> {
    stop_qbittorrent_internal(&state);
    Ok(())
}

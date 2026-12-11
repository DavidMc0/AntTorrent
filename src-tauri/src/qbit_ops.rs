//! qBittorrent sidecar lifecycle: profile/config setup, port resolution,
//! spawn/adopt/stop. Mirrors the shape of `ensure_daemon_running` in
//! `lib.rs` but for the qbittorrent sidecar, using the shared helpers in
//! `sidecar.rs`.

use crate::config::{self, AppConfig};
use crate::sidecar;
use std::net::TcpListener;
use std::path::PathBuf;
use std::sync::Mutex;

pub struct QbitState {
    pid: Mutex<Option<u32>>,
    /// Outcome of the startup `setup()` spawns: `None` while it runs, then the
    /// WebUI URL or the reason it failed. `wait_for_qbittorrent` reads it, so
    /// the frontend never talks to qBittorrent before it is listening — or
    /// before the port it may have moved to is known.
    startup: tokio::sync::watch::Sender<Option<Result<String, String>>>,
}

impl Default for QbitState {
    fn default() -> Self {
        Self {
            pid: Mutex::new(None),
            startup: tokio::sync::watch::channel(None).0,
        }
    }
}

impl QbitState {
    /// Publish the startup outcome to everyone waiting in `wait_for_qbittorrent`.
    pub fn record_startup(&self, outcome: &Result<String, String>) {
        self.startup.send_replace(Some(outcome.clone()));
    }
}

/// Longest the frontend waits for startup. A normal start takes a few
/// seconds; the worst case (every candidate port probed, then the readiness
/// poll) is about 20 s.
const STARTUP_WAIT: std::time::Duration = std::time::Duration::from_secs(90);

/// qBittorrent's WebUI has no guarantee its first candidate is free — try a
/// small bounded range before giving up. Widening this range is a follow-up
/// if it ever triggers in practice.
///
/// 18xxx rather than 8080-8083: the lower range is heavily contended on
/// developer machines, and more importantly a user's *own* qBittorrent
/// install listens on 8080 by default. Moving away from it makes the
/// collision rare; `authenticate_as_ours` is what makes it safe.
const CANDIDATE_PORTS: [u16; 4] = [18080, 18081, 18082, 18083];

/// Prefix of the sidecar's process image name, used to confirm a PID from a
/// previous session still belongs to a qBittorrent we started. Matches both
/// `qbittorrent.exe` (installed) and `qbittorrent-<triple>.exe` (dev).
const QBIT_IMAGE_PREFIX: &str = "qbittorrent";

/// Find a candidate port that is genuinely unused.
///
/// A successful `TcpListener::bind` is **not** sufficient evidence on
/// Windows. Rust does not set `SO_EXCLUSIVEADDRUSE`, so binding
/// `127.0.0.1:<port>` succeeds even while another process is bound to
/// `0.0.0.0:<port>` and actively serving it. Trusting the bind alone meant
/// handing qBittorrent a port it could not bind, and then mistaking the
/// *other* process's replies for our own sidecar coming up.
///
/// So each candidate must pass both: the bind succeeds, and nothing answers
/// an HTTP probe there.
async fn resolve_free_port(client: &reqwest::Client) -> Option<u16> {
    for port in CANDIDATE_PORTS {
        if TcpListener::bind(("127.0.0.1", port)).is_err() {
            continue;
        }
        if probe(client, port).await {
            continue;
        }
        return Some(port);
    }
    None
}

/// Isolated from any system qBittorrent install, consistent with the
/// existing config layout (`config::config_path()` == `%APPDATA%\AntTorrent`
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

/// Settings that are **sidecar policy, not user preference** — re-applied on
/// every launch, including to profiles that already exist. Everything else in
/// the ini is left exactly as the user (or qBittorrent itself) left it.
///
/// - `Advanced\updateCheck` — qBittorrent defaults this **on** (Windows and
///   macOS builds), and the resulting modal both raises the main window
///   (defeating the hidden-window settings below) and invites the user to
///   upgrade a binary whose version we pin deliberately, because the Web API
///   has breaking changes between releases. The key is
///   `Preferences/Advanced/updateCheck` in qBittorrent's own source
///   (`src/base/preferences.cpp`). An earlier `General\CheckForUpdates` here
///   was never read by qBittorrent; the popup reappeared on 2026-11-01 when
///   5.3.0 shipped.
/// - `StartUpWindowState` — the qBittorrent 5.x key that actually governs the
///   window. Our `General\StartMinimized` is migrated into it (see
///   `[Meta] MigrationVersion`), but only ever to `Minimized`, which still
///   shows a taskbar button and can be restored by any dialog. `Hidden` is
///   what keeps it off screen.
/// - `SystemTrayEnabled` — `Hidden` depends on it; without a tray icon
///   qBittorrent has no way to restore the window and does not honour it.
///
/// The remaining three are the **handshake keys**: without them the sidecar
/// is unreachable, so a stale or user-changed value silently breaks the app.
/// They were previously written only when the profile was created, which left
/// no recovery path short of deleting the profile.
///
/// - `WebUI\Enabled` — without it qBittorrent binds **no HTTP port at all**
///   and logs only `(C) WebUI: Credentials are not set`. A user can turn this
///   off in qBittorrent's own settings; re-asserting it is the whole point.
/// - `WebUI\HostHeaderValidation` — off, or requests to `127.0.0.1:<port>`
///   are rejected before they reach the API.
/// - `LegalNotice\Accepted` — unaccepted, qBittorrent blocks on a console
///   prompt at startup and never reaches the point of binding the WebUI.
///
/// **Credentials are deliberately NOT here.** `WebUI\Username` and
/// `WebUI\Password_PBKDF2` are written only when we hold no password at all
/// (see `write_qbit_config`): re-asserting them would overwrite a password the
/// user set in qBittorrent's own UI on every launch.
/// A user-changed password still breaks adoption, but it fails *loudly* in
/// `authenticate_as_ours` rather than silently binding no port. Adding them
/// is a decision, not a routine change — as is anything else in this list.
const POLICY_KEYS: &[(&str, &str, &str)] = &[
    ("Preferences", "Advanced\\updateCheck", "false"),
    ("Preferences", "General\\SystemTrayEnabled", "true"),
    ("GUI", "StartUpWindowState", "Hidden"),
    ("Preferences", "WebUI\\Enabled", "true"),
    ("Preferences", "WebUI\\HostHeaderValidation", "false"),
    ("LegalNotice", "Accepted", "true"),
];

/// Upsert `key=value` within `[section]`, appending the section if it is
/// absent. Keeps the rest of the file byte-identical — qBittorrent rewrites
/// this ini itself on shutdown, so anything we do not explicitly set must
/// survive untouched.
fn set_ini_key(lines: &mut Vec<String>, section: &str, key: &str, value: &str) {
    let header = format!("[{section}]");
    let prefix = format!("{key}=");
    let entry = format!("{key}={value}");

    let Some(start) = lines.iter().position(|l| l.trim() == header) else {
        lines.push(String::new());
        lines.push(header);
        lines.push(entry);
        return;
    };
    let end = lines[start + 1..]
        .iter()
        .position(|l| l.trim_start().starts_with('['))
        .map(|i| start + 1 + i)
        .unwrap_or(lines.len());

    if let Some(idx) = lines[start + 1..end]
        .iter()
        .position(|l| l.starts_with(&prefix))
    {
        lines[start + 1 + idx] = entry;
        return;
    }
    // Insert before any blank lines padding the end of the section, so the
    // key stays visually inside it.
    let mut at = end;
    while at > start + 1 && lines[at - 1].trim().is_empty() {
        at -= 1;
    }
    lines.insert(at, entry);
}

/// Write (or update) the qBittorrent WebUI config at `path`.
///
/// If the ini already exists, the `WebUI\Port` line and every entry in
/// `POLICY_KEYS` are re-applied in place and everything else (including any
/// in-app settings the user changed) is left untouched. Otherwise a fresh
/// config is written.
///
/// New credentials are generated for a fresh config, and also for an existing
/// one when `have_password` is false. The ini holds only a hash, so once our
/// stored copy is gone no login can ever succeed; replacing both halves is the
/// only way back in. They are returned as `Ok(Some(plaintext_password))` for
/// the caller to persist; `Ok(None)` means the stored password still applies.
fn write_qbit_config(
    path: &std::path::Path,
    port: u16,
    have_password: bool,
) -> std::io::Result<Option<String>> {
    let exists = path.exists();
    let mut lines: Vec<String> = if exists {
        std::fs::read_to_string(path)?
            .lines()
            .map(str::to_string)
            .collect()
    } else {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        // `General\StartMinimized` is the pre-5.x key, retained because it is
        // what qBittorrent migrates from on a first run; `POLICY_KEYS` adds
        // the 5.x `StartUpWindowState` that supersedes it.
        ["[LegalNotice]", "", "[Preferences]", "General\\StartMinimized=true"]
            .map(str::to_string)
            .to_vec()
    };

    let new_password = if exists && have_password {
        None
    } else {
        let (password, field) = generate_webui_credentials();
        set_ini_key(&mut lines, "Preferences", "WebUI\\Username", WEBUI_USERNAME);
        set_ini_key(
            &mut lines,
            "Preferences",
            "WebUI\\Password_PBKDF2",
            &format!("\"{field}\""),
        );
        Some(password)
    };

    set_ini_key(&mut lines, "Preferences", "WebUI\\Port", &port.to_string());
    for (section, key, value) in POLICY_KEYS {
        set_ini_key(&mut lines, section, key, value);
    }
    std::fs::write(path, lines.join("\n") + "\n")?;
    Ok(new_password)
}

async fn probe(client: &reqwest::Client, port: u16) -> bool {
    client
        .get(format!("http://127.0.0.1:{port}/api/v2/app/version"))
        .send()
        .await
        .is_ok()
}

/// Prove that whatever is answering on `port` is a qBittorrent *we* own, by
/// logging in with the credentials we generated for our own profile.
///
/// This is the defence against adopting the user's own qBittorrent: that
/// instance answers `GET /api/v2/app/version` exactly like ours does, so
/// reachability alone is not evidence of ownership — and a wrongly adopted
/// instance gets killed on app quit, destroying an unrelated session.
///
/// Returns `false` when no password is stored: with nothing to authenticate
/// with we cannot establish ownership, and refusing to adopt is the safe
/// answer. The PID-file check in `ensure_qbittorrent_running` covers the
/// legitimate case that would otherwise fall through here.
///
/// Success is detected by the issued session cookie rather than the response
/// body, because the body contract is version-dependent and the cookie is
/// not. Verified against the bundled 5.2.2: success is **HTTP 204 with an
/// empty body** and a `QBT_SID_<port>` cookie; failure is **HTTP 401** with
/// the body `Unauthorized`. Older 4.x builds instead answer 200 with a body
/// of `Ok.` or `Fails.` — but only ever set the session cookie on success,
/// so keying off the cookie covers both without version-sniffing.
async fn authenticate_as_ours(client: &reqwest::Client, port: u16, password: Option<&str>) -> bool {
    let Some(password) = password else {
        return false;
    };
    let Ok(resp) = client
        .post(format!("http://127.0.0.1:{port}/api/v2/auth/login"))
        .form(&[("username", WEBUI_USERNAME), ("password", password)])
        .send()
        .await
    else {
        return false;
    };
    if !resp.status().is_success() {
        return false;
    }
    // Cookie name is `SID` on 4.x and `QBT_SID_<port>` on 5.x — match the
    // common substring rather than either exact name.
    resp.headers()
        .get_all(reqwest::header::SET_COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .any(|c| c.contains("SID"))
}

/// Start qBittorrent if it's not already running, and return its WebUI URL.
///
/// Flow: adopt a previous session's instance only if we can *prove* it is
/// ours (live PID with a matching image name, or a successful login with our
/// stored credentials) → otherwise resolve a free port and write config →
/// spawn detached → poll for readiness. See CLAUDE.md for the
/// empirically-confirmed config requirements (profile path, WebUI
/// credentials) this depends on.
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
    let last_port = app_config.qbit_webui_port;
    let live_pid = sidecar::read_pidfile(&pidfile)
        .filter(|&pid| sidecar::is_pid_running(pid, QBIT_IMAGE_PREFIX));

    // Adopt a previous session's instance only if the process *answering on
    // this port* is provably ours.
    //
    // A live PID from the PID file is not sufficient on its own: it proves one
    // of our processes exists, not that it is the thing listening. Those come
    // apart in practice — a qBittorrent that loses the WebUI port race stays
    // alive with no WebUI at all while a foreign instance answers on the port
    // we expected. Authentication is the only check that identifies the
    // *listener*, so where a password exists it is the sole authority; the PID
    // is used to fall back before any password has been generated, and to
    // supply a killable PID once ownership is established.
    if probe(&client, last_port).await {
        let owned = if app_config.qbit_webui_password.is_some() {
            authenticate_as_ours(&client, last_port, app_config.qbit_webui_password.as_deref())
                .await
        } else {
            live_pid.is_some()
        };
        if owned {
            *state.pid.lock().unwrap() = live_pid;
            return Ok(format!("http://127.0.0.1:{last_port}"));
        }
    }

    // Not ours. Anything still running under our PID file is a stray from a
    // previous session that failed to take the port — kill it rather than
    // leaking a process per launch. A foreign instance has no PID file entry
    // and is therefore never touched here.
    if let Some(pid) = live_pid {
        sidecar::kill_pid(pid);
    }

    // Nothing of ours is running — any PID file present is stale (crashed
    // previous session, or first run).
    let _ = std::fs::remove_file(&pidfile);

    let port = resolve_free_port(&client).await.ok_or_else(|| {
        format!(
            "No free WebUI port found in {}-{}",
            CANDIDATE_PORTS[0],
            CANDIDATE_PORTS[CANDIDATE_PORTS.len() - 1]
        )
    })?;
    let generated_password = write_qbit_config(
        &qbit_config_file(),
        port,
        app_config.qbit_webui_password.is_some(),
    )
    .map_err(|e| format!("Failed to write qBittorrent config: {e}"))?;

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

    // Readiness must prove ownership too, for the same reason adoption does:
    // if anything else is answering on this port, `probe` alone would report
    // our sidecar as ready and we would then drive the wrong instance.
    for _ in 0..20 {
        tokio::time::sleep(std::time::Duration::from_millis(250)).await;
        if probe(&client, port).await
            && authenticate_as_ours(&client, port, app_config.qbit_webui_password.as_deref()).await
        {
            return Ok(format!("http://127.0.0.1:{port}"));
        }
    }
    Err("qbittorrent started but its WebUI did not become responsive".into())
}

/// Wait for the qBittorrent startup that `setup()` began, and return its
/// outcome: the WebUI URL, or why it failed. Returns at once if startup has
/// already finished (a later page mount), so it is safe to call every time.
///
/// The frontend must call this before `get_qbit_port` and logging in. The
/// webview usually loads before qBittorrent listens, and logging in then
/// fails with a connection error the auth store cannot tell from a rejected
/// password — the app reported "rejected the stored credentials" and stayed
/// disconnected for the session (seen 2026-11-01). Waiting also means the
/// port read afterwards is the one startup settled on, not a stale one.
#[tauri::command]
pub async fn wait_for_qbittorrent(state: tauri::State<'_, QbitState>) -> Result<String, String> {
    let mut rx = state.startup.subscribe();
    let outcome = tokio::time::timeout(STARTUP_WAIT, rx.wait_for(Option::is_some))
        .await
        .map_err(|_| format!("qBittorrent did not finish starting within {} s", STARTUP_WAIT.as_secs()))?
        .map_err(|_| "qBittorrent startup was abandoned".to_string())?
        .clone();
    outcome.expect("wait_for guarantees Some")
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

#[cfg(test)]
mod tests {
    use super::*;

    const INI: &str = "[Preferences]\nWebUI\\Port=18080\nWebUI\\Username=someone\nWebUI\\Password_PBKDF2=\"old\"\nDownloads\\Keep=me\n";

    /// A `qBittorrent.ini` path in its own temporary folder, removed on drop.
    struct TempIni(PathBuf);

    impl TempIni {
        fn new() -> Self {
            Self(std::env::temp_dir().join(format!("anttorrent-test-{}", uuid::Uuid::new_v4())))
        }
        fn path(&self) -> PathBuf {
            self.0.join("qBittorrent.ini")
        }
        fn read(&self) -> String {
            std::fs::read_to_string(self.path()).unwrap()
        }
    }

    impl Drop for TempIni {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    /// True if `password` is the one hashed into the ini.
    fn ini_accepts(ini: &str, password: &str) -> bool {
        use base64::Engine;
        let engine = base64::engine::general_purpose::STANDARD;
        let field = ini
            .lines()
            .find_map(|l| l.strip_prefix("WebUI\\Password_PBKDF2=\"@ByteArray("))
            .and_then(|l| l.strip_suffix(")\""))
            .unwrap();
        let (salt, hash) = field.split_once(':').unwrap();
        let mut expected = [0u8; 64];
        pbkdf2::pbkdf2_hmac::<sha2::Sha512>(
            password.as_bytes(),
            &engine.decode(salt).unwrap(),
            100_000,
            &mut expected,
        );
        engine.decode(hash).unwrap() == expected
    }

    #[test]
    fn fresh_profile_gets_credentials_and_policy() {
        let ini = TempIni::new();
        let password = write_qbit_config(&ini.path(), 18081, false).unwrap().unwrap();
        let text = ini.read();
        assert!(ini_accepts(&text, &password));
        assert!(text.contains("WebUI\\Port=18081\n"));
        assert!(text.contains("WebUI\\Username=anttorrent\n"));
        for (_, key, value) in POLICY_KEYS {
            assert!(text.contains(&format!("{key}={value}\n")), "{key}");
        }
    }

    #[test]
    fn existing_profile_keeps_its_credentials() {
        let ini = TempIni::new();
        std::fs::create_dir_all(&ini.0).unwrap();
        std::fs::write(ini.path(), INI).unwrap();
        assert!(write_qbit_config(&ini.path(), 18082, true).unwrap().is_none());
        let text = ini.read();
        assert!(text.contains("WebUI\\Username=someone\n"));
        assert!(text.contains("WebUI\\Password_PBKDF2=\"old\"\n"));
        assert!(text.contains("WebUI\\Port=18082\n"));
    }

    #[test]
    fn lost_password_is_replaced_without_losing_settings() {
        let ini = TempIni::new();
        std::fs::create_dir_all(&ini.0).unwrap();
        std::fs::write(ini.path(), INI).unwrap();
        let password = write_qbit_config(&ini.path(), 18080, false).unwrap().unwrap();
        let text = ini.read();
        assert!(ini_accepts(&text, &password));
        assert_eq!(text.matches("WebUI\\Password_PBKDF2=").count(), 1);
        assert!(text.contains("WebUI\\Username=anttorrent\n"));
        assert!(text.contains("Downloads\\Keep=me\n"));
    }
}

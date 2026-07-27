//! Shared binary-discovery, detached-spawn, and PID-based lifecycle helpers
//! for sidecars other than `ant`. `ant`'s own `find_daemon_binary()` /
//! `ensure_daemon_running()` in `lib.rs` are untouched by this module — this
//! exists purely so qbittorrent and x0xd don't duplicate the same logic
//! twice, without risking the proven `ant` path.

use std::path::{Path, PathBuf};

/// Find a bundled sidecar binary, parameterized by name (e.g. "qbittorrent",
/// "x0xd"). Same 3-tier resolution as `lib.rs`'s `find_daemon_binary()`:
/// 1. Adjacent to the current executable with the bundled name (installed
///    case, and dev mode when Tauri copies the sidecar next to the dev exe).
/// 2. Adjacent to the current executable with the target-triple suffix
///    (dev mode where Tauri leaves the triple on).
/// 3. `CARGO_MANIFEST_DIR/binaries/<name>-<triple>` — `cargo run` from the
///    crate root before Tauri stages sidecars.
pub fn find_sidecar_binary(bundled_name: &str) -> Option<PathBuf> {
    let ext = if cfg!(windows) { ".exe" } else { "" };
    let bin_name = format!("{bundled_name}{ext}");
    let target_triple = std::env::var("TAURI_ENV_TARGET_TRIPLE")
        .unwrap_or_else(|_| env!("TAURI_ENV_TARGET_TRIPLE").to_string());
    let sidecar_name = format!("{bundled_name}-{target_triple}{ext}");

    if let Ok(exe) = std::env::current_exe() {
        let exe_dir = exe.parent().map(|d| {
            if d.ends_with("deps") {
                d.parent().unwrap_or(d)
            } else {
                d
            }
        });
        if let Some(dir) = exe_dir {
            let adjacent = dir.join(&bin_name);
            if adjacent.exists() {
                return Some(adjacent);
            }
            let adjacent_triple = dir.join(&sidecar_name);
            if adjacent_triple.exists() {
                return Some(adjacent_triple);
            }
        }
    }

    let dev_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("binaries")
        .join(&sidecar_name);
    if dev_path.exists() {
        return Some(dev_path);
    }

    None
}

/// Spawn a sidecar binary fully detached from this process (own process
/// group on Windows, own session on Unix) and return its PID. A raw PID
/// rather than the `Child` handle: cleanup must work uniformly for
/// processes spawned this session *and* processes adopted from a previous
/// session's PID file, and there's no `Child` for the latter.
pub fn spawn_detached(bin_path: &Path, args: &[&str]) -> std::io::Result<u32> {
    let mut cmd = std::process::Command::new(bin_path);
    cmd.args(args);
    cmd.stdin(std::process::Stdio::null());
    cmd.stdout(std::process::Stdio::null());
    cmd.stderr(std::process::Stdio::null());

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // CREATE_NEW_PROCESS_GROUP (0x00000200) — detaches from our process
        // group so signals don't propagate.
        // CREATE_NO_WINDOW       (0x08000000) — no console window flash for
        // console-subsystem binaries.
        cmd.creation_flags(0x08000200);
    }
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        unsafe {
            cmd.pre_exec(|| {
                libc::setsid();
                Ok(())
            });
        }
    }

    let child = cmd.spawn()?;
    Ok(child.id())
}

/// Terminate a process by raw PID. Works without a `Child` handle so it can
/// kill PIDs adopted from a previous session's PID file, not just ones this
/// session spawned itself.
pub fn kill_pid(pid: u32) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let mut cmd = std::process::Command::new("taskkill");
        cmd.args(["/F", "/PID", &pid.to_string()]);
        cmd.stdin(std::process::Stdio::null());
        cmd.stdout(std::process::Stdio::null());
        cmd.stderr(std::process::Stdio::null());
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
        let _ = cmd.status();
    }
    #[cfg(unix)]
    {
        unsafe {
            libc::kill(pid as i32, libc::SIGKILL);
        }
    }
}

/// Is `pid` alive *and* running an image whose name starts with
/// `image_prefix` (case-insensitive)?
///
/// The image check matters: PIDs are recycled, so liveness alone would let an
/// unrelated process inherit a stale PID file and be adopted — then killed on
/// quit. The prefix rather than an exact name is deliberate: the bundled
/// binary is `qbittorrent.exe` when installed but
/// `qbittorrent-<triple>.exe` in dev, and both must match.
///
/// Unix has no cheap identity check here, so it verifies liveness only; the
/// caller's auth probe is the backstop on that platform.
pub fn is_pid_running(pid: u32, image_prefix: &str) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let mut cmd = std::process::Command::new("tasklist");
        // /NH drops the header row, leaving only the matching task line (or
        // an "INFO: No tasks..." line, whose first token matches nothing).
        cmd.args(["/NH", "/FI", &format!("PID eq {pid}")]);
        cmd.stdin(std::process::Stdio::null());
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
        let Ok(out) = cmd.output() else {
            return false;
        };
        String::from_utf8_lossy(&out.stdout)
            .lines()
            .filter_map(|line| line.split_whitespace().next())
            .any(|image| {
                image
                    .to_ascii_lowercase()
                    .starts_with(&image_prefix.to_ascii_lowercase())
            })
    }
    #[cfg(unix)]
    {
        let _ = image_prefix;
        // Signal 0 performs error checking without delivering a signal.
        unsafe { libc::kill(pid as i32, 0) == 0 }
    }
}

pub fn read_pidfile(path: &Path) -> Option<u32> {
    std::fs::read_to_string(path).ok()?.trim().parse().ok()
}

pub fn write_pidfile(path: &Path, pid: u32) -> std::io::Result<()> {
    std::fs::write(path, pid.to_string())
}

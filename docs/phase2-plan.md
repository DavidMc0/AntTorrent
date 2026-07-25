# Phase 2: Tauri shell with triple sidecar (qbittorrent + ant + x0xd)

## Spec version notes

Recorded at spec v0.8. Changes since this plan was written that do **not** affect Phase 2:

- **Phase 1.5 complete (mainnet confirmed):** BLAKE3(payload_bytes) matches the network
  chunk address exactly for raw chunks uploaded via `chunk_put`. Retrieval uses
  `chunk_get`, not the file/DataMap path. Beacons in AntTorrent are existence-checked
  only, never downloaded, so this has no bearing on any Phase 2 code.

- **Certificate handling clarified (relevant Phase 6+, not Phase 2):** The pin
  certificate is always a **separate standalone chunk** uploaded *after* the main
  content upload completes. It is never bundled into the content directory. Any earlier
  notes or assumptions suggesting the certificate is embedded in content were a spec
  inconsistency that has since been corrected in v0.8.

## Context

AntTorrent's CLAUDE.md and the user's Phase 2 kickoff describe Phase 1 (BitTorrent
download + Autonomi upload, VueTorrent-based UI) as complete on mainnet. Investigation
of this checkout (`c:\AntTorrent\ant-ui clone`) showed it is actually an **unmodified
clone of upstream `WithAutonomi/ant-ui`** — origin remote, full commit history, and
`git log` all confirm zero torrent/VueTorrent code exists here. The user confirmed this
*is* the intended repo and that VueTorrent should be merged in as part of catching up to
the documented state — but agreed to sequence that as a **separate follow-up plan**,
since Phase 2's actual success criteria are pure sidecar-process-lifecycle checks with
no UI dependency:

1. App launches and all three background processes start silently
2. `curl http://localhost:8080/api/v2/app/version` returns a version string
3. x0xd health endpoint returns ok
4. Quitting the app kills all three processes cleanly

Given the scope (new shared Rust module, two new ops modules, lib.rs surgery, four new
acquisition scripts, two binary-extraction problems to solve hands-on, frontend wiring),
the user asked to split delivery into **four focused sub-phases (2a-2d)**, each a
separate, self-contained session with its own success criterion, rather than one large
pass. The full target design is captured once in the Design section below; the
sub-phases section says what subset of it ships in each session.

One behavior is **intentionally asymmetric** throughout: the existing `ant` daemon
already survives app close by design
([lib.rs:452-455](../src-tauri/src/lib.rs#L452-L455) — nodes keep earning after the GUI
closes), and the user confirmed that should NOT change. Only qBittorrent and x0xd get
killed on quit; `ant`'s existing lifecycle code is never touched.

## Key facts established during research (not assumptions)

- **Tauri v2**, no `tauri-plugin-shell` dependency — the existing code deliberately
  reimplements sidecar resolution with `std::process::Command` + manual detach flags
  (Windows `CREATE_NEW_PROCESS_GROUP|CREATE_NO_WINDOW`, Unix `setsid`). New sidecars
  should follow this exact pattern, not introduce a new dependency.
- `tauri.conf.json`'s `externalBin` currently only lists `binaries/ant`; CSP already
  allows `connect-src ... http://127.0.0.1:*` (no CSP change needed for Phase 2).
- `.gitignore` already excludes `src-tauri/binaries/`.
- There's an established sidecar-acquisition convention: `scripts/download-sidecar.sh`
  `.ps1` (fetch prebuilt release archive → extract → rename to `<name>-<triple>.ext` →
  drop in `src-tauri/binaries/`) and `scripts/setup-sidecar.*` (build from a sibling
  source checkout). New sidecars should get sibling scripts in the same shape.
- `ensure_daemon_running` is triggered from the **frontend** (`stores/nodes.ts:89`,
  called from `app.vue`'s `onMounted`), not from Rust's `.setup()` hook. Following this
  existing convention for qbittorrent/x0xd (rather than inventing a backend-autostart
  path) keeps the new code consistent with how this app already works.
- **qBittorrent GitHub releases ship no portable Windows zip** — only an NSIS installer
  (`qbittorrent_<ver>_x64_setup.exe`, from https://github.com/qbittorrent/qBittorrent/releases).
  Per user direction, the sidecar is sourced from this **official installer**, run
  silently to a known temp directory rather than via a third-party repackage (avoids
  trusting an unofficial redistributor for a bundled executable):
  `qbittorrent_<ver>_x64_setup.exe /S /D=<temp dir>` (NSIS silent-install convention —
  `/D` must be the last argument and an absolute path, per NSIS's own rules). The
  installer then runs and writes `qbittorrent.exe` + dependencies into `<temp dir>`,
  which the script copies into `src-tauri/binaries/qbittorrent-<triple>.exe`, unlike
  `ant`'s direct unzip-and-copy. Needs confirming during implementation that
  qBittorrent's installer is in fact NSIS-based and honors `/S /D=`.
- **x0xd** (saorsa-labs/x0x) ships clean per-platform `tar.gz`/`.zip` archives (e.g.
  `github.com/saorsa-labs/x0x/releases/latest/download/x0x-<platform>.tar.gz`)
  containing the daemon — no installer-extraction trickery needed, unlike qBittorrent.
  Per its README: invoked as `x0xd` directly with **no required flags** — it
  self-configures on first start and writes `api.port`/`api-token` to its own
  platform-default data directory (`~/.local/share/x0x/` on Linux,
  `~/Library/Application Support/x0x/` on macOS, `%APPDATA%\x0x\` on Windows — the same
  `dirs`-crate convention `ant-core` already uses for its own `%APPDATA%\ant`, per
  `config::discover_daemon_url()` at [config.rs:100-120](../src-tauri/src/config.rs#L100-L120)).
  No custom data-dir flag is needed or available; `x0x_ops.rs` should mirror
  `discover_daemon_url()`'s exact approach (the `dirs` crate + a Windows-specific
  `%APPDATA%` env-var read) rather than Tauri's `app.path().app_data_dir()` — that API
  resolves to *this app's own* identifier-scoped folder (`%APPDATA%\com.autonomi.ant-gui\`),
  not x0xd's self-chosen `%APPDATA%\x0x\`. Exposes `GET /health` with no auth required
  (everything else needs the bearer token, irrelevant to Phase 2).
- qBittorrent's config file subpath under `--profile=<dir>` is expected to be
  `<dir>/config/qBittorrent.ini` (one level — `Profile::path(Config)` under a custom
  profile), based on qBittorrent's source layout and corroborated by the user's own
  install, where the *default* (non-profile) mode writes `qBittorrent.ini` directly
  under `%APPDATA%\qBittorrent` with no extra nesting. This is inference from default
  mode, not a direct observation of `--profile` mode, so `write_qbit_config()` should
  still confirm it by running the real binary once with `--profile=<tmp>` and checking
  where the file actually lands before hardcoding the write path.

## Sub-phases

### 2a — Acquire all three binaries (no Tauri/Rust code)

- Write `scripts/download-sidecar-qbittorrent.ps1`/`.sh` and
  `scripts/download-sidecar-x0x.ps1`/`.sh` (the `ant` script already exists). See the
  "Sidecar acquisition scripts" part of Design for what each does.
- Run all three (existing `download-sidecar.ps1` for `ant`, plus the two new ones) so
  `src-tauri/binaries/` ends up with `ant-x86_64-pc-windows-msvc.exe`,
  `qbittorrent-x86_64-pc-windows-msvc.exe`, `x0xd-x86_64-pc-windows-msvc.exe`.
- While qBittorrent is in hand, do the one empirical check the Design relies on: run it
  manually once with `--profile=<tmp dir>` and confirm exactly where it writes its INI
  file, before that path gets hardcoded into `qbit_ops.rs` in 2b.
- **Success criterion:** all three `.exe` files exist with correct Tauri triple-suffixed
  names, and each runs standalone from a terminal (e.g. `--version`) without error.

### 2b — qBittorrent sidecar end-to-end

- Build the full `sidecar.rs` shared helper now (binary discovery, detached spawn,
  kill-by-PID, PID-file read/write) — x0xd in 2d reuses it as-is, but qBittorrent
  alone needs all of it, so there's no reason to build a partial version first.
- Build all of `qbit_ops.rs`: port fallback (8080→8083), profile dir, config writing,
  `ensure_qbittorrent_running`, `get_qbit_port`, `stop_qbittorrent`, PID-file adoption.
- `config.rs`: add `qbit_webui_port`.
- `lib.rs`: register the qbit commands, manage `QbitState`, and add the
  `RunEvent::Exit` hook — for now it only calls `stop_qbittorrent` (x0x joins it in 2d).
- `tauri.conf.json`: add `binaries/qbittorrent` to `externalBin`.
- Frontend: `stores/sidecars.ts` with just the qbittorrent half; wire into `app.vue`.
- **Success criterion:** app launches, qbittorrent.exe starts silently,
  `curl http://localhost:8080/api/v2/app/version` (or the fallback port) returns a
  version string, quitting the app kills qbittorrent.exe, and relaunching after a
  forced kill adopts the orphan via its PID file instead of double-spawning.

### 2c — Regression check with `ant` alongside qBittorrent

- No new code expected — this is a checkpoint, not a build step. `ant`'s own code path
  (`find_daemon_binary`, `ensure_daemon_running`, the daemon's survive-close behavior)
  is never touched by 2b, so this phase is about confirming that's actually true in
  practice once both are wired into the same app.
- **Success criterion:** with 2b's changes in place, `ant` and `qbittorrent` both start
  on launch without interfering with each other; `ant`'s existing restart/stop commands
  still work unchanged; quitting the app kills `qbittorrent` but leaves `ant` running,
  exactly as before 2b.

### 2d — x0xd sidecar, completing the original Phase 2 criteria

- Build `x0x_ops.rs`: `discover_x0x_url` (port *discovery* via the self-written
  `api.port` file — x0xd has no fixed-port fallback to build, unlike qBittorrent, since
  it always picks its own port), `ensure_x0x_running`, `stop_x0x`, reusing `sidecar.rs`
  from 2b unchanged.
- `lib.rs`: register the x0x commands, manage `X0xState`, extend the `RunEvent::Exit`
  hook to also call `stop_x0x`.
- `tauri.conf.json`: add `binaries/x0xd` to `externalBin`.
- Frontend: extend `stores/sidecars.ts` to also call `ensure_x0x_running`.
- **Success criterion:** all four of the original Phase 2 success criteria hold
  simultaneously — see the full Verification list below.

## Design

The following is the target architecture referenced by the sub-phases above, organized
by file/component rather than by delivery order.

### Shared helper: `src-tauri/src/sidecar.rs` (new, built in 2b)

Two new sidecars need identical binary-discovery and detached-spawn logic. Rather than
duplicating it twice (or risking touching the working, ant-specific
`find_daemon_binary()`), factor a shared, parameterized version used only by the two new
ops files:

- `find_sidecar_binary(bundled_name: &str) -> Option<PathBuf>` — same 3-tier resolution
  as `find_daemon_binary()` (adjacent to exe, adjacent with `-<triple>` suffix,
  `CARGO_MANIFEST_DIR/binaries/` dev path), parameterized by name.
- `spawn_detached(bin_path: &Path, args: &[&str]) -> std::io::Result<u32>` — wraps the
  existing Windows/Unix detach flags, spawns, and **returns the child's PID**
  (`child.id()`). A PID rather than the `Child` handle, because cleanup needs to work
  uniformly for processes spawned this session *and* processes adopted from a previous
  session's PID file (see below) — there's no `Child` object for the latter, only a raw
  PID, so the kill path has to work from a PID either way.
- `kill_pid(pid: u32)` — terminates by raw PID without needing a `Child`: `taskkill /F
  /PID <pid>` on Windows (shell-out, no new dependency), `libc::kill(pid, SIGKILL)` on
  Unix (the `libc` crate is already a dependency for the existing Unix detach logic).
- `read_pidfile(path: &Path) -> Option<u32>` / `write_pidfile(path: &Path, pid: u32)` —
  small shared helpers used by both ops files' PID-file adoption logic below.

`lib.rs`'s existing `find_daemon_binary()` stays untouched — zero risk to the proven ant
path. `ant` doesn't need any of the new PID-file/adoption machinery either, since it's
deliberately never killed by this app.

**Orphan adoption via PID files** (resolves the crash-restart gap from earlier review):
each of qbittorrent/x0xd gets a PID file under `config::config_path()` (e.g.
`qbit.pid`, `x0xd.pid`). `ensure_*_running`'s flow becomes:
1. Probe the HTTP endpoint (existing detection logic, unchanged).
2. If responsive: read the PID file, if present, and store that PID in state as
   "adopted" — this session now owns killing it on exit even though it didn't spawn it.
   Return the URL.
3. If not responsive but a PID file exists: it's stale (from a crashed previous
   session) — delete it.
4. Resolve the binary, spawn detached, get the new PID, write it to the PID file, store
   it in state, poll for readiness, return the URL or an error.
5. On clean exit: kill the stored PID (if any) and delete the PID file.

This deliberately uses the HTTP probe (step 1) as the liveness signal rather than a
separate OS-level "is this PID still alive" check — a stale/reused PID would have to
also coincidentally be serving the exact expected API on the exact expected port to be
mistaken for the real thing, which the existing detection logic already rules out for
free. Simpler than adding a second, redundant alive-check per platform.

### `src-tauri/src/qbit_ops.rs` (new, built in 2b)

- `QbitState { pid: Mutex<Option<u32>> }`, managed via `.manage()`.
- **Port fallback** (per the spec's Section 6 callout — 8080 has no guarantee of being
  free): `resolve_free_port() -> Option<u16>` tries binding a `TcpListener` to
  `127.0.0.1:8080`, then `8081`, `8082`, `8083` in sequence, dropping the listener
  immediately on the first success (we're only probing availability, not holding the
  port — qBittorrent binds it for real) and returning that port. Returns `None` (a hard
  error for the caller) if all four are taken — no further fallback beyond this list.
- `qbit_profile_dir()` — reuses `config::config_path()` (already `dirs::config_dir()
  /autonomi/ant-gui`) with a `qbittorrent-profile` subdirectory, keeping AntTorrent's
  qBit instance isolated from any system install, consistent with the existing config
  layout rather than inventing a new root.
- `write_qbit_config(port: u16)` — writes the `[LegalNotice]/[Preferences]` INI content
  from CLAUDE.md to the verified config subpath with `WebUI\Port=<port>`. If the file
  already exists, only the `WebUI\Port=` line is rewritten in place (so a port that
  shifted between runs takes effect) — everything else in the file is left untouched,
  preserving the user's in-app WebUI settings.
- `#[tauri::command] async fn ensure_qbittorrent_running(state) -> Result<String, String>`
  — extends the probe → adopt-via-PID-file → spawn-fresh flow described above with port
  resolution: probe against the port last recorded in `AppConfig.qbit_webui_port`
  (defaults to 8080 if never set) via `GET /api/v2/app/version`; if responsive, adopt as
  before. If not responsive, call `resolve_free_port()`, `write_qbit_config(port)`,
  persist the resolved port back to `AppConfig` (`config::AppConfig::load()` →
  mutate `qbit_webui_port` → `.save()`, mirroring the existing first-launch
  download-dir-persist pattern at [lib.rs:90-100](../src-tauri/src/lib.rs#L90-L100)),
  resolve the binary via `sidecar::find_sidecar_binary("qbittorrent")`, spawn with
  `--profile=<dir>` (qBittorrent reads the port from the config file we just wrote, not
  a CLI flag). Polls the HTTP endpoint (~5s budget, like the daemon does) before
  returning the URL.
- `#[tauri::command] fn get_qbit_port() -> Result<u16, String>` — loads `AppConfig` and
  returns `qbit_webui_port` (default 8080), so the frontend can read the resolved port
  independently of the `ensure_qbittorrent_running` call (e.g. on a later page mount).
- `#[tauri::command] fn stop_qbittorrent(state) -> Result<(), String>` — kills the stored
  PID (if any) via `sidecar::kill_pid` and deletes the PID file; used by the exit hook.
- Linux follow-up (not implemented now, but the function signatures are written so only
  the binary name and config-writing logic need to change, per CLAUDE.md): `nox` instead
  of the GUI binary, same `--profile` flag and port-fallback logic.

### `src-tauri/src/config.rs` changes (2b)

- Add `qbit_webui_port: u16` to `AppConfig`, with `#[serde(default = "default_qbit_webui_port")]`
  and `fn default_qbit_webui_port() -> u16 { 8080 }`, matching the existing style used
  by `daemon_url`/`theme_mode` (plain typed field + serde default fn, not `Option`,
  since this always has a meaningful value). Add the field to `Default for AppConfig`
  alongside the others.

### `src-tauri/src/x0x_ops.rs` (new, built in 2d)

- `X0xState { pid: Mutex<Option<u32>> }`.
- `discover_x0x_url()` — mirrors `config::discover_daemon_url()` 1:1 (same `dirs`-crate
  + Windows `%APPDATA%`-env-var approach), but pointed at x0xd's own self-chosen
  directory (`<data root>/x0x/api.port`) instead of `ant`'s. No data-dir flag exists or
  is needed — x0xd always writes there on its own. Builds `http://127.0.0.1:<port>`.
- `#[tauri::command] async fn ensure_x0x_running(state) -> Result<String, String>` — same
  probe-then-adopt-via-PID-file-then-spawn-fresh flow described above, against
  `config::config_path().join("x0xd.pid")`, `discover_x0x_url()` plus `GET /health` as
  the probe, and `sidecar::find_sidecar_binary("x0xd")` spawned with **no args** for a
  fresh start. Polls for the port file + `/health` before returning the URL.
- `#[tauri::command] fn stop_x0x(state) -> Result<(), String>` — kills the stored PID (if
  any) via `sidecar::kill_pid` and deletes the PID file; used by the exit hook.

### `src-tauri/src/lib.rs` changes (split across 2b and 2d)

- Add `mod sidecar; mod qbit_ops; mod x0x_ops;` and `.manage(qbit_ops::QbitState::new())`
  / `.manage(x0x_ops::X0xState::new())`.
- Register `qbit_ops::ensure_qbittorrent_running`, `qbit_ops::get_qbit_port`,
  `qbit_ops::stop_qbittorrent` in 2b; `x0x_ops::ensure_x0x_running`, `x0x_ops::stop_x0x`
  in 2d; all in `invoke_handler![...]`.
- Change `.run(tauri::generate_context!())` to `.build(tauri::generate_context!())?` and
  call `.run(...)` on the built app with a closure that matches `tauri::RunEvent::Exit`
  to call `stop_qbittorrent` (2b) and `stop_x0x` (2d) synchronously (kill the stored
  PID, delete the PID file). **`ant` is deliberately left out of this hook** — its
  current survive-close behavior is unchanged, per the user's explicit decision.

### `src-tauri/tauri.conf.json`

- `externalBin`: `["binaries/ant", "binaries/qbittorrent", "binaries/x0xd"]` (qbittorrent
  added in 2b, x0xd in 2d).

### Sidecar acquisition scripts (new, mirroring `download-sidecar.*`, built in 2a)

- `scripts/download-sidecar-qbittorrent.ps1` / `.sh` — download the latest
  `qbittorrent_<ver>_x64_setup.exe` from `qbittorrent/qBittorrent` releases, run it
  silently to a fresh temp directory (`/S /D=<temp dir>` — confirm this installer is
  NSIS-based and honors these flags during implementation), copy the resulting
  `qbittorrent.exe` (+ required DLLs) from that temp directory to
  `src-tauri/binaries/qbittorrent-<triple>.exe`.
- `scripts/download-sidecar-x0x.ps1` / `.sh` — download `x0x-windows-x64.zip` (or the
  matching platform archive) from `saorsa-labs/x0x` releases, extract `x0xd`, place as
  `src-tauri/binaries/x0xd-<triple>.exe`.
- Extend `README.md`'s "Building" section to mention both new scripts alongside the
  existing `ant` instructions.
- CI wiring (`.github/workflows/release.yml`) for these two sidecars is explicitly
  **out of scope** for this plan — Phase 2's success criteria are local-dev checks only.

### Frontend wiring (minimal — full status UI is part of the VueTorrent-merge follow-up)

- `stores/sidecars.ts` (new) — a small Pinia store with an `init()` action that fires
  `invoke('ensure_qbittorrent_running')` (2b) and `invoke('ensure_x0x_running')` (2d) in
  parallel, storing the resolved qBittorrent URL/port from the former's return value,
  `console.warn`-and-continue on failure (same fire-and-forget style as
  `nodesStore.init()` at [nodes.ts:83-117](../stores/nodes.ts#L83-L117), but without the
  polling/reconnect machinery — that's deferred to the VueTorrent-merge phase). Also
  exposes the port via `invoke('get_qbit_port')` for any later mount that needs it
  independently of `init()` having run first.
- `app.vue` — call `sidecarsStore.init()` from the existing `onMounted` alongside
  `nodesStore.init()`.

## Known limitations (explicitly deferred, not silently glossed over)

- Crash-restart orphans are handled via PID-file adoption (see Design above), so this
  is resolved rather than deferred. The one residual edge case: if a PID file exists but
  the sidecar *isn't* responsive yet (e.g. the app is restarted within the same ~second
  the prior instance was killed, before the OS has freed the port), the stale-file
  deletion + fresh-spawn path could race a slow-to-exit previous instance. Considered
  unlikely enough not to special-case for Phase 2.
- qBittorrent's WebUI port has a bounded fallback (8080→8083, see Design above), so this
  is resolved rather than deferred. If all four candidates are taken,
  `ensure_qbittorrent_running` returns a hard error rather than trying further ports —
  acceptable for a proof of concept; widening the candidate range is a follow-up if it
  ever triggers in practice.
- Task Manager kills, system shutdown/logoff, and power loss bypass `RunEvent::Exit`
  entirely, so qbittorrent.exe/x0xd.exe can still be left running after those. Accepted
  as a known limitation for this proof of concept — PID-file adoption on the next
  launch (above) is sufficient mitigation; it cleans up the appearance of orphaned
  processes without leaking duplicates. A more robust catch (e.g. a Windows
  `SetConsoleCtrlHandler`/`WM_ENDSESSION` handler to react to more termination signals)
  is explicitly **not** being built now — noted as a future hardening task only.

## Verification

Per sub-phase (see success criteria above for the short version):

**2a:** all three `.exe` files present under `src-tauri/binaries/` with correct
triple-suffixed names; each runs standalone (`--version` or equivalent) from a terminal.

**2b:**
1. `cd src-tauri && cargo check` — confirm the new modules compile.
2. `npm run tauri:dev` — confirm the app launches with no visible console windows.
3. `Get-Process qbittorrent` (PowerShell) — confirm it's running.
4. `curl http://localhost:8080/api/v2/app/version` — expect a version string (8080
   should be free on a clean dev machine, so this is the common case).
5. Quit the app; re-run `Get-Process qbittorrent` — confirm it's gone.
6. Crash-recovery check: relaunch, confirm qbittorrent running, then kill the AntTorrent
   process itself directly (Task Manager) rather than quitting normally — this skips
   the exit hook and leaves qbittorrent.exe orphaned with a stale PID file. Relaunch and
   confirm it adopts the still-running orphan (PID file read, HTTP probe succeeds)
   rather than erroring or spawning a duplicate.
7. Port-fallback check: before launching, occupy 8080 with a dummy listener (e.g.
   `python -m http.server 8080` or a one-line PowerShell `TcpListener`). Launch the app
   and confirm qBittorrent comes up on 8081 instead — check via
   `curl http://localhost:8081/api/v2/app/version` and by confirming `get_qbit_port`
   (or the persisted `config.toml`'s `qbit_webui_port`) reflects `8081`.

**2c:** with `ant` and `qbittorrent` both running, exercise `ant`'s existing
restart/stop commands and confirm they behave exactly as before 2b; quit the app and
confirm `qbittorrent` is killed while `ant` keeps running.

**2d:** the full original Phase 2 criteria, all at once:
1. App launches; `Get-Process qbittorrent,ant,x0xd` shows all three running.
2. `curl http://localhost:8080/api/v2/app/version` (or fallback port) returns a version.
3. Read `<x0x data dir>/api.port`, `curl http://127.0.0.1:<port>/health` — expect ok.
4. Quit the app; re-run `Get-Process` — `qbittorrent` and `x0xd` are gone, `ant` is
   still running.
5. Repeat the 2b crash-recovery check, this time confirming both qbittorrent and x0xd
   are adopted correctly on relaunch.

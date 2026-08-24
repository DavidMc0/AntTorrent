# AntTorrent — progress notes

Running status only. `docs/SPECIFICATION.md` remains the source of truth;
where the two disagree, the spec wins and this file is stale.

**Last updated:** 2026-08-24 · branch `re-parent-vuetorrent` (unpushed)

## Where we are

Phases 1, 1.5, 2a, 2b, 2c complete. **The §5.0a re-parenting is done and
step 7 passed on all nine criteria.**

The tree is now **VueTorrent v2.9.0** (Vite + Vue 3 + Vuetify 3) with ant-ui's
`src-tauri/` on top, re-parented **in place** — Phase 1–2c history, `origin`
and the branch structure all survive, and the `vuetorrent` remote stays
configured for deliberate upstream merges.

Verified green: `vue-tsc` · `npm run build` → `vuetorrent/public` ·
`npm test` 11 files / 54 tests · `cargo check` · step 7 end-to-end against a
real foreign qBittorrent.

Things that moved and will bite if assumed otherwise:

- Frontend builds to **`vuetorrent/public/`**, not `dist/`. Dev server **3000**, not 1420.
- **Sidecar startup lives in Rust's `setup()`**, not the frontend. Phase 3 must not put it back.
- `src/autonomi/` owns the Tauri-bridge boundary; `legacy/ant-ui/` is read-only reference for the §5.1 port list.
- App identity is AntTorrent: own `identifier`, own updater endpoint, own minisign key (`A9BDB356FA058DAA`, private key outside the repo — **back it up**).
- `POLICY_KEYS` is six keys and re-asserts the WebUI handshake; credentials stay first-run-only.

## What happens next

1. **Phase 3 — DONE and verified.** VueTorrent shows live torrent data inside
   the Tauri shell. qBittorrent could not be called from the webview at all
   (no CORS support; CSRF 401s any foreign `Origin`), so its transport now goes
   through Rust via `src/services/qbit/tauriAdapter.ts` — transport only, no
   torrent logic in Rust. The sidecar store is rebuilt as status-reporting
   only. **Outstanding: add-a-magnet via the UI click path needs a human pass**
   — verification drove the add through the API.
2. Port from `legacy/ant-ui/` as each phase needs it — `utils/daemon-api.ts`,
   `stores/wallet.ts`, `stores/nodes.ts`, the wallet/shell components — and
   finish `src/stores/autonomiSettings.ts` (only the devnet slice exists; the
   `load_devnet_manifest` action is still TODO).

### Licensing (§9.7)

**AntTorrent is GPL-3.0** — inherited from VueTorrent, accepted by the owner,
settled. Keep the `LICENSE` file and VueTorrent's copyright notices, and
publish source for any distributed build.

**Still open:** `ant-ui` (the whole of `src-tauri/`) ships **no licence file**.
That is a separate problem the GPL decision does not solve — you cannot
relicense someone else's code, and a GPL-2-only grant would be outright
incompatible. Settle with WithAutonomi **before the first distributed build**.

### Loose ends, none blocking

- `deep-link` still registers the `autonomi://` scheme — collides with ant-ui if both are installed. Needs a decision.
- Version skew: `0.8.2` in `tauri.conf.json` vs `2.9.0` in `package.json`.
- Tauri package skew warning on every run: crate `tauri` 2.10.3 vs `@tauri-apps/api` 2.11.1. `Cargo.toml` says `tauri = "2"`, so `cargo update -p tauri` would align it.
- Nothing pushed yet; `main` is still upstream ant-ui's `a3061f1`.

### Live experiment running (do not kill)

One mainnet node is deliberately left running to accrue real earnings:
**node2, PID varies, antnode 0.17.1**, data dir `%APPDATA%\ant\nodes\node-2`,
rewards address `<rewards address>`, supervised by the `ant` daemon on port 54538.
Started 2026-08-24.

The daemon runs from `src-tauri/target/debug/ant.exe`, so **that file is locked
while a node is being supervised**. Since `tauri-build` 2.6.3 this breaks builds
outright, not occasionally: it re-stages the sidecar unconditionally where the
older version skipped an unchanged file, and panics with
`PermissionDenied … Access is denied` on the locked path.

**Workaround, verified:** stop the daemon → build → relaunch. Node processes are
decoupled from the daemon lifecycle (`kill_on_drop(false)`), so the node keeps
running and keeps earning throughout, and the next daemon adopts it from the
registry by PID. Confirmed live: the node survived a daemon kill and a full
rebuild with its uptime counter unbroken and the same PID.

### Blocking decisions (spec BUILD STATUS table)

Four remain. The two most likely to bite: **the ant daemon reports no earnings
data at all** (§7.10), and the beacon may not share the content upload's
payment batch (§4.4). Also unvalidated: the **payment path at ant-core 0.5.0** —
quoting/Merkle/batching only get real coverage in Phase 6, on mainnet with
real ANT.

# AntTorrent — progress notes

Running status only. `docs/SPECIFICATION.md` remains the source of truth;
where the two disagree, the spec wins and this file is stale.

**Last updated:** 2026-08-24 · branch `re-parent-vuetorrent` · **pushed to
`origin`** (`DavidMc0/AntTorrent`)

## Where we are

**Phases 1, 1.5, 2a, 2b, 2c, §5.0a re-parenting, and Phase 3 are all complete
and verified. Next: Phase 4.**

The tree is **VueTorrent v2.9.0** (Vite + Vue 3 + Vuetify 3) with ant-ui's
`src-tauri/` on top, re-parented **in place** — Phase 1–2c history, `origin`
and the branch structure all survive, and the `vuetorrent` remote stays
configured for deliberate upstream merges. The UI is upstream VueTorrent
(252 files under `src/`); only 11 files there are ours, and most are not UI.

Verified green: `vue-tsc` · `npm run build` → `vuetorrent/public` ·
`npm test` 11 files / 54 tests · `cargo check` · §5.0a step 7 on all nine
identity-asserting criteria · Phase 3 live in the running app.

## What was done in the 2026-08-24 session

1. **Re-identified the app** — `productName`, `identifier`, window title and
   the updater endpoint moved off ant-ui, with AntTorrent's own minisign
   keypair (`A9BDB356FA058DAA`). Left unchanged, a shipped build would have
   auto-updated itself into ant-ui.
2. **Widened `POLICY_KEYS`** from three keys to six, adding the handshake keys
   (`WebUI\Enabled`, `WebUI\HostHeaderValidation`, `LegalNotice\Accepted`).
   Credentials stay first-run-only by design.
3. **Re-parented onto VueTorrent v2.9.0** (§5.0a steps 1–6), in place.
4. **Rewrote §5.0a step 7** to assert *identity*, not reachability — the
   original four criteria pass in all three failure modes Phase 2c found — then
   ran it: **nine of nine passed**, including against a real foreign
   qBittorrent squatting on 18080.
5. **Moved sidecar startup into Rust's `setup()`.** Re-parenting had deleted
   the only caller, leaving an app that killed a qBittorrent it never started.
6. **Aligned Tauri** crate 2.10.3 → 2.11.5 with the npm packages.
7. **Settled §7.10 halfway**: ran a real mainnet node and proved the metrics
   route is dead (see below).
8. **Phase 3**: VueTorrent live inside Tauri via a Rust HTTP transport.
9. **Recorded §9.7 licensing**: GPL-3.0 accepted; ant-ui's grant still open.

## Next session — Phase 4

Phase 4 is the Autonomi Pinia store and a **stub** service. No real uploads, no
wallet, no Rust changes expected. Suggested opening prompt:

> Read CLAUDE.md and docs/PROGRESS.md, then start Phase 4 as briefed in
> §6 of docs/SPECIFICATION.md. Build `useAutonomiStore.ts` as a Pinia store
> mapping torrent hashes to
> `{ status: 'unpinned' | 'uploading' | 'pinned' | 'interrupted', address?, cost?, uploadedAt? }`,
> auto-representing every completed torrent from the existing torrents store as
> `unpinned` if unseen, persisted so pin status survives restarts. Add
> `autonomiService.ts` with stubs only — `uploadPath()` returning a fake address
> after 2s, `getQuote()` returning 0.05 after 500ms — to be replaced in Phase 6.
> Follow VueTorrent's existing store conventions (setup-style Pinia, registered
> in `src/stores/index.ts`). Don't build UI: that's Phase 5.

Two judgement calls worth raising with me before you start:

- **Persistence mechanism.** The Phase 4 brief says "the Tauri store plugin",
  but VueTorrent already uses `pinia-persistence-plugin` with its own backend.
  Picking one is a real decision — the Tauri plugin ties state to the desktop
  shell, VueTorrent's ties it to qBittorrent's config storage.
- **`legacy/ant-ui/` is reference only.** Read from it; never import it.

## Standing constraints (will bite if assumed otherwise)

- Frontend builds to **`vuetorrent/public/`**, not `dist/`. Dev server **3000**, not 1420.
- **Sidecar startup lives in Rust's `setup()`**, not the frontend — do not move it back.
- **qBittorrent is unreachable from the webview.** No CORS support at all, and
  its CSRF check 401s any foreign `Origin`. All calls go through
  `src/services/qbit/tauriAdapter.ts` (transport only — no torrent logic in
  Rust). `tauri-plugin-http` needs both `cookies` **and** `unsafe-headers`.
- **qBittorrent 5.x login returns 204, not `Ok.`** Never compare response bodies.
- `src/autonomi/` owns the Tauri-bridge boundary; `legacy/ant-ui/` is read-only
  reference for the §5.1 port list.
- App identity is AntTorrent; the minisign private key lives **outside the
  repo** at `%USERPROFILE%\.anttorrent\keys\` — **back it up**, it is
  unrecoverable and updates cannot be signed without it.

## Licensing (§9.7)

**AntTorrent is GPL-3.0** — inherited from VueTorrent, accepted by the owner,
settled. Keep the `LICENSE` file and VueTorrent's copyright notices, and
publish source for any distributed build.

**Still open:** `ant-ui` (the whole of `src-tauri/`) ships **no licence file**.
That is a separate problem the GPL decision does not solve — you cannot
relicense someone else's code, and a GPL-2-only grant would be outright
incompatible. Settle with WithAutonomi **before the first distributed build**.

## Live experiment running (do not kill)

One mainnet node is deliberately left running to accrue real earnings:
**node2, PID 19800, antnode 0.17.1**, data dir `%APPDATA%\ant\nodes\node-2`,
rewards address `<rewards address>`, supervised by the `ant` daemon. Started
2026-08-24, ~104 min uptime at session end.

**Why it matters:** §7.10's metrics-port option is **eliminated** — ant-node
0.17.1 ships with its metrics server compiled out, so `--metrics-port` is a
silent no-op. The remaining choice is **B** (on-chain balance delta, aggregate
only) vs **C** (the node's local `paid_list.mdb`, per-node but undocumented).
Once the address has actually been paid, check the Arbitrum One balance to
confirm B end-to-end, and spike `paid_list.mdb` to see whether its contents
mean what the name implies.

**Build lock:** the daemon runs from `src-tauri/target/debug/ant.exe`, so that
file is locked while a node is supervised. Since `tauri-build` 2.6.3 this
breaks builds outright — `PermissionDenied … Access is denied`.
**Workaround, verified twice:** stop the daemon → build → relaunch. Nodes are
decoupled from the daemon (`kill_on_drop(false)`), keep running and keep
earning, and the next daemon adopts them from the registry by PID.

## Loose ends, none blocking

- `deep-link` still registers the `autonomi://` scheme — collides with ant-ui if both are installed. Needs a decision.
- Version skew: `0.8.2` in `tauri.conf.json` vs `2.9.0` in `package.json`.
- `.env.development` still points the Vite dev proxy at qBittorrent port 8080. Harmless now that the adapter bypasses the proxy, but misleading.
- `main` is still upstream ant-ui's `a3061f1`; all work is on `re-parent-vuetorrent`.

## Blocking decisions (spec BUILD STATUS table)

Four remain, none gating Phase 4. Most likely to bite: **the earnings data
source** (§7.10, now narrowed to B vs C) and whether the beacon shares the
content upload's payment batch (§4.4). Also unvalidated: the **payment path at
ant-core 0.5.0** — quoting/Merkle/batching only get real coverage in Phase 6,
on mainnet with real ANT.

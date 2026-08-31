# AntTorrent — Persistent project context for Claude Code

Read this file at the start of every session. It orients you; it is not the spec.

## Source of truth

**`docs/SPECIFICATION.md` (currently v1.1) is the single source of truth.** It
supersedes every earlier spec — including the v0.4 `.docx`, any plan document in
`docs/`, and anything stated in a previous conversation. Read it before making
changes. Sections 2 (Architecture), 5 (Repository map) and 6 (Build phases) are
the ones you will need most often.

Two conventions in that document, both binding:
- `⛔` / `ℹ Resolved` — settled. Treat as fact; do not re-derive or re-litigate.
- `⚠ Open question` — unresolved. Surface to the project owner; do not assume an
  answer.

`docs/phase2-plan.md` predates v1.0 and is superseded. Ignore it.

## What this project is

A desktop BitTorrent client with Autonomi permanent archival, node earnings, and
decentralised discovery layered on top. Familiar torrent UX first; Autonomi
features are additive and optional.

## Repository state — read before touching the frontend

**The §5.0a re-parenting is DONE.** This tree is now **VueTorrent v2.9.0**
(Vite + Vue 3 + **Vuetify 3**) with ant-ui's `src-tauri/` on top. It was done
in place, so the Phase 1–2c history, `origin` and the branch structure all
survive; the migration lives on `re-parent-vuetorrent`. There is no Nuxt and
no Tailwind here any more — do not reintroduce either.

What that means now:
- All new UI is **Vuetify 3**, written under `src/`. VueTorrent's own layout
  and component conventions apply.
- The frontend builds to **`vuetorrent/public/`**, not `dist/` — that is what
  `frontendDist` points at. The dev server is on **3000**, not 1420.
- `src/autonomi/` holds everything that talks to the Tauri bridge (payment,
  wallet config, contract ABIs). Keep that boundary: nothing in there touches
  qBittorrent, and nothing in VueTorrent's `src/services/qbit` touches Tauri.
- **`legacy/ant-ui/` is reference material, not live code.** It holds the
  retired Nuxt frontend because §5.1 says to *port* several of those files
  (`utils/daemon-api.ts`, `stores/wallet.ts`, `stores/nodes.ts`, the wallet
  and shell components) rather than rewrite them. Read from it; never import
  from it, and never wire it into a build. `vitest` excludes it deliberately.
- `stores/sidecars.ts` and the old `app.vue` sidecar wiring were rebuilt in
  Phase 3 against VueTorrent's root component; `src/stores/sidecars.ts` is
  live and reports status only.
- Rust work in `src-tauri/` came across unchanged and is still the keeper.

## Build status

Phases 1, 1.5, 2a, 2b, 2c, the §5.0a re-parenting, **Phase 3 and Phase 4 are
all complete and verified** (August 2026). §5.0a step 7 passed on all nine
identity-asserting criteria. **Next: Phase 5 (Autonomi UI layer).**

Phase 3 is fully closed: the Transfers page renders live sidecar data,
progress updates in real time, and **adding a magnet by clicking through the
UI was exercised by hand and succeeded** (2026-08-24 session) — the last
outstanding acceptance item.

### Phase 4 decisions — settled, and now shipped

- **Persistence: VueTorrent's `pinia-persistence-plugin`, writing to both
  `backendStorage` and `localStorage`** — mirroring `src/stores/vuetorrent.ts`.
  **Not** the Tauri store plugin, which §6's brief names but which is not
  installed anywhere (no `tauri-plugin-store` in `Cargo.toml`, no
  `@tauri-apps/plugin-store` in `package.json`, no `store:*` capability) and
  would drag Rust changes into a frontend-only phase. Pin status is a property
  of the torrent, not of the machine, so `backendStorage` is also the better
  fit: it follows the qBittorrent instance.
- **The restart reconciliation in `useAutonomiStore` must stay keyed on the
  non-persisted `sessionUploads` set.** A run-once flag looks equivalent and is
  not: the watcher runs `immediate: true` at store creation while persistence
  rehydrates asynchronously, so the flag burns before the persisted entries
  arrive and a stranded upload reads `uploading` for ever. Do not "simplify".
- **`autonomiService.ts` lives at `src/autonomi/autonomiService.ts`**, not
  `src/services/`. It becomes a set of `invoke()` calls in Phase 6, and
  `src/autonomi/` is the Tauri-bridge boundary; `src/services/` stays
  qBittorrent territory. The store itself is `src/stores/useAutonomiStore.ts`,
  registered in both the import and export blocks of `src/stores/index.ts`.

**Sidecar startup lives in Rust's `setup()` hook, not the frontend.** Both
`ensure_qbittorrent_running` and `ensure_daemon_running` are spawned there, so
the lifecycle is symmetric with the `RunEvent::Exit` shutdown hook. Phase 3's
rebuilt sidecar store must **not** reintroduce a frontend-driven start — it
consumes `get_qbit_port` / `get_qbit_credentials` and reports status only.

Four decisions are blocking, listed in the BUILD STATUS table at the top of the
spec; the two Phase 2c raised (the 18080 migration path and foreign-qBittorrent
adoption) are resolved and struck through there. Of the four that remain, the two
most likely to bite: **the ant daemon reports no earnings data at
all** (§7.10), and the beacon may not share the content upload's payment batch
(§4.4). Do not build against either assumption.

## The three-backend architecture — NEVER cross these boundaries

1. **qBittorrent Web API** at `localhost:18080` — ALL torrent data. Always read
   the resolved port via `invoke('get_qbit_port')`; never hardcode it. Accessed
   only from VueTorrent's existing qBittorrent service layer. **No torrent
   logic in Rust** — the readiness/ownership probes in `qbit_ops.rs` are the
   sole exception.
   **The bytes do travel through Rust, and must.** qBittorrent 5.2.2 has no
   CORS support whatsoever (zero `Access-Control-*` in the binary, `OPTIONS`
   returns 501) and its CSRF check 401s any request carrying a foreign
   `Origin` — reads included — so the webview cannot call it directly at all.
   `src/services/qbit/tauriAdapter.ts` is an axios **transport** over
   `tauri-plugin-http`; every call still originates in the Vue service layer.
   Do not read this as licence to add torrent commands to Rust.
2. **Tauri `invoke()` bridge** — ALL Autonomi operations: upload, nodes,
   discovery, EBR, wallet. Never use it for torrent data.
3. **x0xd REST/SSE** at a dynamic port (read from its `api.port` file) — ALL
   gossip. Called only from `x0x_ops.rs` in Rust, never from Vue. Phase 9b.

Pinia stores consume from one backend only. Never mix sources in a store.

## Sidecars

| Bundled name | Binary | Required? | Wired? |
|---|---|---|---|
| `qbittorrent` | qBittorrent 5.2.2 | Core | Yes (Phase 2b) |
| `ant` | ant daemon 0.3.1 | Core | Yes (pre-existing) |
| `x0xd` | x0xd 0.27.0 | Optional | No — Phase 9b |
| — | `antnode` | Optional | Child of the ant daemon, not a Tauri sidecar |

**Sidecar base names are platform-neutral.** `externalBin` resolves
`binaries/<name>-<target-triple>` from one entry across all platforms, so the
torrent sidecar is `qbittorrent` everywhere — never `qbittorrent-nox`, even on
Linux. Earlier spec revisions used that name wrongly throughout; v1.1 removed it.

On quit: qBittorrent is killed, `ant` is deliberately left running (nodes keep
earning). Do not "fix" that asymmetry.

**Sidecar versions are pinned, and the two ant tag series do not match.** The
daemon binary comes from `ant-cli-vX.Y.Z` releases; the `ant-core` crate is
tagged `ant-core-vX.Y.Z`. They are cut on the same dates but numbered
independently and diverged after 0.2.9 — the current pair is **`ant-cli-v0.3.1`
(binary) with `ant-core-v0.5.0` (crate)**, both 2026-07-23. Pair them by release
date, never by assuming the numbers match. Bump the script pin and the
`Cargo.toml` tag together, or neither.

**`antnode` is NOT pinned and upgrades itself under you.** Our version pins
cover the `ant` daemon and the `ant-core` crate only. The daemon silently
upgrades supervised node binaries in place — observed 2026-08-27, when node2
went **0.17.1 → 0.17.2** unprompted, rewriting `nodes/node-2/ant-node`,
restarting the process under a new PID, and updating `node_registry.json`'s
`version` field. It did this with `upgrade_channel:
null`, so a null channel does **not** mean "no upgrades". Consequences:
- **Never record a node's PID as its identity** in docs or code — it changes
  without warning. Identify a node by `service_name` / `data_dir`, and read
  live facts (version, PID, rewards address) from the ant data dir
  (`%APPDATA%/ant`): `node_registry.json` and `daemon.pid`.
- **Never trust a recorded uptime.** Any measurement that assumes a node has
  run continuously since a noted date is invalid. §7.10's option B (on-chain
  balance delta) is unaffected because the chain total is cumulative; anything
  uptime-derived is not.
- The shared `%APPDATA%/ant/bin/` can lag behind — it still held only 0.17.1
  after the upgrade, because the new binary was written straight into the
  node dir.

**Verify a sidecar's version from the running process, never from
`binaries/`.** Archive extraction preserves the original timestamps, so a
freshly downloaded binary can carry an mtime older than the last build; cargo's
mtime-based `rerun-if-changed` then skips re-staging it into
`target/<profile>/`, and the app keeps running the previous version while
`binaries/` shows the new one. This happened on the 0.2.9 → 0.3.1 bump and every
signal looked correct. All three download scripts now stamp install time onto
the binary after copying — do not remove that.

**`evmlib` must track whatever `ant-core` resolves transitively** (0.9.x for
ant-core 0.5.0). A skew does not fail to resolve — cargo builds both copies and
the types stop unifying, giving `expected Wallet, found Wallet`. Re-check on
every ant-core bump.

## Windows dev environment — hard-won, do not re-derive

Dev platform is Windows 11. Windows is the POC target; Linux/macOS are post-POC.

- **No `qbittorrent-nox` exists for Windows.** Use `qbittorrent.exe` with
  `--profile=<dir>`; `General\StartMinimized=true` suppresses the window.
- **The ini lands one folder deeper than you expect:**
  `<profile>\qBittorrent\config\qBittorrent.ini` — an extra `qBittorrent\` layer
  from the default `--configuration` name.
- **`WebUI\Enabled=true` is mandatory.** Without it qBittorrent binds no HTTP
  port at all and logs only `(C) WebUI: Credentials are not set`. Silent failure.
- **qBittorrent does not use bcrypt** and does not read a hash from
  `WebUI\Password`. That combination fails silently. It wants
  `WebUI\Password_PBKDF2="@ByteArray(<b64 16-byte salt>:<b64 64-byte hash>)"` —
  PBKDF2-HMAC-SHA512, 100,000 iterations.
- **`WebUI\LocalHostAuth=false` is rejected** (§5.0b). It removes authentication
  for every local process. Do not reintroduce it, and do not remove the
  credential plumbing. The password is a UUID4 generated once per profile, hashed
  into the ini, with the plaintext persisted to `AppConfig.qbit_webui_password`
  so `get_qbit_credentials` can return it — the hash is not reversible.
- **PowerShell 5.1 needs a UTF-8 BOM** on any script containing em dashes, or it
  fails to parse. All `scripts/download-sidecar*.ps1` carry one.
- **NSIS silent extraction:** `qbittorrent_<ver>_x64_setup.exe /S /D=<dir>` —
  `/D` last, unquoted, absolute. Do not use the PortableApps `.paf.exe` build.

**A supervised node locks the build.** The daemon runs from
`src-tauri/target/debug/ant.exe`, so while any node is supervised that file is
held open, and since `tauri-build` 2.6.3 that breaks builds outright
(`PermissionDenied … Access is denied`). **Before any `cargo` or
`tauri build`/`tauri dev`: `ant node daemon stop`, build, then relaunch.**
Nodes are decoupled from the daemon (`kill_on_drop(false)`), so they keep
running and keep earning across the stop, and the next daemon adopts them from
`node_registry.json`. Verified three times, most recently 2026-08-31.

## Learnings from W@tch (Autonomi + x0x reference app)

Source: `Autonomi_Apps_Reference_v5.md` (2026-08-31), analysing
`github.com/aautonomicc/Watch-It` — the first shipped app running Autonomi
content with an x0x mutability layer. Binding items only; the full assessment
is in `docs/PROGRESS.md`.

- ⛔ **`Client::connect` can return `Ok` with ZERO peers** when every bootstrap
  dial fails (saorsa-core behaviour). Treat 0 peers as failure, explicitly.
  **Our `autonomi_ops.rs` currently does not** — it computes `peer_count`, logs
  it, and reports `Connected` regardless. Fix this in Phase 6.
- ⛔ **`ant file upload` writes a *shrunk* (child) data map for files over
  ~12 MiB, not the root**, and it must be expanded before use. This caused two
  production bugs in W@tch, one of them *after payment had been taken*. Torrent
  payloads are almost always over 12 MiB, so this is on our main path, not an
  edge case. The window between "payment signed" and "upload finalised" is
  where a bug costs real money — treat it as the highest-risk code in Phase 6.
- ⛔ **A public upload stores its root data map as a plaintext chunk.** Public
  means *discoverable by any node operator trawling chunks*, not merely
  addressable. A private upload keeps the map local and the chunks are
  unlinkable noise without it. `dir_upload_public` is our current pin path —
  that is a deliberate choice to make, not a default to inherit.
- ⛔ **Safety wall — applies with more force to a torrent client than to a media
  player, and must be in the Phase 5 UI from the start, not retrofitted:**
  "Upload" always means private, "Publish" always means public, and the UI never
  uses one word where the other applies; public publishing is a **separate
  door, never a toggle** on the private flow, and never a bulk action; per-item
  rights attestation rather than a one-time global checkbox; a typed-confirmation
  ceremony on first publish. Autonomi has no takedown and no moderation, because
  there is no server — say so plainly in the UI.
- **Licensing is over-determined, not in doubt.** `self_encryption` is GPL-3.0,
  so statically linking the Autonomi client stack makes any distributed binary a
  combined GPLv3 work — independently of the GPL-3.0 we already inherit from
  VueTorrent. Ship the notices. This does **not** resolve the ant-ui grant (§9.7).
- **Known-good ant-core pin elsewhere: 0.5.1, rev `81a0a24`** (payment/quote
  fixes, merkle payment parity), reported as a drop-in with no source changes.
  We are on `ant-core-v0.5.0`. A candidate bump **before** Phase 6, not during —
  and `evmlib` must be re-checked against whatever it resolves.
- **Sign the head, not the content.** On a content-addressed network the address
  *is* the hash, so a signature over `(seq, address)` transitively covers the
  content. W@tch dropped in-bundle signature members for this reason.
- ⚠ **The reference doc's Windows section still says "VueTorrent is Nuxt 3".
  It is wrong** — VueTorrent is Vite + Vue 3, settled in §5.0a. Ignore that line
  wherever it appears; do not act on it.

## Certificate handling — do not deviate

The pin certificate is ALWAYS uploaded as a separate standalone chunk AFTER the
main content upload completes, via `chunk_put`. Never bundled into the content
directory. There is exactly one certificate per pin. Applies throughout
Phases 4–9. Certificate construction and signing land in Phase 9b, not Phase 6.

## Documentation lookups

Autonomi **2.0 is canonical**. The only sources of truth are the WithAutonomi
GitHub org and docs.autonomi.com. Ignore `maidsafe/autonomi`, Safe Network-era
material, `antctl`, `sn_*` crates, and CRDT registers, even when search results
or prior knowledge suggest them.

**Date heuristic:** any Autonomi artifact — app, tool release, forum post,
tutorial — dated before roughly **April 2026** is 1.0-era by default and must be
re-validated. Check what a release *links against*, not just whether the repo is
alive.

Every docs.autonomi.com page is available as Markdown by appending `.md`, and a
complete `llms.txt` index exists — fetch those rather than scraping HTML. Install
the official Autonomi Developer Skill if it is not already present.

Use context7 for current docs before writing code against: Tauri 2, ant-core /
Autonomi SDK, Vue 3, Vuetify 3, WalletConnect AppKit (reown-com/appkit).

## Canonical repositories

- **Target base repo:** https://github.com/VueTorrent/VueTorrent
- **Rust backend + wallet source:** https://github.com/WithAutonomi/ant-ui
- **ant daemon binaries:** https://github.com/WithAutonomi/ant-client/releases
- **x0x binaries:** https://github.com/saorsa-labs/x0x/releases
- **qBittorrent binaries:** https://github.com/qbittorrent/qBittorrent/releases
  (pin a version — never `latest`)
- **Autonomi docs:** https://docs.autonomi.com/developers

## Testing

**Develop on a local devnet; accept on mainnet.** (Amended 2026-08-31 — the
earlier "mainnet only, there is no free environment" rule conflated the retired
alpha testnet with the absence of any free option. See §9.2 of the spec.)

- **Local devnet is the Phase 6 development loop.** The ant-core payment path
  (quoting, Merkle batching, upload finalize) gets its first exercise there, not
  on first contact with real money. The plumbing already exists here:
  `load_devnet_manifest` in `src-tauri/src/lib.rs`, loopback-QUIC handling in
  `autonomi_ops.rs`, devnet overrides in `src/stores/autonomiSettings.ts` and
  `src/autonomi/wallet-config.ts`. Upstream entry point is `ant dev start
  --ant-node-dir ../ant-node`, from the **`ant-dev` package in `ant-sdk`** —
  *not* the direct-network `ant` CLI. Two different tools share the name `ant`.
  Devnet manifest field shapes are volatile upstream; fetch the live reference.
- **Mainnet remains the acceptance environment.** Nothing is signed off on
  devnet alone. Test artifacts are tiny (beacons 37–49 bytes, certificates a few
  hundred), so keep a small ANT balance and always keep the cost-estimate call
  in the loop so no test upload is unbounded.

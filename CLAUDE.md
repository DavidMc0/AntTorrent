# AntTorrent — Persistent project context for Claude Code

Read this file at the start of every session. It orients you; it is not the spec.

## Source of truth

**`docs/SPECIFICATION.md` (currently v1.4) is the single source of truth.** It
supersedes every earlier spec — including the v0.4 `.docx`, any older plan
document in `docs/`, and anything stated in a previous conversation. Read it
before making changes. Sections 2 (Architecture), 5 (Repository map) and 6
(Build phases) are the ones you will need most often.

**The next stage is planned in [`docs/plan/next-stage-plan.md`](docs/plan/next-stage-plan.md)**
(2026-12-29): the ordered PR list, the publish format and the UI direction. The
owner's locked decisions from it are summarised below and in spec §6.0
(D1–D12). They override older text here, in the spec and in the archive.

Two conventions in that document, both binding:
- `⛔` / `ℹ Resolved` — settled. Treat as fact; do not re-derive or re-litigate.
- `⚠ Open question` — unresolved. Surface to the project owner; do not assume an
  answer.

`docs/phase2-plan.md` predates v1.0 and is superseded. Ignore it.

## What this project is

A desktop BitTorrent client with Autonomi permanent archival, node earnings, and
decentralised discovery layered on top. Familiar torrent UX first; Autonomi
features are additive and optional.

## Locked decisions (owner, 2026-12-29) — these override older text

Spec §6.0 D1–D12 has the detail. **The docs are ahead of the code:** most of
these are not built yet. The plan's section 6 lists the PRs that build them.

1. **Metadata goes inside the manifest** (format A4), with explicit `format`
   and `paths` versions. Never in the tar bundle.
2. **A single small file is stored standalone** (B3+): if exactly one
   non-padding file is under 128 MiB, and it is at least 3 bytes, no bundle.
3. **The `ant` daemon is not started at launch**, only on first use, meaning
   node management. On exit, stop it only if this session started it **and** no
   nodes were started that need it. Otherwise leave it running.
4. **Autonomi lookup is on request only, and never for private torrents.**
5. **Public name: "permanent copy"**; the verb is **"Publish"**.
6. **The compact table is the default view.** List and grid stay available.
7. **The client-only preview is a formal milestone**, with publishing hidden.
   ~~Ask Autonomi about the ant-ui licence now.~~ **Resolved 2026-12-29
   (owner):** no permission is needed from Autonomi for ant-ui, as long as it
   is properly attributed. Keep the credits in `README.md` and
   `THIRD_PARTY_NOTICES.md`; the installer ships the notices and `LICENSE`.
8. **Payment safety comes first:** the gaps in the plan's section 2 must be
   fixed before any mainnet publish.
9. **A Tauri-free Rust core comes early** (plan PR 9), before format v1.
10. **Match files by qBittorrent's padding-aware index**, and require the file
    count and every size to match. Never match by path and size.
11. **"Add stopped" must send `stopped`, not `paused`.** qBittorrent 5.2.2
    ignores `paused`.

⚠ **Open, for the owner to decide before mainnet:** whether to keep reserving
the `.anttorrent` folder name. Do not assume an answer.

## Repository state — read before touching the frontend

**The §5.0a re-parenting is DONE.** This tree is now **VueTorrent v2.9.0**
(Vite + Vue 3 + **Vuetify 3**) with ant-ui's `src-tauri/` on top. It was done
in place, so the Phase 1–2c history, `origin` and the branch structure all
survive. All of it is on `main` since 2026-12-11; ant-ui is `upstream/main`. There is no Nuxt and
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

Phases 1, 1.5, 2a, 2b, 2c, the §5.0a re-parenting, **Phases 3, 4 and 5 are
all complete and verified** (Aug–Sep 2026). §5.0a step 7 passed on all nine
identity-asserting criteria. **Phase 6 (live Autonomi backend) is in progress:**
every devnet item is done, including multi-batch Merkle (2026-11-16); mainnet acceptance
remains. `docs/PROGRESS.md` has the current state.

**Order of work since 2026-12-29:** follow the PR list in the plan, section 6.
The client-only preview is the first milestone. Payment safety and format v1
land before the first mainnet publish.

**The roadmap was revised in spec v1.3 (2026-11-10): read §6.0 before any
phase brief.** In short:
- Every publish will carry the torrent's metadata (tracker-less), and this
  must land **before the first mainnet publish** because it changes
  addresses. (2026-12-29: it goes **inside the manifest**, spec §6.0 D1.)
- A new **Phase 6.5** (publish UX, retrieval, share links) comes before
  Phase 7.
- Retrieved content is verified by **qBittorrent's own recheck**, not a
  custom verifier.
- Phase 9b builds publisher feeds only; x0x gossip is an optional
  **Phase 9c**; the BEP 44 commands are removed.
- Phase 7 keeps ant-ui's `daemon_request` proxy; earnings are aggregate only,
  counted from payments received, never as a balance delta.
- The owner confirmed all of §6.0 (R1–R11) on 2026-11-10. Treat it as settled.

**Finished-phase records and superseded designs live in
`docs/archive/SPECIFICATION-archive.md`** (moved verbatim at v1.3). Its
`ℹ Resolved` / `⛔` blocks for §5.0a and Phases 1–5 are still binding; its
superseded designs (EBR, signed certificates, the custom verifier, BEP 44)
must not be built. Read it only when you need that detail.

### Phase 5 — Publish is the only door (owner decision, 2026-09-27)

- **AntTorrent has no private upload.** Storing on Autonomi exists so others
  can download when no one is seeding; a private upload cannot serve them.
  Every store is a public **Publish** via `publishPath()` in
  `autonomiService.ts`. Do not add a private variant or a `public` flag
  without the owner revisiting this (§3.5 of the spec).
- The safety wall still applies to that one door: UI copy always says
  "Publish"; `PublishConfirmDialog.vue` demands a per-item attestation every
  time and a typed `PUBLISH` on the first publish (`hasPublished` in
  `useAutonomiStore`); no Autonomi action is ever offered for a
  multi-selection; the no-takedown statement stays in the dialog.
- The store keeps the spec's status names (`pinned`, `uploading`, …); only
  user-facing copy says "Published" / "Publishing". What is published is a
  **"permanent copy"** (2026-12-29); never promise "forever".
- **Every publish is a hybrid manifest** (owner decision, 2026-11-01,
  superseding tar-only; spec §4.1):
  - It is an ADR-0006 `.ant` manifest stored as a public file, whose
    address is the torrent's address (see "No raw chunks" below).
  - ~~The bundle always carries the torrent's tracker-less metadata at
    `.anttorrent/metadata.torrent` (spec §6.0 R1, `torrent_metadata.rs`).~~
    **Superseded 2026-12-29:** the metadata goes in the manifest's
    `anttorrent` field, with the `format` and `paths` versions (spec §6.0 D1).
    The code still uses the bundle until plan PR 12.
  - Files ≥ 128 MiB are published individually; the rest go into one
    deterministic tar bundle. `publish_ops.rs` packs sorted entries with
    fixed mode/mtime/uid. Symlinks are refused. **Since 2026-12-29:** a single
    small file is stored standalone, with no bundle (spec §6.0 D2).
  - **Since 2026-12-29** entry paths come from the verified metadata.
    qBittorrent only locates the files on disk (spec §6.0 D1, D10).
  - Entry paths go through the `anttorrent-paths-v1` sanitiser. Never store
    a rename table, and never change the sanitiser or `SPLIT_THRESHOLD`
    casually — both change published addresses.
  - Each upload pays the **cheaper** of wave-batch and Merkle, never
    ant-core's `Auto` blindly — **within a per-publish memory budget**
    (25% of available memory, 64–512 chunks), because wave-batch holds every
    chunk in RAM until stored. The mode changes cost only, never addresses.
  - Built 2026-11-01 in `publish_layout.rs` (pure, unit-tested: sanitiser,
    layout, chunk model, mode rule, bundle) and `publish_ops.rs` (commands,
    including `retrieve_publish`). The sanitiser deliberately does not call
    ant-core's `portable_component` / `fold`.
- **Merkle cost is `median16(prices) × 2^depth` per batch** (upper median of
  the 16 candidates, max across pools), not the pool's sum. ant-ui's port
  approved the sum and every Merkle payment reverted; `merkleWorstCaseAtto` in
  `payment.ts` is the one place this is computed. Verified on devnet.
- **A beacon is only ever written after the content has stored.** It claims
  "this torrent is on Autonomi"; it must never exist for content that failed.
- AntTorrent's strings are in `src/locales/autonomi.en.json`, **not**
  `en.json` — the upstream locale files are Tolgee-generated and are
  overwritten wholesale on merge.
- The wallet store (`src/stores/wallet.ts`) is real since Phase 6:
  WalletConnect via Reown AppKit on mainnet, the devnet manifest's key on a
  devnet, through the same external-signer path.
- **A hybrid (v1 + v2) torrent gets two beacons**, one per infohash (decided
  2026-11-07, spec §4.3). This needs qBittorrent's **libtorrent 2.0** build —
  the lt 1.2 build reports no v2 hash. Never pin a non-lt20 installer.
- **A paid publish whose storing falls short is resumable, never lost**:
  `confirm_publish` retries, then returns `stalled` and parks the payment
  material in memory; `resume_publish` finishes it at no extra cost. Quitting
  the app abandons it (ant-core's resume handles are not serialisable).
  **"Never lost" is not yet true in every case:** the plan's section 2 lists the
  gaps, and they must be fixed before mainnet (spec §6.0 D8). Plan PR 4 fixes
  gaps 1, 2, 3 and 5; PR 7's journal is for 4 and 6, so **quitting still loses
  an unfinished payment**.
- **Payment safety rules (plan PR 4, 2026-12-29):**
  - A payment function in `payment.ts` throws anything other than
    `PaymentUnknownError` only when that payment certainly did not happen.
    Unrecognised wallet errors count as unknown.
  - `autonomiService.ts` keeps a ledger per publish. Never call
    `cancel_publish` unless every payment is certainly unpaid; Rust refuses too.
  - Call `begin_payment` before the wallet is asked to pay.
  - Never call `location.reload()` directly. Use `useReloadGuard`.
  - Never call `localStorage.clear()` directly. Use `clearLocalSettings`.

**qBittorrent's startup lives in Rust's `setup()` hook, not the frontend.**
`ensure_qbittorrent_running` is spawned there. ~~Both
`ensure_qbittorrent_running` and `ensure_daemon_running` are spawned there, so
the lifecycle is symmetric with the `RunEvent::Exit` shutdown hook.~~
**Superseded 2026-12-29 for the `ant` daemon:** it is not started at launch
(spec §6.0 D3). The code still starts it until plan PR 8 removes that call. Phase 3's
rebuilt sidecar store must **not** reintroduce a frontend-driven start — it
consumes `get_qbit_port` / `get_qbit_credentials` and reports status only.

No blocking decision is open: every row of the BUILD STATUS table at the top
of the spec is resolved (the last ones on 2026-11-10, §6.0). Two facts from
it still bite if forgotten: **the ant daemon reports no earnings data at
all** (§7.10), and the beacon is quoted separately from the content (§4.4).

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
   discovery, pointers, wallet. Never use it for torrent data.
3. **x0xd REST/SSE** at a dynamic port (read from its `api.port` file) — ALL
   gossip. Called only from `x0x_ops.rs` in Rust, never from Vue. Phase 9b.

Pinia stores consume from one backend only. Never mix sources in a store.

## Sidecars

| Bundled name | Binary | Required? | Wired? |
|---|---|---|---|
| `qbittorrent` | qBittorrent 5.2.2, **libtorrent 2.0 build** | Core | Yes (Phase 2b) |
| `ant` | ant daemon 0.5.0 | Node management only ("Core" until 2026-12-29) | Yes (pre-existing); to start on first use, not at launch |
| `x0xd` | x0xd 0.27.0 | Optional | No — Phase 9b |
| — | `antnode` | Optional | Child of the ant daemon, not a Tauri sidecar |

**Sidecar base names are platform-neutral.** `externalBin` resolves
`binaries/<name>-<target-triple>` from one entry across all platforms, so the
torrent sidecar is `qbittorrent` everywhere — never `qbittorrent-nox`, even on
Linux. Earlier spec revisions used that name wrongly throughout; v1.1 removed it.

**On launch,** only qBittorrent starts. The `ant` daemon is not started unless
node management needs it (owner decision, 2026-12-29, spec §6.0 D3). Publishing
uses ant-core inside the app and does not need the daemon.

**On quit,** qBittorrent is killed. The `ant` daemon is stopped **only if both**
of these are true, and is otherwise left running:
- it was not already running before AntTorrent launched, so this session
  started it; and
- no nodes were started that need it to be left running.

Never stop it unconditionally: the official Autonomi app shares it, and nodes
rely on it to restart them after a crash or upgrade. There is no `CommandChild`
to kill, because `ant node daemon start` launches the real daemon detached; use
`stop_daemon_internal()`.

~~On quit: qBittorrent is killed, `ant` is deliberately left running (nodes keep
earning). Do not "fix" that asymmetry.~~ (Superseded 2026-12-29 by the rule
above.)

**Sidecar versions are pinned, and the daemon and crate are numbered
independently.** The daemon binary comes from `ant-cli-vX.Y.Z` releases; the
`ant-core` crate is numbered separately (they diverged after 0.2.9). The current
pair is **`ant-cli-v0.5.0` (binary) with `ant-core` 0.17.0 (crate)**,
2026-12-04 (bumped 2026-12-10 from 0.3.13 / 0.15.0). Never assume the numbers
match. Bump the script pin, `scripts/ant-cli.sha256` and the `Cargo.toml`
version together, or none of them.

**Autonomi's GitHub organisation is suspended; its URLs return 404.** Source and
tags are at `gitlab.com/autonomi`, crates on crates.io, and the `ant` binaries
only at `downloads.autonomi.com/ant-cli/<version>/`. The download scripts check
every archive against a SHA-256. To find the current pair: the latest
`ant-cli-v*` tag on GitLab, then `ant-core/Cargo.toml` at that tag. Upstream's
security fixes are often lockfile-only: read the ant-client CHANGELOG's
"Security" entries and `cargo update` those crates here too.

**No raw chunks (owner decision, 2026-12-12; spec §6.0 R0).** Autonomi has
confirmed that raw chunks are being deprecated. AntTorrent stores nothing as a
raw chunk: the manifest, beacons and certificates are all public files. A
beacon's address is computed locally by self-encrypting its known bytes
(`beacon_address` in `publish_ops.rs`). Built 2026-12-12; `Cargo.toml` no
longer enables `raw-chunks`. Never turn it back on.

**Release builds of `ant` have no `ant chunk` command since 0.4.0.** For holder
surveys and beacon reads, use the 0.3.13 binary from
downloads.autonomi.com. Keep it outside `src-tauri/binaries/`: `ANT_TAG` would
install it over the bundled sidecar.

**The daemon release's `bootstrap_peers.toml` changed format at 0.3.8**
(`peers = ["ip:port"]` → `quic = ["/ip4/…/quic"]`). `autonomi_ops.rs` parses it
with ant-core's own `network_defaults::parse_bootstrap_seeds` (accepts both)
and falls back to ant-core's compiled-in seeds. Do not hand-roll that parser
again.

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

**`evmlib` must track whatever `ant-core` resolves transitively** (0.10.x for
ant-core 0.17.0, via ant-protocol 6.0.0 — unchanged since ant-core 0.10). A skew does not fail to resolve — cargo builds both copies and
the types stop unifying, giving `expected Wallet, found Wallet`. Re-check on
every ant-core bump.

## Windows dev environment — hard-won, do not re-derive

Dev platform is Windows 11. Windows is the POC target; Linux/macOS are post-POC.

- **AntTorrent's settings live in `%APPDATA%\AntTorrent`** (since 2026-12-11).
  Never read or write `%APPDATA%\autonomi\ant-gui`: it is the official app's,
  and sharing it lost our qBittorrent password. For a clean profile, run a debug
  build with `ANTTORRENT_CONFIG_DIR` set to an empty folder. The ant data
  folder, `%APPDATA%\ant`, is shared on purpose: both apps use one daemon.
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
`node_registry.json`. Verified three times, most recently 2026-08-31. Once plan
PR 8 lands, relaunching AntTorrent no longer starts a daemon. If you run nodes,
run `ant node daemon start` yourself after building.

## Learnings from W@tch (Autonomi + x0x reference app)

Source: `Autonomi_Apps_Reference_v5.md` (2026-08-31), analysing
`github.com/aautonomicc/Watch-It` — the first shipped app running Autonomi
content with an x0x mutability layer. Binding items only; the full assessment
is in `docs/PROGRESS.md`.

- ⛔ **`Client::connect` can return `Ok` with ZERO peers** when every bootstrap
  dial fails (saorsa-core behaviour). Treat 0 peers as failure, explicitly.
  **Fixed in Phase 6**: `autonomi_ops.rs` checks `Client::network_health()`
  after connect and reports `Failed` on 0 peers; `publish_ops.rs` refuses to
  prepare unless `write_ready`.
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
  door, never a toggle** on the private flow, and never a bulk action
  (AntTorrent resolved this by having **no** private flow — see Phase 5 above); per-item
  rights attestation rather than a one-time global checkbox; a typed-confirmation
  ceremony on first publish. Autonomi has no takedown and no moderation, because
  there is no server — say so plainly in the UI.
- **Licensing is over-determined, not in doubt.** `self_encryption` is GPL-3.0,
  so statically linking the Autonomi client stack makes any distributed binary a
  combined GPLv3 work — independently of the GPL-3.0 we already inherit from
  VueTorrent. Ship the notices. (2026-12-29: `self_encryption` 0.36.2, the
  version used here, is MIT or Apache-2.0. We stay GPL-3.0 through VueTorrent
  and ant-ui.) ~~This does **not** resolve the ant-ui grant (§9.7).~~ The ant-ui
  question is resolved: no permission needed, attribution required (§9.7).
- ~~Known-good ant-core pin elsewhere: 0.5.1, rev `81a0a24`~~ — superseded.
  We moved straight to **ant-core 0.10.0** (2026-09-27, owner decision): on 0.5.x
  an external-signer Merkle upload was capped at ~1 GiB and could report a
  paid-but-incomplete upload as success.
- **Sign the head, not the content.** On a content-addressed network the address
  *is* the hash, so a signature over `(seq, address)` transitively covers the
  content. W@tch dropped in-bundle signature members for this reason.
- ⚠ **The reference doc's Windows section still says "VueTorrent is Nuxt 3".
  It is wrong** — VueTorrent is Vite + Vue 3, settled in §5.0a. Ignore that line
  wherever it appears; do not act on it.

## Discovery is per-publisher pointers — no EBR (owner decision, 2026-11-01)

Spec §8.0 governs. Each publisher owns one Autonomi pointer heading their own
certificate chain; there is no community chain, community tip, merge
certificate or `ebr_ops.rs`. **Never create a pointer whose key is shared or
derivable by others, and never call `pointer_transfer`** — anyone holding the
key can finalise it at `u64::MAX`, a permanent hijack.

## Certificate handling — do not deviate

The pin certificate is ALWAYS uploaded as a separate standalone chunk AFTER the
main content upload completes, as a public file (not `chunk_put`: spec §6.0 R0). Never bundled into the content
directory. There is exactly one certificate per pin. Applies throughout
Phases 4–9. Certificate construction lands in Phase 9b, not Phase 6.

**Certificates are NOT wallet-signed** (owner decision, 2026-11-01, overriding
the earlier signing step). The publisher pointer authenticates the feed, so
there is no per-pin `personal_sign`, and no `signer_address` or `signature`
field. Do not reintroduce them. The only wallet signature AntTorrent asks for
is the one-time publisher-key derivation in spec §8.0. That derivation must
pass the double-sign and signer-address checks, or fall back to a random seed
with a mandatory backup (owner decision, 2026-11-01).

## Documentation lookups

Autonomi **2.0 is canonical**. The only sources of truth are
gitlab.com/autonomi and docs.autonomi.com. Ignore `maidsafe/autonomi`, Safe Network-era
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
- **Rust backend + wallet source:** https://gitlab.com/autonomi/ant-ui
- **ant daemon binaries:** https://downloads.autonomi.com/ant-cli/manifest.json
  (source: https://gitlab.com/autonomi/ant-client)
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
  `src/autonomi/wallet-config.ts`.
  **Run it with `.\scripts\devnet.ps1 start|status|stop`.** It launches
  `ant-devnet` (installed with `cargo install ant-node --version =0.24.0 --bin
  ant-devnet --locked`; ant-node 0.24.0 is what ant-core 0.17 depends on — bump
  them together) with Anvil from `%USERPROFILE%\.foundry\bin` (Foundry
  v1.8.3). ant-sdk's `ant dev start` is only a Python wrapper around the same
  binary plus an SDK gateway we do not need.
  **Always `stop` when done:** the app switches itself to devnet whenever
  `%APPDATA%\ant\devnet-manifest.json` exists, and `stop` is what deletes it.
  On devnet the manifest's funded key signs *through the external-signer
  path*, so devnet exercises the same payment code as mainnet.
  **The regression check is `node scripts/devnet-publish-suite.mjs`.** It
  drives the running app (`tauri dev` with
  `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222`) through
  its own `autonomiService`, then checks every case for a byte-identical
  download and nothing due on re-prepare. The run steps are in its header. It
  refuses to run without a devnet manifest, because it pays without asking.
  Re-run it after any ant-core bump or change to the publish path.
  **ant-devnet nodes never replicate** (verified 2026-11-16 in ant-node
  0.23.1 and 0.24.0): every chunk sits on exactly the 4 peers the client
  stored it on. So the suite's "nothing due" check can fail on a devnet
  while the content retrieves fine, usually for a Merkle chunk stored to
  peers just outside its 7 nearest (see PROGRESS.md, 2026-11-16). Do not
  read that as a bug on its own; survey the chunk's holders with
  `ant chunk get --all-peers` (the 0.3.13 binary) first.
- **Mainnet remains the acceptance environment.** Nothing is signed off on
  devnet alone. Test artifacts are tiny (beacons 37–49 bytes, certificates a few
  hundred), so keep a small ANT balance and always keep the cost-estimate call
  in the loop so no test upload is unbounded.

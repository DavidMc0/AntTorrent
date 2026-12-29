# AntTorrent — Product Specification

**Version 1.4** · BitTorrent client with permanent Autonomi archival, node-based earnings, and decentralised discovery through per-publisher feeds.

| Field | Value |
|---|---|
| Version | **1.4 (2026-12-29)** — The owner's locked decisions for the next stage, in **§6.0 D1–D12**: metadata inside the manifest, a single small file stored standalone, the daemon started only on first use, Autonomi lookup on request only, "permanent copy" naming, the compact table default and a client-only preview milestone. The plan is in `docs/plan/next-stage-plan.md`. Superseded passages are marked in place. **Previously 1.3 (2026-11-10)** — Roadmap review (requested by the owner). **§6.0 is new and governs phase order and scope**: every publish carries the torrent's metadata; a new Phase 6.5 covers publish UX, retrieval and share links ahead of nodes; qBittorrent's own recheck replaces the custom content verifier; Phase 7 is reduced; x0x gossip moves out of Phase 9b into an optional Phase 9c; BEP 44 is removed. The owner confirmed all of it on 2026-11-10. Superseded designs and the records of finished phases moved to `docs/archive/SPECIFICATION-archive.md`. Earlier revision notes (v1.1, v1.2) are in `docs/archive/SPECIFICATION-archive.md`. |
| Status | In development. Phases 1–5 complete; Phase 6 in progress (see BUILD STATUS below). |
| Prepared | 17 June 2026 · v0.9 revision 7 July 2026 · v1.0 revision 25 July 2026 · v1.1 revision 25 July 2026 · v1.2 revision 1 November 2026 · v1.3 revision 10 November 2026 · **v1.4 revision 29 December 2026** |
| Audience | Claude Code / AI-assisted development |
| Licence | All source projects GPL-3.0 (x0x is MIT/Apache-2.0) — confirm compatibility before release |

> **BUILD STATUS — read this first.**
> **Phase 1** (manual proof of concept) — COMPLETE.
> **Phase 1.5** (beacon addressing validation) — COMPLETE AND PASSED on Autonomi mainnet, June 2026. `BLAKE3(payload_bytes)` matches the network chunk address exactly for raw chunks written with `ant chunk put`. Raw chunks are retrieved with `ant chunk get`, **not** the file/DataMap download path.
> **Phase 2a** (sidecar binary acquisition) — COMPLETE. `ant` 0.2.9, qBittorrent 5.2.2, `x0xd` 0.27.0 acquired and verified running standalone.
> **Phase 2b** (qBittorrent sidecar lifecycle) — COMPLETE and verified end-to-end, including crash/orphan adoption by PID.
> **Phase 2c** (qBittorrent hardening — 18080 move, ownership-proven adoption, windowless operation) — COMPLETE and verified end-to-end against a real foreign qBittorrent instance, July 2026. See the resolved blocks in §6.
> **ant-core / daemon alignment** — COMPLETE, on the current release: crate `ant-core-v0.5.0`, binary `ant-cli-v0.3.1` (the numbers differ — pair by release date). Verified at runtime against mainnet with the correct daemon running. See the resolved block in §6.
> **§5.0a repository re-parenting** — COMPLETE, August 2026. Base repo is now VueTorrent v2.9.0 with `src-tauri/` on top, re-parented in place so the Phase 1–2c history survives. **Step 7 re-verification PASSED on all nine identity-asserting criteria** — see the resolved blocks in §5.0a, including the sidecar-startup ownership change it forced.
> **Phases 3, 4 and 5** — COMPLETE (Aug–Sep 2026). Phase 5's UI runs end-to-end on stub data; see `docs/PROGRESS.md`.
> **Phase 6** — IN PROGRESS: backend and frontend built, on ant-core **0.15.0** / ant-cli 0.3.13 since 2026-11-07. Pay-and-store is verified on devnet: the hybrid manifest, dual beacons for hybrid torrents, resumable storing after payment, and a real qBittorrent torrent published through the dialog. Mainnet has not spent ANT yet. See `docs/PROGRESS.md`.
> **Phase 6 devnet publish test** — PASSED 2026-09-27 (100 KB to 300 MB, wave-batch and Merkle, all byte-identical). See `docs/PROGRESS.md`.
> **Discovery decision (2026-11-01)** — per-publisher Autonomi pointers replace EBR. See **§8.0**.
> **NEXT ACTION (2026-12-29):** follow the PR list in [`docs/plan/next-stage-plan.md`](plan/next-stage-plan.md), section 6. The **client-only preview** is the first milestone. Payment safety, the Tauri-free core and format v1 (§6.0 D1, D2, D8, D9) all come before mainnet acceptance.
>
> ~~**NEXT ACTION:** finish **Phase 6**.~~ (Superseded 2026-12-29 by the line above. The list is kept as a record.)
> 1. ~~Bump to the current Autonomi stack (**ant-core 0.14.0 / ant-cli 0.3.12 / ant-node 0.23.1**).~~ **DONE 2026-11-01** — devnet suite re-run green on 0.14, every figure identical to 0.10 (see `docs/PROGRESS.md`).
> 2. ~~Implement the **hybrid manifest** publish format and the cheaper-payment-mode rule (§4.1) on devnet.~~ **DONE 2026-11-01** — devnet suite green on 10 and 25 nodes (see `docs/PROGRESS.md`).
> 3. ~~Bump to ant-core 0.15.0 / ant-cli 0.3.13 / ant-node 0.24.0; dual beacons for hybrid torrents (§4.3); qBittorrent libtorrent 2.0 build; resumable storing after payment; publish through the real dialog on devnet.~~ **DONE 2026-11-07** (see `docs/PROGRESS.md`).
> 4. Investigate the Merkle under-replication finding of 2026-11-07 (`docs/PROGRESS.md`), then run multi-batch Merkle (>256 chunks) on the 25-node devnet — the `multibatch` suite case; never yet run.
> 5. ~~**(v1.3)** Put the torrent's metadata in every publish (§6.0 R1).~~ **DONE 2026-12-12**, devnet suite green (§6.0, "As built"). **To be redone inside the manifest** (2026-12-29, §6.0 D1).
> 6. ~~**(2026-12-12)** Stop using raw chunks (§6.0 R0).~~ **DONE 2026-12-12** with R1.
> 7. Mainnet acceptance (the rest of Phase 6), then Phase 6.5.
>
> ℹ **Raw chunks are being deprecated (2026-12-12).** AntTorrent no longer uses them (§6.0 R0). Every Phase 1.5 and raw-chunk statement below is history.
> 6. Mainnet acceptance through the real Publish dialog with the owner's phone wallet. Read the §3.5 resolved block first — the owner's 2026-09-27 decision that AntTorrent only publishes (public), with no private upload.
> 7. **(v1.3)** Then **Phase 6.5** — publish UX, retrieval and share links (§6.0), ahead of Phase 7.
>
> **Roadmap revised in v1.3 (2026-11-10) — read §6.0 before any phase brief from Phase 6 onward.**
>
> ⚠ **One decision is open before mainnet (2026-12-29):** whether to keep reserving the `.anttorrent` folder name (§6.0 D12).
>
> **Blocking decisions raised by the v1.1 reconciliation — resolve these before the phase named:**
> | Decision | §  | Needed before |
> |---|---|---|
> | **All remaining rows were closed on 2026-11-10 (§6.0 R9, R11): earnings are aggregate-only (option B); the `daemon_request` proxy is kept; BEP 44 is removed. No blocking decision is open.** | §6.0 | — |
> | ~~Earnings data source~~ — **metrics port ELIMINATED** (compiled out of ant-node 0.17.1); now B (on-chain delta, aggregate only) vs C (node's local `paid_list.mdb`, per-node but undocumented) | §7.10 | Phase 7 briefing |
> | ~~Does the beacon really share the content upload's payment batch?~~ — RESOLVED 2026-09-27: separate quote; same tx for wave-batch, extra tx for Merkle (see §4.4) | §4.4 | ~~Phase 6 UX copy~~ |
> | ~~18080 migration path~~ — RESOLVED, no migration needed (see §6) | §6 | ~~Phase 2c~~ |
> | ~~AntTorrent can adopt and then kill the user's own qBittorrent~~ — RESOLVED, ownership proven before adoption (see §6) | §6 | ~~Phase 2c~~ |
> | Typed `node_ops.rs` commands, or keep ant-ui's generic `daemon_request` proxy? | §7.7 | Phase 7 |
> | Does qBittorrent's Web API expose BEP 44 mutable put? (expected: no) | §9.5 | Phase 9b |
| ~~Folder format: manifests vs tar~~ — RESOLVED 2026-11-01: **hybrid manifest** (owner decision; see §4.1). Implement before the first mainnet publish, since it fixes published addresses | §4.1 | ~~Phase 6~~ |
| ~~Payment mode: override ant-core's `Auto` when wave-batch is cheaper?~~ — RESOLVED 2026-11-01: always pay the cheaper mode (needed for the hybrid's cost; §4.1 point 5) | §4.1, §4.5 | ~~Phase 6~~ |
| ~~Keep or drop the per-pin wallet `personal_sign` on certificates?~~ — RESOLVED 2026-11-01: **dropped** (owner decision; see §4.2) | §4.2, §8.0 | ~~Phase 9b~~ |
| ~~Do our target wallets sign deterministically?~~ — RESOLVED 2026-11-01: the main EOA wallets do; smart-contract, passkey and MPC wallets do not. Safeguards adopted (owner decision; see §8.0) | §8.0 | ~~Phase 9b~~ |

---

_Developed through iterative design conversation using Claude (Anthropic)._

## How to Use This Document

This specification is written to be read directly by Claude Code. From v1.0 it is a Markdown file — keep it in the repository (`docs/SPECIFICATION.md` is a sensible location) so Claude Code can open it with `view` instead of having sections pasted into chat, and so revisions diff properly in git.

Work through the build phases in Section 6 in order. Share the relevant phase section at the start of each Claude Code session. **Sections 2 (Architecture) and 5 (Repository map) should be treated as persistent context throughout** — the short-form versions of both belong in `CLAUDE.md`, which Claude Code reads automatically every session.

> ✅ **Claude Code — step zero, before anything else.** Install the official **Autonomi Developer Skill** for Claude Code (see docs.autonomi.com → Developers). It provides a verified, current guide to Autonomi 2.0 APIs and prevents falling back on stale 1.0 knowledge. Note also that every docs.autonomi.com page is available as Markdown by appending `.md` to the URL, and a complete `llms.txt` index exists — fetch those rather than scraping HTML.

The document is organised as follows:
- Section 1 — Vision: the product concept and user story
- Section 2 — Architecture: the complete technical stack and how the pieces connect
- Section 3 — User Experience: every screen, panel, and interaction
- Section 4 — File handling: upload logic including pin certificate and beacon blob
- Section 5 — Repository map: which files come from where, what is new, what is modified. **§5.0a (repository re-parenting) and §5.0b (WebUI auth) are settled decisions — read both before writing code.**
- Section 6 — Build phases: the recommended development sequence with per-phase Claude Code briefs
- Section 7 — Node management: the Autonomi node runner and earnings featureset
- Section 8 — Discovery layer: per-publisher pointer feeds (§8.0, governing), x0x gossip, infohash beacon, certificate design, attack resilience. The EBR design (§8.2–8.6) is superseded and lives in `docs/archive/SPECIFICATION-archive.md`; adjacent options recorded in §8.11.
- Section 9 — Outstanding questions: decisions needed before or during build
- Section 10 — Glossary: definitions for all technical terms

> ⛔ **Claude Code — important.** `⚠ Open question` callouts are unresolved decisions. Do not make assumptions about them — surface them to the project owner before proceeding past the phase where they appear. `ℹ Resolved` callouts record decisions already settled empirically; treat them as fact and do not re-litigate them.

> ✅ **Claude Code — tip.** `✅` callouts are specific guidance for AI-assisted development — read them before starting the relevant task.

## 1. Vision and Purpose

### 1.1 The product

AntTorrent is a desktop BitTorrent client with three capabilities layered on top of familiar torrent functionality:
- Permanent archival (called a **"permanent copy"** in the interface since 2026-12-29, §6.0 D5; read "pin" throughout this document as "publish a permanent copy") — the ability to pin any completed download to the Autonomi decentralised storage network, where it will exist permanently, content-addressed, and retrievable by anyone with the address.
- Node-based earnings — the ability to run one or more Autonomi network nodes from within the same application, earning ANT tokens as rewards for contributing storage and bandwidth to the network.
- Decentralised discovery — every pin automatically writes a community index entry, a gossip announcement, and a fast-lookup beacon, so other users can discover and verify Autonomi availability without central infrastructure.

These features form a self-sustaining loop: users run nodes to earn ANT, use those earnings to pin files, and every pin enriches a shared discovery network that benefits the whole community.

> ℹ Note (v0.9): 'Permanent' throughout this document means designed to persist for the life of the Autonomi network under its pay-once storage model — an architectural property of the network, not a contractual guarantee AntTorrent can make. Keep that framing in user-facing and marketing copy before public release. (The §4.6 privacy notice already handles the irreversibility angle correctly.)

### 1.2 The target user

The target user is someone already comfortable with qBittorrent, uTorrent, or Transmission who has never heard of Autonomi. The application must feel immediately and completely familiar to them. The torrent workflow — adding a magnet, watching a download, seeding — must be identical to what they already know.

Autonomi features are additive and optional. A user can ignore the Autonomi column, never connect a wallet, never run a node, and still have a fully functional torrent client. The three new capability layers — permanent archival, node-based earnings, and community discovery — reveal themselves naturally as users become curious, in roughly that order.

### 1.3 The core user stories

1. I downloaded a file from BitTorrent. I want it to exist permanently even when all seeders disappear. I click 'Pin to Autonomi', confirm the cost, and it is preserved for the life of the network.
2. I want to earn some ANT tokens passively. I go to the Nodes tab, click 'Add node', and my machine starts contributing to the Autonomi network. My wallet balance grows over time.
3. After running nodes for a few weeks, I have enough ANT to pin a file without buying any tokens. The loop is complete.
4. I find a torrent with zero seeders. AntTorrent checks automatically — the beacon confirms something exists, then reads the per-infohash register and returns the Autonomi content address directly. I retrieve the file without seeders and without manual searching.
5. I share a torrent with a friend who uses AntTorrent. They open the magnet link, the app checks the beacon and register, finds the permanent copy, and they can download it from Autonomi even though I'm offline.

> ⛔ **Superseded in part (2026-12-29, §6.0 D4):** the automatic checks in stories 4 and 5. AntTorrent looks on Autonomi only when the user asks, and never for private torrents. A share link needs no lookup, because it carries the address.
>
> ℹ Note (v1.3): story 5 becomes fully deliverable in Phase 6.5 through a share link that carries the Autonomi address (§6.0 R6–R7), with no discovery layer. Story 4 stays PARTIAL as described below.
>
> ℹ Note (v1.2): the per-infohash EBR register these stories leaned on is dropped (§8.0). Story 4's "reads the per-infohash register" now reads "looks the infohash up in the cache of known publisher feeds"; resolution is beacon → known feeds → x0x gossip. The note below still holds: stories 4 and 5 are PARTIAL, and a publisher the user has never heard of cannot be found without gossip.
>
> ℹ Note (v0.9): POC scope: until Phase 9a (per-infohash EBR register) ships, third-party address resolution relies on x0x gossip (requires online peers) or full chain traversal (O(n) walk). The beacon gives a fast, reliable yes/no but never carries an address. The last two user stories above are therefore PARTIAL in the POC — set expectations accordingly in UI copy and testing.

## 2. Technical Architecture

### 2.1 One app, three engines, one communications layer

AntTorrent is a single native desktop application distributed as a standard installer (.exe / .dmg / .AppImage). The user installs one thing and sees one application. Internally it manages four background processes — three core engines on which the app depends, and one communications sidecar that enhances discovery but degrades gracefully if unavailable:

| Binary | Role | How managed | Required? |
|---|---|---|---|
| qBittorrent (bundled as `qbittorrent`) | BitTorrent client. Handles all P2P downloading, seeding, tracker communication. Run windowless via `General\StartMinimized=true`, not via a headless build — see the naming note below. | Tauri sidecar — auto-started on app launch, killed on quit | Core — app cannot function without it |
| ant (from ant-client) | Manages Autonomi network connectivity, node process lifecycle, exposes REST API on localhost for node ops. | Tauri sidecar — ~~auto-started on app launch, killed on quit~~ **superseded 2026-12-29 (§6.0 D3): started only on first use; stopped on exit only if this session started it and no nodes need it** | ~~Core — upload and nodes require it~~ Node management only; publishing uses ant-core in the app |
| antnode (from ant-node) | The actual P2P storage node binary. One or more instances run per user node. Managed by the ant daemon. | Child process of ant daemon — started/stopped via daemon REST API | Optional — only when user runs nodes |
| x0xd (from x0x) | Post-quantum gossip network daemon. Enables real-time discovery: publishing and receiving pin announcements. Falls back gracefully if unavailable. | Tauri sidecar — auto-started on app launch, killed on quit | Optional — discovery degrades to DHT fallback without it |

None of these binaries are ever visible to the user. They are implementation details. The user interacts only with the Vue frontend.

> ℹ Note: x0xd is a communications layer, not a core engine. If x0xd fails to start or is unavailable on a platform, AntTorrent must still function fully for torrenting, pinning, and node management. Discovery features degrade gracefully: the DHT BEP 44 tip fallback and manual chain traversal remain available. Never block the main app flow on x0xd availability.

### 2.2 The full stack

| Layer | Technology | Source |
|---|---|---|
| Desktop shell | Tauri 2 (Rust) | ant-ui — taken wholesale |
| Torrent UI & logic | VueTorrent (Vite + Vue 3 + TypeScript + **Vuetify 3** + Pinia) | VueTorrent — forked; this is the base repository |
| Autonomi file ops | ant-core Rust SDK (autonomi_ops.rs) | ant-ui — ported, extended |
| Publisher feed (mutable pointer) | ant-core native pointer API (`pointer_sign_create` / `pointer_sign_update` / `prepare_pointer_payment` / `pointer_put_paid` / `pointer_get`) in discovery_ops.rs | New — one pointer per publisher, heading their certificate chain (§8.0). Replaces the v1.1 EBR layer (`ebr_ops.rs`), which is no longer built |
| Autonomi discovery ops | ant-core chunk API + discovery_ops.rs | New — written from scratch |
| Node management ops | ant daemon REST API + node_ops.rs | ant-ui — ported, extended |
| Gossip / discovery comms | x0x REST + SSE API (x0x_ops.rs) | New — x0xd sidecar + thin Rust wrapper |
| Wallet connection | WalletConnect / AppKit (Reown) | ant-ui — taken wholesale |
| State management | Pinia stores | ant-ui patterns + VueTorrent patterns |
| Torrent sidecar | qBittorrent (bundled as `qbittorrent`) | qBittorrent project — binary only, via download script |
| Autonomi sidecar | ant binary | ant-client — binary only, via download script |
| Gossip sidecar | x0xd binary | x0x project — binary only, via download script |
| Node binary | antnode | ant-node — managed by ant daemon, not a direct Tauri sidecar |

### 2.3 Frontend communication — three local APIs

This is the most important architectural fact for Claude Code to hold in mind throughout the project. The app communicates with three distinct local APIs, each with a strictly defined role:

> ⛔ Claude Code — important: THREE local APIs — never cross the boundaries: (1) qBittorrent REST API at localhost:18080 (dynamic — always read the resolved port via `invoke('get_qbit_port')`) — ALL torrent data. Only accessed from qbittorrentApi.ts. Never call this from Rust. (2) Tauri invoke() bridge — ALL Autonomi operations (upload, nodes, discovery, wallet). Only accessed from autonomiService.ts / nodeService.ts / discoveryService.ts. Never call Tauri invoke for torrent data. (3) x0xd REST/SSE API at localhost:12700 — ALL gossip operations. Only called from the Rust backend (x0x_ops.rs), never directly from the Vue frontend. The Vue frontend subscribes to x0x events via the Tauri invoke bridge, which proxies the x0xd SSE stream.

The Vue layer never communicates with x0xd directly. All x0x interactions are proxied through Tauri invoke commands in x0x_ops.rs. This keeps the frontend's two-backend model clean: qBit REST for torrent data, Tauri invoke for everything Autonomi-related including discovery.

Pinia stores consume from one source only — a store should never mix data from different backends.

### 2.4 The sidecar pattern

Tauri's sidecar feature bundles external binaries inside the installer and manages them as child processes. AntTorrent uses this for three binaries:
- qbittorrent — the platform-specific torrent binary, bundled at src-tauri/binaries/qbittorrent-<target-triple>
- ant — the Autonomi daemon binary, bundled at src-tauri/binaries/ant-<target-triple> (identical to how ant-ui bundles it today)
- x0xd — the x0x gossip daemon binary, bundled at src-tauri/binaries/x0xd-<target-triple>

~~All three are started from lib.rs on app launch. qBittorrent and ant are killed on app quit; x0xd is also killed on quit.~~ **Superseded (2026-12-29, §6.0 D3):** qBittorrent is started from lib.rs on app launch and killed on quit, and so is x0xd if it is ever built (Phase 9c). The `ant` daemon is started only on first use, and stopped on exit only if this session started it and no nodes need it. qBittorrent requires a config file pre-written on first launch to accept its legal disclaimer before the process starts. x0xd creates its own data directory on first launch; lib.rs reads api.port and api-token from that directory to authenticate Rust-side requests.

> ℹ **Resolved (v1.1). The torrent sidecar is named `qbittorrent`, not `qbittorrent-nox`.** Earlier revisions called it `qbittorrent-nox` throughout. That name is wrong on two counts and has been removed from this document. (1) There is no upstream `qbittorrent-nox` build for Windows — the Windows release is the GUI build, `qbittorrent.exe`, made windowless by `General\StartMinimized=true` in the pre-written config (verified in Phase 2a by the absence of a `MainWindowTitle` on the running process). (2) The Tauri sidecar base name must be platform-neutral, because `externalBin` resolves `binaries/<name>-<target-triple>` from a single entry across all platforms. The bundled name is therefore `qbittorrent` on every platform, whatever the upstream release filename happens to be, and the download scripts rename to it. Where a genuinely headless build is used (Linux/macOS, once acquisition is resolved), it is still bundled as `qbittorrent`.

Build-order note (v0.9): x0xd remains an optional sidecar in the final architecture as described above, but it is bundled and wired in Phase 9b — not Phase 2. The POC ships with two sidecars (qbittorrent and ant); nothing in the POC depends on x0xd.

> ✅ Claude Code — tip: When implementing sidecar management in lib.rs, model the qBittorrent sidecar identically to how ant-ui manages the ant sidecar. For x0xd, follow the same pattern. ~~All three sidecars should be managed consistently: start on launch, kill on quit, log stderr, handle crash restart with backoff.~~ **Superseded for `ant` (2026-12-29, §6.0 D3):** start-on-launch and kill-on-quit apply to qBittorrent and x0xd, not to the `ant` daemon.

### 2.5 Wallet and payment architecture

The wallet uses the split payment flow from ant-ui, unchanged. Private keys never enter the application:
1. The Rust backend (autonomi_ops.rs) encrypts files and collects storage chunk quotes from the network.
2. The quote (a list of payment amounts and addresses) is passed to the Vue frontend.
3. The frontend sends this as an EVM transaction to the user's wallet via WalletConnect for signing.
4. The signed transaction is broadcast to Arbitrum One.
5. The Rust backend detects payment confirmation and finalises the upload.

Node reward payments work in the opposite direction: the antnode binary accepts a rewards-address parameter (the user's connected wallet address) and the Autonomi network pays rewards to that address automatically. No signing or interaction is required from the user after setup.

### 2.6 Data flow diagram

| Action | Frontend calls | Goes to | Returns |
|---|---|---|---|
| Get torrent list | qbittorrentApi.getTorrents() | localhost:18080/api/v2/torrents/info | Array of torrent objects with content_path |
| Pin file to Autonomi | invoke('upload_path', {path}) | autonomi_ops.rs / publish_ops.rs → ant-core SDK | Autonomi address string. Also writes beacon; in Phase 9b also stores the certificate, updates the publisher pointer and publishes to x0x (§8.0). |
| Get upload cost estimate | invoke('get_quote', {path}) | autonomi_ops.rs → ant-core SDK | Cost in ANT: content + beacon; from Phase 9b also the certificate chunk and one pointer state |
| Get Autonomi pin status | useAutonomiStore.getStatus(hash) | Pinia store (local state) | 'unpinned' \| 'uploading' \| 'pinned' |
| Start a node | invoke('start_node', {rewardsAddress}) | node_ops.rs → ant daemon REST API | Node ID + port |
| Get node status list | invoke('get_nodes') | node_ops.rs → ant daemon REST API | Array of node status objects |
| Stop a node | invoke('stop_node', {nodeId}) | node_ops.rs → ant daemon REST API | Success/error |
| Get wallet balance | WalletConnect composable | AppKit → Arbitrum One RPC | ETH + ANT balance |
| Check infohash beacon (fast) | invoke('check_beacon', {infohash}) | discovery_ops.rs → ant-core chunk lookup | 'not_pinned' \| 'available' — single chunk probe, returns fast |
| Update own publisher pointer | Called internally after the certificate stores | discovery_ops.rs → ant-core pointer API (external payer) | New pointer state targeting the new certificate. One paid state per publish (§8.0). |
| Read a publisher feed head (startup sync) | invoke('read_publisher', {pointer}) | discovery_ops.rs → ant-core `pointer_get` | Current head certificate address. One free GET per known publisher. |
| Publish pin to x0x gossip | invoke('publish_tip_gossip', {tip, infohash, name}) | x0x_ops.rs → x0xd REST API POST /publish | Success/error (non-blocking — failure does not affect pin) |
| Subscribe to x0x pin feed | invoke('subscribe_gossip') → Tauri event 'x0x-pin-event' | x0x_ops.rs → x0xd SSE /events → Tauri emit | Stream of PinAnnouncement events pushed to Vue layer |
| Traverse chain index | invoke('traverse_chain', {tip, limit}) | discovery_ops.rs → ant-core data_download × N | Vec<PinCertificate> |
| Get x0x network status | invoke('get_x0x_status') | x0x_ops.rs → x0xd GET /health | { running: bool, peer_count: u32 } — shown in Discover page status zone |

## 3. User Experience

### 3.1 Design principle

AntTorrent must pass the qBittorrent user test: open it, feel at home. Every torrent workflow behaves identically to vanilla qBittorrent. Autonomi features are additive and never interrupt or complicate the torrent experience.

### 3.2 Application layout

> ℹ **2026-12-29 (§6.0 D5, D6; plan section 5):** the transfers list defaults to a **compact table**: Name, Size, Progress with status, Down, Up, Time left, Seeds. There is no Autonomi column by default; a row with a permanent copy shows a status icon. The sidebar entry is "Permanent copies" and the detail tab "Permanent copy". The wallet button shows only when connected or on the Permanent copies page. Where the text below or §3.3 differs, it is superseded.

Standard four-zone torrent client layout:
- Toolbar — top. Standard torrent actions (Add, Magnet, Resume, Pause, Delete) on the left. Wallet status and node earnings indicator on the far right.
- Sidebar — left. Standard filter categories (Status, Categories, Tags, Trackers) plus a new 'Autonomi' section below them.
- Transfers list — centre. The main table. One new column: 'Autonomi'.
- Detail panels — bottom, shown when a torrent is selected. Standard tabs (General, Trackers, Peers, Content, Speed) plus a new 'Autonomi' tab for pinned torrents and torrents with confirmed beacon availability.
- Top-level navigation — tabs or icons for: Transfers (default), Nodes, Discover.
- Status bar — bottom. Standard stats plus a right-aligned note showing pinned file count.

### 3.3 Autonomi additions — complete list

> ⛔ **Superseded in part (2026-12-29):** the "Pin" and "Pinned" wording below becomes "Publish" and "permanent copy" (§6.0 D5). "Available on Autonomi" is never filled in by an automatic beacon check (§6.0 D4).

| Element | Location | Behaviour |
|---|---|---|
| Wallet connect button | Toolbar — far right | Shows 'Connect Wallet' when disconnected. On click: WalletConnect QR modal. When connected: shows abbreviated address + ANT balance. Persistent across sessions. |
| Node earnings indicator | Toolbar — adjacent to wallet button | Small teal indicator showing total ANT earned from nodes this session. Only visible when at least one node is running. |
| Autonomi status column | Transfers table — rightmost column header tinted teal | Blank while downloading. 'Pin to Autonomi' badge when complete and not locally pinned. 'Available on Autonomi' teal badge when beacon confirms a community pin exists (but user hasn't pinned locally). 'Pinning…' with spinner while uploading. Green 'Pinned' badge when done by this user. '—' for paused/error states. |
| Autonomi sidebar section | Left sidebar — below Categories | Three entries: 'Pinned' (count locally pinned), 'Available on Autonomi' (count with confirmed beacon but not locally pinned), 'Not pinned' (completed torrents with no beacon). Clicking any filters the transfers list. |
| Pin confirm dialog | Modal — triggered by 'Pin to Autonomi' badge click | Shows: torrent name, file/folder indicator, total size, file count (if folder), estimated ANT cost, 'Confirm' and 'Cancel' buttons. If wallet disconnected, shows wallet connect prompt instead. |
| Autonomi detail tab | Detail panel — new tab, visible for pinned torrents and beacon-available torrents | For pinned: shows Autonomi address with copy button and 'Permanent address' label. For beacon-available: shows 'Community pin exists — find address' with x0x query or chain search button. |
| Status bar note | Bottom status bar — right side | 'N file(s) permanently preserved on Autonomi' — updates live. |
| Nodes navigation | Top-level navigation | Opens the Node Management panel (see Section 7). |
| Discover navigation | Top-level navigation | Opens the Discover page — community pin feed, search, beacon check tool (see Section 8). |

### 3.4 Wallet connection flow

1. User clicks 'Connect Wallet' in the toolbar.
2. WalletConnect modal appears with QR code (AppKit component from ant-ui, ported unchanged).
3. User scans QR with MetaMask mobile (or any WalletConnect-compatible wallet).
4. Wallet approves the connection. The toolbar shows the abbreviated address and ANT balance.
5. The connected wallet address is automatically used as the rewards address for any nodes the user starts. No manual copy-paste required.
6. Connection persists across app restarts. Balance refreshes on a timer.

### 3.5 Pin to Autonomi flow (full detail)

> ℹ **v1.3:** steps 4–7 change shape in Phase 6.5 (§6.0 R2–R4): an instant estimate needs no wallet, preparing runs in the background with progress on the row badge, and the wallet is asked for only at payment. The safety wall in the resolved block below is unchanged.

> ℹ **2026-12-29:** the action is **"Publish a permanent copy"** (§6.0 D5). It is reached from the detail tab and the row menu, not from a badge repeated on every completed row (plan section 5).

1. Torrent reaches 100% download completion.
2. The Autonomi column badge changes from blank to 'Pin to Autonomi'.
3. User clicks the badge.
4. If wallet not connected: wallet connect modal appears first. After connection, pin flow resumes automatically.
5. If wallet connected: app calls get_quote via Tauri invoke to estimate cost. Brief 'Estimating cost…' spinner shown.
6. Pin confirm dialog appears with name, size, file count (if multi-file), estimated cost. Cost includes all artifacts: content, pin certificate, and beacon blob.
7. User clicks Confirm. Badge changes to 'Pinning…' with a progress spinner.
8. Rust backend (autonomi_ops.rs): uploads the torrent content directory via dir_upload_public and appends the beacon blob to the same upload batch. WalletConnect prompts user to approve EVM payment on phone. Note: the pin certificate is NOT part of this upload — it is a separate chunk uploaded after content_address is known.
9. User approves payment. Content upload and beacon blob complete in one transaction. After completion, ant-core returns content_address. Rust backend then builds the complete signed pin certificate (all fields now known including autonomi_address = content_address) and uploads it as a separate standalone chunk_put call. This is a tiny post-upload step, settling as a small second payment — see §4.4. (v1.2: no `personal_sign` — dropped, §4.2.) (v0.9: certificate construction and signing are implemented in Phase 9b; in the POC the pin flow ends at storing content_address.)
10. Badge changes to green 'Pinned'. Autonomi address stored in useAutonomiStore. Detail tab becomes visible.
11. (Phase 9b) Rust backend stores the certificate, updates the user's publisher pointer to it (§8.0), records the new head in useAutonomiStore and calls publish_tip_gossip — POSTs to x0xd to announce the new pin on the 'anttorrent.pins' gossip topic. This is non-blocking; gossip failure does not affect pin success.
12. Torrent now appears in 'Pinned' sidebar filter.

> ℹ **Resolved (2026-09-27, owner decision) — AntTorrent only publishes. There is no private upload.** The point of storing a torrent on Autonomi is that *other people* can fetch it when no one is seeding. A private upload keeps its data map local, so it serves nobody else until that data map is published — at which point it is a public upload anyway. A private "personal backup" would be a different product; it is out of scope and can be added later as a clearly separate feature if ever wanted. (Note also that self-encryption is deterministic, so for torrent content — which the whole swarm holds — a "private" upload would not even hide *that* the content is stored; anyone with the files can compute the chunk addresses. Inferred, not tested.)
>
> The action is therefore always **Publish**, public, via `dir_upload_public` / public `file_upload` (steps 8–11 as written). The safety wall in CLAUDE.md still governs it: the word is always "Publish" (never "Upload" or a vaguer "Pin" in UI copy); a **per-item rights attestation** every time; a **typed confirmation** on the user's first publish; **never a bulk action**; and a plain statement that Autonomi has no takedown. The row badge opens the full Publish dialog — with a single door there is no toggle to guard against. Internally the store keeps the spec's `pinned` status names.
>
> This also settles the beacon: every stored torrent is public, so every publish writes the beacon (and, in Phase 9b, the certificate and gossip).

> ⚠ Open question: Confirm that ant-core download by content address returns files in the same directory structure as the original torrent. If the structure differs, the verification step and the presentation in qBittorrent transfers list may need adjustment.

### 3.6 Retrieve from Autonomi flow (POC — manual trigger)

> ⛔ **Revised (v1.3) — read §6.0 R6–R8 first.** Retrieval moves to Phase 6.5 and no longer waits for discovery: the address comes from a share link, and later from a known feed. Steps 5–7 below are replaced by R7 (files go into the torrent's save path and qBittorrent's recheck verifies them, after which the torrent seeds). The "Available on Autonomi" badge and the beacon schedule are replaced by R8. Steps 2–4 describe address lookup and apply from Phase 9b, with gossip only from Phase 9c.

When a completed torrent in the transfers list has beacon status 'available', the Autonomi column shows a 'Retrieve from Autonomi' button. This flow defines what happens when the user clicks it.
1. A completed torrent shows 'Available on Autonomi' in the Autonomi column (beacon check confirmed). User clicks the 'Retrieve from Autonomi' button.
2. App queries x0x gossip peers for the certificate_address associated with this infohash. Brief 'Searching…' spinner shown.
3. If found via gossip: fetch the certificate from Autonomi, extract the autonomi_address field (the pinned content address).
4. If not found via gossip: traverse the chain from the locally cached tip, walking backwards until the infohash is found. Show 'Searching permanent index…' progress indicator. If no tip is cached, show 'No community pins found for this torrent' and stop.
5. Call ant-core download with the resolved autonomi_address. Save content to the qBittorrent default download directory. Show a download progress indicator.
6. Verify downloaded content against the torrent infohash (mandatory — see Section 4.3). If verification fails: show error 'Retrieved content does not match the expected torrent. This may indicate a malicious pin. Content has been discarded.' Log the certificate_address as suspect in useDiscoveryStore.signerReputation.
7. If verification passes: show the torrent in the transfers list with a teal 'Retrieved from Autonomi' badge. The file is saved to the download directory. The transfer is treated as complete — no qBit seeder involvement.

> ⛔ **Superseded (2026-12-29, §6.0 D4): there is no background beacon checking.** Beacons are checked only when the user asks, and never for private torrents. The paragraph below is history.

~~Background beacon checking schedule: beacons are checked automatically (1) when a torrent completes downloading, and (2) on app startup for all completed torrents not already pinned or retrieved, rate-limited to 1 check per second. Results are cached in useDiscoveryStore.beaconCache — a beacon confirmed as 'available' is never rechecked (monotonic).~~

### 3.7 Interrupted upload handling

If the app is closed mid-upload, the in-progress state is preserved in the Pinia store. On next launch, the upload status shows as 'Interrupted' with a 'Resume' option. Because ant-core uses content-addressed chunks, chunks already uploaded to the network do not need re-uploading — only remaining chunks are processed.

> ⚠ Open question: Confirm with ant-core documentation that partial upload resumption is supported in the current SDK version. If not, the interrupted state should show 'Upload failed — click to retry from scratch' instead.

## 4. File, Folder, and Metadata Handling

### 4.1 Determining what to upload

The qBittorrent API returns a content_path field for each torrent — the local filesystem path to the downloaded content. This path points to either a file or a folder. The upload strategy is determined automatically:

| content_path type | ant-core call | Result |
|---|---|---|
| Points to a file | client.file_upload(path, PublicAccess) | Single Autonomi content address for the file |
| Points to a folder | client.dir_upload_public(path) | Single Autonomi content address for the entire directory tree, preserving all names and structure |

> ℹ **Corrected (2026-09-27).** `dir_upload_public` and `file_upload(path, PublicAccess)` are Autonomi 1.0 APIs; ant-core 0.10 uploads **single files only**. AntTorrent publishes a folder by packing it into a **deterministic, uncompressed tar** (sorted entries, fixed mode/mtime/uid/gid, rooted at the folder's own name) and publishing that file with `Visibility::Public` — owner decision. The same folder always yields the same bytes and therefore the same address. Retrieval gives back the tar, which extracts to the original structure; §4.3 verification runs on the extracted files. Implemented in `src-tauri/src/publish_ops.rs`.

> ⛔ **Resolved (2026-11-01, owner decision) — every publish is a hybrid manifest. This supersedes the tar-only block above, except that the deterministic tar survives as the small-file bundle.** It uses ADR-0006's `.ant` manifest format (ant-client 0.3.11+, `ant_core::data::manifest`).
>
> ℹ **Superseded in part (2026-12-12, §6.0 R0):** the manifest is stored as a **public file**, not a raw chunk; its address is still the torrent's published address. Read "manifest chunk" below as "manifest file", and point 1's 1-chunk cost as about 4 chunks.
>
> ⛔ **Superseded in part (2026-12-29, §6.0 D1, D2, D10):** the manifest also carries the torrent's metadata and explicit `format` and `paths` versions. A single small file is stored standalone, with no bundle (point 3). Entry paths come from the verified metadata, not qBittorrent's file names (point 4 and its "As built" note), and files are found on disk by the padding-aware index.
>
> 1. **One manifest per torrent.** Its `torrent` field carries the v1 and/or v2 infohash. It is stored as **one raw chunk** via `chunk_put` (1 chunk; a manifest over ~4 MiB, i.e. tens of thousands of entries, falls back to a public file). **The manifest chunk's address is the torrent's published address**: it is what useAutonomiStore records and what the certificate's `autonomi_address` names.
> 2. **Large files stand alone.** Every file of at least `SPLIT_THRESHOLD` = **128 MiB** is published as its own public file, with a `Public { address }` entry plus `path`, `size` and `sha256`.
> 3. **Small files are bundled.** Every smaller file goes into **one** deterministic tar (the existing packer in `publish_ops.rs`), published as one public file under the reserved entry path `.anttorrent-bundle.tar`. A torrent with no small files has no bundle; one with no large files has a single-entry manifest.
> 4. **Paths are derived, not stored.** Entry paths (and the paths inside the bundle) come from the torrent's own file list, passed through a deterministic sanitiser, `anttorrent-paths-v1`, that always satisfies ADR-0006's portable path rules — which otherwise reject the whole manifest. The sanitiser replaces forbidden characters with `_`, strips trailing spaces and dots, prefixes Windows reserved names with `_`, shortens over-long components (keeping the extension plus a short hash), and resolves case-fold collisions with `~<n>` in torrent file order. A retriever applies the same function to the same torrent file list to map entries back to torrent files, so no rename table is stored. Bytes are read from wherever qBittorrent reports each file index on disk. Changing the sanitiser is a new version.
>    > ℹ **As built (2026-11-01, `src-tauri/src/publish_layout.rs`).**
>    > - **The file list** is qBittorrent's `/api/v2/torrents/files` `name`. qBittorrent's 5.2.2 source shows that is the torrent's metadata path, unless the user renamed the file in qBittorrent; it is not rewritten per OS.
>    > - **The torrent's root folder is stripped** when every path shares a first component equal to the torrent name (or the name minus its extension). So qBittorrent's "Original", "Create subfolder" and "Don't create subfolder" layouts give the same entry paths. The manifest's `name` is the sanitised torrent name for a multi-file torrent, none for a single file.
>    > - **Directories and files share one namespace**, so a file never collides with a directory of the same folded name.
>    > - **Paths over 1024 bytes** go under `_long-paths/<hash>.<ext>`.
>    > - **The sanitiser is our own code**, not ant-core's `portable_component` or `fold`, so an upstream change cannot move published addresses. ant-core's `validate_path` / `check_collisions` are a hard check on its output.
>    > - **Residual:** a publisher who renamed files in qBittorrent, or a torrent whose name was changed, produces a different manifest (and bundle) address for the same content. Stand-alone files still deduplicate, since their addresses depend only on their bytes.
> 5. **Pay the cheaper mode, within a memory budget.** ant-core's `Auto` can pick a Merkle tree that rounds up to the next power of two (80 chunks: 1.51 vs 0.95 test ANT), and splitting files multiplies that rounding, so this rule is required for the cost claim below. It also settles Phase 6's open payment-mode question. All wave-batch quotes in one publish (files + bundle + manifest chunk + beacon) go into a single `payForQuotes`; each Merkle upload needs its own transaction(s).
>    > ℹ **Refined while building (2026-11-01, owner-approved).** Forcing wave-batch makes ant-core hold every chunk of that upload **in memory** from prepare until it is stored, including while the dialog waits for the wallet; Merkle spills to disk. So "cheaper" is decided within a budget:
>    > - **The budget is per publish, not per file**, sized once at prepare: 25% of the machine's available memory, clamped to **64–512 chunks** (256 MiB–2 GiB). Constants `WAVE_BUDGET_*` in `publish_layout.rs`; adjust if they cause trouble.
>    > - **Parts take budget in manifest order.** One that does not fit pays Merkle, even below ant-core's 64-chunk threshold.
>    > - **One that fits** pays wave-batch whenever Merkle would bill more than 10% extra, otherwise Merkle.
>    > - **No second prepare.** Costs are compared from the chunk count with ant-core's own `merkle_billable_leaves` (a Merkle leaf and a wave chunk are priced alike), so nothing is encrypted twice.
>    > - **Addresses never depend on it.** The mode changes only cost, never what is stored, so a machine-dependent choice is safe.
>    > - **One escape.** On a network with fewer than 16 peers ant-core silently pays Merkle uploads as wave-batch — only on tiny devnets.
> 6. **Store order extends the beacon rule:** every entry stores first, then the manifest chunk, then the beacon (then, from Phase 9b, the certificate and the pointer). A publish that fails part-way leaves its paid entries stored; a retry re-prepares and pays only for what is missing (re-preparing stored content quotes zero, as observed for the beacon on 2026-09-27).
>
> **Cost against tar-only.** The chunk model was checked against the 2026-09-27 devnet runs: a file is `max(3, ⌈size / 4,190,208⌉)` data chunks + 1 DataMap chunk + 3 wrapper chunks once it has more than 3 data chunks. On that model the hybrid costs **+1 chunk** for the manifest, plus **≤ 5 chunks per stand-alone file**.
> - Worst case: about +16% on a file just over the threshold.
> - A 10 × 1.5 GB season: about +1%.
> - A torrent with no file ≥ 128 MiB: just the +1 manifest chunk.
>
> **What it buys.** A large file published once has one address, so the same file in another torrent or a cross-seed re-publishes at zero cost. A user can download one large file without the rest. Every file carries a SHA-256. Plain `ant` CLI users can read a publish (`ant chunk get <address>` → `.ant` → `ant manifest download`).
>
> **Caveats.**
> - ADR-0006 is *Proposed*, and upstream explicitly defers storing manifests on the network. We store ours ourselves; their concern (that an address does not say whether it is a manifest) does not bite us, because our store and certificate say so. Track upstream if it defines a published form.
> - A selective download can verify only the v1 pieces that lie wholly inside the chosen files; v2 per-file roots verify exactly (§4.3).
> - `SPLIT_THRESHOLD` is a tunable constant, but it changes the addresses of new publishes. Settle it before the first mainnet publish.
> - **The bundle holds what cannot stand alone:** files under 3 bytes (self-encryption's minimum) and empty files are only publishable inside it.
>
> **Implemented 2026-11-01:**
> - **`publish_layout.rs`** (new) and **`publish_ops.rs`** (rewritten); the frontend passes qBittorrent's file list from `PinDetails.ts`.
> - **Publish refuses** files deselected in qBittorrent (a torrent can read 100% without them), symlinks, files whose size on disk differs from the torrent, and paths resolving outside the save folder.
> - **`retrieve_publish`** fetches a publish by its manifest address and lays out the files (ant-core's `extract_manifest`, SHA-256 checked, then the bundle unpacked). It is the start of §3.6's retrieval; not yet in the UI, and not yet verified against piece hashes (§4.3).
> - **`wallet_publish` is removed:** unused, and it published the old tar-only format.

> ⛔ **v1.3 (§6.0 R1, confirmed by the owner 2026-11-10) — the publish also carries the torrent's metadata**, as a tracker-less `.torrent` ~~inside the bundle~~ (superseded 2026-12-29: **inside the manifest**, §6.0 D1). Without it a magnet with no peers cannot be retrieved: the path sanitiser in point 4 and the verification in §4.3 both need the torrent's file list and piece hashes, which only peers can supply. It changes the manifest's address, so it must land before the first mainnet publish.

In both cases, exactly one Autonomi address is stored per torrent. The user always sees one address, regardless of whether it represents a file or a thousand files. (v1.2: that address is the manifest chunk's.)

### 4.2 The pin certificate

Every pin produces a small JSON metadata file called a pin certificate. It is uploaded as a separate standalone chunk AFTER the main content upload completes (see Certificate placement below) — never bundled into the content directory.

| Field | Type | Description |
|---|---|---|
| schema | string | Always 'anttorrent-pin-v1'. Used to version the format. |
| infohash | string | The BitTorrent v1 infohash (hex, 40 chars) or v2 content hash (hex, 64 chars) of the torrent. |
| infohash_version | number | 1 or 2 — indicates which hash format is used. |
| name | string | Human-readable torrent name from the qBit API. |
| size_bytes | number | Total size of the pinned content in bytes. |
| file_count | number | Number of files in the pinned content (1 for single-file torrents). |
| autonomi_address | string | (v1.2: the address of the publish's manifest chunk, §4.1.) The Autonomi content address of the pinned content. Always populated — the certificate is constructed only after upload, when the content address is known. Also stored in the Pinia store. |
| prev | string | Autonomi address of **this publisher's** previous pin certificate (v1.2 — there is no community chain, see §8.0). Empty string on the publisher's first pin. |
| publisher | string | (v1.2) Address of the publisher pointer that heads this certificate's feed (§8.0). Lets a reader who meets the certificate out of context go to the feed and confirm it is reachable from the head. |
| pinned_at | string | ISO 8601 UTC timestamp of when the pin was initiated. |
| client_version | string | AntTorrent version string, e.g. '1.0.0'. |

#### Certificate placement

The pin certificate is NOT embedded in the content directory. It is uploaded as a separate standalone chunk AFTER the main content upload completes. This eliminates the circular dependency (where an embedded certificate cannot contain its own address) and means the certificate is always complete and correct from the moment of creation.

> ✅ Claude Code — tip: Because the certificate is created only AFTER the content upload returns content_address, every field — including autonomi_address and signature — is known at certificate-construction time. There is no empty-string placeholder stage and no circular dependency. The returned content address and the certificate address are both stored in useAutonomiStore — these are the canonical references the rest of the system uses.

#### The prev pointer and the chain

> ⛔ **Superseded in part (v1.2, 2026-11-01) — read §8.0 first.** `prev` now links a publisher's *own* certificates, and the head of each publisher's chain is held by their publisher pointer. Steps 1 and 5 below are replaced: there is no poll for community tips and no merge certificate; `prev` is simply the target of the publisher's own pointer (empty on their first pin), and after the certificate stores the publisher pointer is updated to it, then the pin is gossiped. Steps 2–4 stand. "The community discovery index" in the closing sentence becomes "the union of every known publisher feed".

The prev field links each certificate to the previous one, forming a permanent append-only chain on Autonomi. To write a certificate:
1. Collect current chain tip(s) from x0x gossip — poll briefly (2-3 seconds) to gather all known tips from peers. If multiple tips are found, proceed to write a merge certificate first (see Chain healing below). If one tip, use it as prev. If no tips, this is the genesis pin — prev = empty string.
2. Write the certificate JSON with prev set to that tip address.
3. Proceed with the content + beacon upload. The certificate is NOT part of this upload — it is constructed and uploaded only after content_address is known.
4. After content upload succeeds, ant-core returns content_address. Build the complete signed certificate JSON (all fields now known including autonomi_address = content_address). Upload the certificate as a standalone chunk via chunk_put. ant-core returns certificate_address. Update useAutonomiStore.chainTip to certificate_address.
5. Gossip the new tip via x0x (see Section 8).

This chain is the community discovery index. Any AntTorrent client can traverse it from the tip backwards to find all pins ever made by any user.

#### Certificate signing flow

> ⛔ **Resolved (2026-11-01, owner decision) — certificates carry no wallet signature. The per-pin `personal_sign` is dropped.** The publisher pointer authenticates the whole feed (§8.0): its signed head covers every certificate behind it through content-addressed `prev` links, so a per-certificate EIP-191 signature adds nothing to integrity. **The certificate fields `signer_address` and `signature` are removed** (the table above is superseded on those two rows), and `publisher` takes over attribution. The original signing flow (now in the archive) is **void**: after the content stores, build the certificate, `chunk_put` it, then update the publisher pointer to it. A publish therefore asks the wallet only to *pay*, never to sign a certificate; the one wallet signature left in the system is the one-time publisher-key derivation in §8.0. What is given up: a lone certificate can no longer be attributed to a wallet without going through its feed — accepted, as readers must enter through the feed anyway (§8.0 point 2). This overrides the "do not deviate" certificate rule's signing step in CLAUDE.md; the rest of that rule stands — one standalone certificate chunk per pin, uploaded only after the content.
>
> ℹ **2026-12-12 (§6.0 R0):** the certificate is stored as a standalone **public file**, not with `chunk_put`. Still one per pin, still only after the content.

### 4.3 The infohash beacon blob

> ⛔ **Superseded (2026-12-12, §6.0 R0): the beacon is a public file, not a raw chunk.** Its contents are unchanged. Its address is computed locally by self-encrypting those bytes, without uploading; `chunk_put` and `autonomi_chunk_address` below no longer apply. About 4 chunks per beacon instead of 1.

Alongside the main upload, AntTorrent writes a second tiny artifact: the infohash beacon. This is a raw chunk — not a self-encrypted file — containing exactly the torrent's infohash bytes concatenated with a fixed ASCII marker string.

| Property | Value |
|---|---|
| Content | infohash_bytes (20 bytes for v1 / 32 bytes for v2) + UTF-8 bytes of 'ANTTORRENT_PIN_v1' |
| Total size | 37 bytes (v1 infohash) or 49 bytes (v2 infohash) |
| Upload method | client.chunk_put(beacon_bytes) — a raw single-chunk PUT, not self-encrypted |
| Payment | **Corrected 2026-09-27 — see the resolved block in §4.4.** Quoted separately; shares the content's `payForQuotes` transaction for wave-batch publishes, needs one extra transaction for Merkle publishes. |
| Address derivation | Deterministic: address = autonomi_chunk_address(infohash_bytes + marker_bytes). Any client can compute this locally without uploading anything. |

> ⛔ **Resolved (2026-11-07, decided under the owner's delegation): a hybrid (v1 + v2) torrent gets BOTH beacons** — one on its 20-byte v1 infohash, one on its 32-byte v2 infohash, each stored only after the content and manifest. A pure v1 or pure v2 torrent gets its one beacon. Reason: a downloader with no seeds has only the hash in its magnet or index entry — usually the v1 `btih` today, increasingly v2 — and must find the beacon from either on its own. Cost: one extra raw chunk per hybrid publish. A lookup checks every hash the client has. **This requires qBittorrent's libtorrent 2.0 build**: the libtorrent 1.2 build loads hybrids as v1 only and reports no v2 hash, so the sidecar pin is the `_lt20_` installer (see `scripts/download-sidecar-qbittorrent.ps1`). Built in `publish_ops.rs` (`beacon_bytes`).

The beacon's purpose is fast existence checking. Given any .torrent file or magnet link, any AntTorrent client can:
1. Extract the infohash (v1 SHA-1 or v2 content hash).
2. Compute beacon_address = autonomi_chunk_address(infohash + 'ANTTORRENT_PIN_v1').
3. Call client.chunk_exists(beacon_address) — a DHT lookup, no download required.
4. If the chunk exists: this torrent has been pinned to Autonomi. Trigger a deeper lookup (x0x gossip query or chain traversal) to find the actual content address.
5. If not: the torrent is almost certainly not pinned.

> ⛔ Claude Code — important: The beacon uses the infohash as its anchor — NOT the .torrent file bytes. A .torrent file is not canonical: two .torrent files pointing to the same content may differ in tracker lists, creation date, piece size, and other metadata, producing different file hashes. The infohash IS canonical for a given piece structure. All beacon computation must extract the infohash from the torrent metadata before constructing the beacon.

#### Content verification — mandatory security requirement

A beacon confirming existence does not guarantee the content at the associated Autonomi address is genuine. A malicious actor could write a beacon for a popular torrent pointing to a wrong or malicious Autonomi address. Content verification against the infohash is the primary defence against this attack.

> ⛔ Claude Code — important: AntTorrent MUST verify content retrieved from Autonomi against the known infohash before presenting it to the user. This is a non-negotiable security requirement. Never mark a retrieve-from-Autonomi operation as successful until verification passes. A failed verification must show an error: 'Content retrieved from Autonomi does not match the expected torrent — this may indicate a malicious pin. The retrieved content has been discarded.'

> ⛔ **How it is verified (v1.3, §6.0 R7, confirmed by the owner 2026-11-10).** Retrieved files are written into the torrent's save path and **qBittorrent's own recheck** verifies every piece, for v1, v2 and hybrid alike. There is no custom verifier, no sampling and no "partially verified" state. The earlier per-type approach is in the archive.

#### Caveat: v1 infohash and piece size

BitTorrent v1 infohashes are derived from the torrent's info dictionary, which includes piece size. Two .torrent files for the same underlying files but with different piece sizes have different v1 infohashes and will therefore produce different beacons. In practice, popular content has one dominant piece structure that circulates widely; the beacon approach serves the common case well. For v2/hybrid torrents, the content hash is derived from file data directly and is unaffected by piece size — beacons are fully canonical for v2.

### 4.4 Payment consolidation

> ℹ **2026-12-12 (§6.0 R0):** the beacon and certificate are public files, not raw chunks, so they are quoted and paid like any small public file rather than through `prepare_chunk_payment`. The rule below stands: the wallet "may ask you to confirm more than once".

> ℹ **v1.2:** the certificate needs no `personal_sign` any more (§4.2), so the "sign certificate" confirmation below is gone. From Phase 9b a publish pays for content, beacon, certificate chunk and one pointer state; whether the last two can share the content's wave-batch transaction is unverified (§8.0 point 4). The "may ask you to confirm more than once" copy stays correct either way.

The main content and beacon blob are covered by a single EVM payment interaction (one WalletConnect approval). The pin certificate cannot join that batch: its address depends on content_address, so it necessarily settles as a second, very small transaction — and its signature requires a personal_sign approval. The user therefore sees up to three phone confirmations per pin (pay upload → sign certificate → pay certificate chunk). UX copy must NOT promise a single approval; present it as one 'Confirm pin' action that may ask the wallet to confirm more than once:
- The pin certificate is uploaded as a separate chunk_put call AFTER dir_upload_public completes. It is a tiny post-upload step (milliseconds). Payment for the certificate chunk is a separate small transaction from the main Merkle batch. At certificate size (~500 bytes) this cost is negligible.
- The beacon blob is a single raw chunk appended to the same upload batch. At 37–49 bytes it produces exactly one chunk, added to the Merkle tree at negligible cost.
- The user sees one cost estimate covering all artifacts. The beacon is an invisible implementation detail; the certificate entails the additional wallet confirmations described above.

> ℹ **Resolved (2026-09-27, from the ant-core 0.10 API).** ant-core has **no public way to add an arbitrary chunk to a file's payment batch** — the public DataMap is bundled internally (`spill.push`), but nothing else can be. The beacon is therefore quoted on its own with `Client::prepare_chunk_payment` and paid through the external signer like any wave-batch quote. In practice: for a **wave-batch** publish (fewer than 64 chunks, ≲16 MB) the beacon's quotes are paid in the **same** `payForQuotes` call as the content — one approval; for a **Merkle** publish the content needs one `payForMerkleTree` per ~1 GiB batch plus one `payForQuotes` for the beacon. A token-allowance approval may precede either. The confirm dialog therefore says the wallet "may ask you to confirm more than once" and never promises a number. The beacon is stored only after the content finalises. Verified 2026-09-27: a mainnet prepare of a folder whose beacon already existed returned zero beacon payments (`prepare_chunk_payment` → `None`).

### 4.5 Payment mode selection

ant-core selects payment mode automatically based on total chunk count across the upload batch:
- Auto mode (default): Merkle batch payment for 64+ chunks (roughly 16MB+); single payment per chunk below that threshold.
- The beacon and certificate add at most 2–3 chunks total. For large uploads already using Merkle mode, this is absorbed. For small uploads, the extra chunks are handled by the same single-payment flow with no mode change.

> ℹ **Corrected (2026-09-27, measured on a local devnet with ant-core 0.10).** The threshold is still 64 chunks, but chunks are ~2–4 MB, so Merkle starts around **150–250 MB**, not 16 MB (a 300 MB file is 80 chunks). Merkle also needs **16 peers** for a candidate pool and silently falls back to wave-batch below that. The contract charges a Merkle batch `median16(candidate prices) × 2^depth`, so a batch that rounds up to the next power of two can cost *more* than wave-batch for the same content (80 chunks: 1.5 vs 0.94 test ANT). The beacon is never absorbed into a Merkle batch — see §4.4.

### 4.6 Cost estimation

Before any upload, the Rust backend estimates total cost via the **ant-core SDK**, in `autonomi_ops.rs`. ant-ui already implements this as the `estimate_file_cost` Tauri command; extend that rather than adding a new path. This estimate includes all chunks — main content, certificate, and beacon — and is displayed in the pin confirm dialog.

> ℹ **Corrected (v1.1).** Earlier revisions said cost estimation calls "ant-core's `/v1/files/cost` (or `/v1/data/cost`) endpoint". That conflated two different surfaces: `/v1/...` paths belong to the **ant daemon REST API** (used for node management, §7), whereas file and cost operations go through the **ant-core SDK linked into `autonomi_ops.rs`** — which is what §2.2 and §5.1 specify and what is actually built. Do not introduce a daemon REST call for cost estimation.

The confirm dialog shows cost in ANT to two decimal places. If the estimated cost exceeds the wallet's ANT balance, the confirm button is disabled and a message is shown: 'Insufficient ANT balance. Running nodes earns ANT automatically.' Below the cost estimate, always show a non-dismissible privacy notice in muted text: 'Pinning creates a permanent public record on Autonomi linking your wallet address to this content. This cannot be undone.'

### 4.7 Large file considerations

> ⚠ Open question: Determine the practical upper bound on single-operation uploads in ant-core. For very large torrents (50GB+) — is there a chunk count ceiling for Merkle payment? What is expected upload duration on a typical home connection? Define whether AntTorrent should warn users about upload time estimates above a configurable size threshold.

## 5. Repository Map

This section defines precisely what code comes from where. Claude Code should treat this as the authoritative source-of-truth for 'what exists vs what must be built'.

> ⛔ Claude Code — important: Do not rewrite or restructure code taken from source repositories. Take it as-is, then make targeted additions. The exception is VueTorrent's frontend structure, which is adapted into the Tauri app shell — but its component, store, and service patterns should be followed exactly.

### 5.0 Canonical repository URLs

Use exactly these repositories. Do not substitute forks or mirrors without explicit instruction.

> ⛔ Claude Code — important (v0.9): Documentation epoch — Autonomi 2.0 is canonical. The source of truth is the WithAutonomi GitHub organisation and docs.autonomi.com ONLY. Development moved from maidsafe to WithAutonomi; ignore github.com/maidsafe/autonomi, Safe Network-era material, and all pre-2.0 documentation (antctl OS-service management, sn_* crates, CRDT registers) even when prior knowledge or search results suggest them — the 2.0 APIs and architecture differ. Note also that current docs refer to the local daemon as 'antd' (REST + gRPC) while this document calls the binary 'ant'; confirm the actual binary name from ant-ui's sidecar scripts before Phase 2.
>
> **(v1.0)** Apply a date heuristic to everything else in the ecosystem: any Autonomi artifact — app, tool release, forum post, tutorial — dated before roughly April 2026 is 1.0-era by default and must be re-validated before use. This applies to releases of otherwise-current tools: check what a release links against, not merely whether the repository is alive.

| Project | Repository URL | What AntTorrent takes from it |
|---|---|---|
| ant-ui | https://github.com/WithAutonomi/ant-ui | Tauri shell, autonomi_ops.rs, WalletConnect integration, Pinia store patterns, sidecar download scripts. Primary source for Rust backend structure. (v0.9: its src-tauri/ and wallet/payment utilities are ported INTO the VueTorrent fork; ant-ui is no longer itself forked, and its Nuxt frontend is not used.) |
| ant-client | https://github.com/WithAutonomi/ant-client | Released binaries only: the 'ant' daemon binary bundled as a Tauri sidecar. Binary releases at github.com/WithAutonomi/ant-client/releases. Do not copy source code from this repo. |
| VueTorrent | https://github.com/VueTorrent/VueTorrent | Entire Vue 3 / TypeScript / Vite frontend — the torrent client UI. Fork this repo as the starting point for the ENTIRE project: VueTorrent's Vite toolchain is the spine, and ant-ui's src-tauri is ported onto it (see Phase 2). VueTorrent is a plain Vite SPA — it is NOT a Nuxt application (ant-ui is the Nuxt one). |
| x0x | https://github.com/saorsa-labs/x0x | Released binaries only: the 'x0xd' daemon binary bundled as a Tauri sidecar. Binary releases at github.com/saorsa-labs/x0x/releases. Licence: MIT / Apache-2.0. Do not copy source code from this repo. |
| qBittorrent | https://github.com/qbittorrent/qBittorrent | Released binary only, bundled as a Tauri sidecar under the name `qbittorrent` (see §2.4). Binary releases at github.com/qbittorrent/qBittorrent/releases — **pin to a specific version, never `latest`** (see Phase 2). Do not copy source code from this repo. |
| Autonomi docs | https://docs.autonomi.com/developers | API reference for ant-core SDK calls (data_put_public, file_upload, dir_upload_public, chunk_put, chunk_exists). Consult when implementing autonomi_ops.rs and discovery_ops.rs. |
| x0x API reference | https://github.com/saorsa-labs/x0x/blob/main/README.md | REST and SSE API surface for x0xd: /publish, /subscribe, /events, /health, /presence/online. Consult when implementing x0x_ops.rs. |

> ℹ Note: Binary naming convention for Tauri sidecars: Tauri expects platform-triple suffixes on sidecar binaries — e.g. 'ant-x86_64-unknown-linux-gnu', 'x0xd-aarch64-apple-darwin', 'qbittorrent-x86_64-pc-windows-msvc.exe'. The download scripts (Section 5.3) must rename binaries from release filenames to this convention before placing them in src-tauri/binaries/. The base name is fixed per sidecar and identical across platforms — see the naming note in §2.4.

### 5.0a Repository re-parenting — DONE (August 2026)

> ℹ **Complete.** The base repository is VueTorrent v2.9.0 with ant-ui's `src-tauri/` on top, re-parented in place. The procedure, the nine identity-asserting step-7 criteria and the evidence that all nine passed are in `docs/archive/SPECIFICATION-archive.md`. Three rules from it still bind:
> - **Assert identity, never reachability.** "Something answered on this port" and "that PID is alive" say nothing about whose process it is. Any future sidecar check must prove the process is ours.
> - **Sidecar startup lives in Rust's `setup()` hook**, symmetric with the `RunEvent::Exit` shutdown. (Superseded for the `ant` daemon on 2026-12-29, here and in the archive's §5.0a block: only qBittorrent starts there, §6.0 D3.) The frontend only reads `get_qbit_port` / `get_qbit_credentials` and reports status.
> - **The app is identified as AntTorrent**, with its own updater endpoint and minisign key. Never ship ant-ui's identity.

### 5.0b qBittorrent WebUI authentication — settled decision

> ⛔ **Claude Code — important.** Use the random-credential model. It is already implemented and verified in Phase 2b. Do **not** set `WebUI\LocalHostAuth=false`, and do not remove the credential plumbing.

`LocalHostAuth=false` disables authentication for *every* local process, which is a weaker posture than the default-credentials problem it appears to solve — any local process could then drive the torrent client with no barrier at all. It was evaluated and explicitly rejected. The implemented model is:

- Generate a UUID4 password on first launch only.
- Store the plaintext in `AppConfig.qbit_webui_password` (it is not derivable from the stored hash, so it must be captured at generation time).
- Derive **PBKDF2-HMAC-SHA512** (100,000 iterations, 16-byte random salt) and write `WebUI\Username=anttorrent` plus `WebUI\Password_PBKDF2="@ByteArray(base64salt:base64hash)"` under `[Preferences]`.
- Expose the plaintext to the Vue layer via `invoke('get_qbit_credentials')`.

Two facts worth carrying forward: qBittorrent does **not** use bcrypt — a bcrypt hash written to `WebUI\Password` fails silently. And `WebUI\Enabled=true` *plus* a real password hash are both required before qBittorrent will bind the WebUI port at all; a bare username is not sufficient.


### 5.1 Taken from ant-ui (use as-is or port with minimal changes)

> ℹ Note: x0x is NOT sourced from ant-ui — it is a new dependency. x0xd binary download scripts and x0x_ops.rs must be written from scratch (see Section 5.3). ant-ui uses ant-quic as a transport library, which is also used by x0x internally, but this does not mean x0x comes bundled with ant-ui.

| File / directory | What it provides |
|---|---|
| src-tauri/src/lib.rs | Tauri app entry point, sidecar management, ensure_daemon_running, daemon proxy. Add qBittorrent sidecar management alongside existing ant sidecar management. **Done in Phase 2b.** (2026-12-29: `ensure_daemon_running` is to be called on first use, not at launch, §6.0 D3.) |
| src-tauri/src/autonomi_ops.rs | Tauri commands for file upload/download via ant-core SDK. Port unchanged. This handles the full upload pipeline including the external signer payment flow — including `estimate_file_cost`, which is the cost-estimation path (see §4.6). |
| src-tauri/src/config.rs | Settings persistence (TOML), daemon port discovery. Port unchanged. **Already extended in Phase 2b** with `qbit_webui_port` and `qbit_webui_password`. |
| src-tauri/Cargo.toml | Rust dependencies including ant-core, tauri, tauri-plugin-shell. Add any additional dependencies needed for qBittorrent sidecar management (Phase 2b added `pbkdf2`, `rand`, `base64`, `uuid`). |
| utils/daemon-api.ts | **Typed client for the ant daemon REST API, including the full node-management surface.** Port; this is the reference for §7.7 and resolves the §9.3 endpoint question. |
| utils/payment.ts | WalletConnect payment flow — the split-payment signer logic. Port unchanged. |
| utils/wallet-config.ts | Wallet and network configuration (Arbitrum One chain details). Port unchanged. |
| assets/ (contract ABIs) | EVM contract ABI files for PaymentVault. Port unchanged. |
| scripts/download-sidecar.sh/.ps1 | Downloads the ant daemon binary for the current platform before build. **Phase 2a added separate `download-sidecar-qbittorrent.*` and `download-sidecar-x0x.*` scripts rather than extending this one** — keep that split. |
| components/ (wallet, sidebar, header, toast) | Wallet connect button component, sidebar shell, header shell, toast notifications. Port and adapt to VueTorrent's Vuetify 3 style. |
| stores/wallet.ts | Pinia store for wallet connection state and balance. Port. Extend to expose the connected wallet address for use as node rewards address. Strip the Nuxt auto-import assumptions — VueTorrent imports Pinia explicitly. |
| stores/nodes.ts | **Complete node-management store already implemented in ant-ui** (~21 KB): polling, status reconciliation, add/remove/start/stop. Port and re-skin rather than writing `useNodeStore` from scratch — see §7.6. |

> ⛔ **Claude Code — important (v1.1). Two rows were removed from this table because they cannot be ported unchanged.**
> - **`plugins/i18n.client.ts`** — the `.client.ts` suffix *is* the Nuxt plugin contract. It has no meaning in a Vite SPA and the file cannot be copied across. VueTorrent has its own vue-i18n setup with its own locale files; AntTorrent's added strings are merged into that, and ant-ui's i18n plugin is discarded. The same applies to every other file in ant-ui's `plugins/` directory.
> - **`stores/settings.ts`** — VueTorrent has its own settings/preferences stores covering overlapping ground. This is a merge, not a copy: take the Autonomi-specific keys out of ant-ui's store and add them to VueTorrent's, rather than introducing a second competing settings store. The qBittorrent API endpoint specifically must not be duplicated here — it is read via `invoke('get_qbit_port')`, which is the single source of truth for the resolved port.
>
> Treat every remaining "port unchanged" in this table as "port, then delete the Nuxt-isms" — auto-imports, `~/` aliases, `useHead`, `defineNuxtPlugin`, and `#app` / `#imports` references all have to go.

### 5.2 Taken from VueTorrent (fork and extend)

| File / directory | What it provides / what changes |
|---|---|
| All pages/ (torrents, settings, etc.) | All existing pages used unchanged as the core torrent UI. |
| All components/ (torrent table, filters, detail panels, etc.) | Used unchanged except for targeted additions listed in Section 5.4. |
| All stores/ (torrents, filters, etc.) | Used unchanged. Do not modify existing store structure. |
| utils/qbittorrentApi.ts (or equivalent) | Existing qBit API service layer. Used unchanged. This is the ONLY permitted path for torrent data. |
| vite.config.ts | Adapt for Tauri shell context: set a relative base path so assets resolve under Tauri’s asset server, and keep the standard Vite SPA build. No SSR or static-generation flags exist or are needed — VueTorrent is not Nuxt. |
| Vuetify theme config (`src/plugins/vuetify.ts` or equivalent) | VueTorrent uses **Vuetify 3** — there is no Tailwind in this project. Add AntTorrent's teal accent to the existing Vuetify theme's custom colours. Do not alter VueTorrent's existing theme tokens; add alongside them. |

### 5.3 New files — must be written from scratch

> ⛔ **Claude Code — important.** Every new `.vue` component below must be built with **Vuetify 3** components (`v-chip`, `v-dialog`, `v-btn`, `v-list`, `v-data-table` and so on) and must follow VueTorrent's existing component conventions. VueTorrent's entire UI is Vuetify 3 — a component built with raw HTML, or with Tailwind classes carried over from ant-ui, will function but will look obviously foreign and break the "passes the qBittorrent user test" design principle in §3.1. Read two or three existing VueTorrent components before writing the first new one.

| File | Language | What it does |
|---|---|---|
| src-tauri/src/node_ops.rs | Rust | Tauri commands for node management, communicating with the ant daemon REST API on localhost. **Not from scratch — see §7.7 (v1.1).** ant-ui already has this surface working end-to-end via a generic `daemon_request` proxy plus the typed client in `utils/daemon-api.ts`; §2.2 was right to call this "ported, extended" and this row was wrong. Decide per §7.7 whether to keep the proxy or wrap it in typed commands. |
| ~~src-tauri/src/ebr_ops.rs~~ | Rust | **Not built (v1.2, §8.0).** The beacon commands (`put_beacon`, `check_beacon`) move to discovery_ops.rs; the register commands are dropped. Original row, for reference: Tauri commands for all EBR operations. See Section 8.3 for full specification. Implements: write_ebr_tip(tip_address), read_ebr_tip(), write_infohash_register(infohash, content_address, signer_address, signature), read_infohash_register(infohash), put_beacon(infohash), check_beacon(infohash). Uses ant-core chunk_put and chunk_exists directly. HKDF-SHA256 derivation with domain-separated seeds for each register type. |
| src-tauri/src/discovery_ops.rs | Rust | (v1.2) Also owns the publisher pointer and the beacon: derive_publisher_key, update_publisher_pointer, read_publisher(pointer), put_beacon, check_beacon — see §8.0 and §8.8. Tauri commands for chain traversal: fetch_certificate(address), traverse_chain(tip_address, limit), (v1.3: the DHT commands are removed, §6.0 R11.) See §8.8 for the specification. |
| src-tauri/src/x0x_ops.rs | Rust | Tauri commands for x0x gossip: publish_tip_gossip(tip, infohash, name), subscribe_gossip() which opens an SSE connection to x0xd and forwards events to the Vue layer via Tauri event emit, get_x0x_status() returning online peer count. Reads api.port and api-token from x0x data directory on first call. |
| src/services/autonomiService.ts | TypeScript | Vue-side wrapper for all Tauri invoke calls for Autonomi ops. Functions: uploadPath(path), getQuote(path), getDownloadStatus(). Re-exports from nodeService and discoveryService. **Built (Phase 4–5) at `src/autonomi/autonomiService.ts`, with `uploadPath` renamed `publishPath` — see §3.5.** |
| src/services/nodeService.ts | TypeScript | Vue-side wrapper for node Tauri invoke calls: startNode(rewardsAddress), stopNode(id), getNodes(), getNodeStats(id). |
| src/services/discoveryService.ts | TypeScript | Vue-side wrapper for discovery and gossip Tauri invoke calls: checkBeacon(infohash), traverseChain(tip, limit), fetchCertificate(address), publishTipGossip(tip, infohash, name), subscribeGossip(onMessage callback), getX0xStatus(). |
| src/stores/useAutonomiStore.ts | TypeScript / Pinia | Maps torrent hash → { status: 'unpinned'\|'uploading'\|'pinned'\|'interrupted', address?: string, cost?: number, uploadedAt?: Date }. Also tracks chainTip: string (address of most recent pin certificate on Autonomi). Persisted to disk via Tauri store plugin. (v1.2: chainTip becomes the head of the user's *own* feed, alongside `publisherPointer` — the user's pointer address, recorded so a re-derivation that yields a different key is detected, §8.0. Persistence is VueTorrent's plugin, not the Tauri store — settled 2026-08-31.) |
| src/stores/useNodeStore.ts | TypeScript / Pinia | Tracks running nodes: [{ id, status, peerId, uptime, connectedPeers, storageUsed, totalEarned }]. Polls node status every 10s when any node is running. **Port ant-ui's `stores/nodes.ts` rather than writing this from scratch (v1.1)** — and note that `totalEarned` has no data source in the daemon API, see §7.10. |
| src/stores/useDiscoveryStore.ts | TypeScript / Pinia | (v1.2) Local cache of every known publisher feed, plus the persisted set of known publisher pointers — see §8.9. Original text: Local cache of the community pin chain. Maps infohash → { autonomiAddress, name, sizeBytes, pinnedAt }. Updated by chain traversal and incoming x0x gossip messages. Provides searchByInfohash(infohash), searchByName(query), and beaconCache Map<infohash, BeaconStatus>. |
| src/components/AutonomiBadge.vue | Vue 3 | Status badge for the Autonomi column. Props: status ('unpinned'\|'uploading'\|'pinned'\|'interrupted'), beaconStatus ('unknown'\|'checking'\|'available'\|'not_pinned'), onClick. Emits: pin-requested, retrieve-requested. |
| src/components/PinConfirmDialog.vue | Vue 3 | Modal: torrent name, size, file count, estimated cost (covering content + certificate + beacon), Confirm/Cancel. Handles wallet-not-connected state. **Built as `src/components/Dialogs/PublishConfirmDialog.vue` — see §3.5.** |
| src/components/AutonomiDetailTab.vue | Vue 3 | Detail panel tab. For pinned torrents: shows address, copy button, 'Permanent address' label. For beacon-available torrents: shows 'Community pin found' with x0x address lookup button. |
| src/components/WalletButton.vue | Vue 3 | Toolbar wallet connect/status button. Ported from ant-ui, adapted to VueTorrent toolbar style. |
| src/components/NodeEarningsIndicator.vue | Vue 3 | Small teal badge in toolbar showing session earnings. Only rendered when nodeStore.hasRunningNodes. |
| src/pages/nodes.vue | Vue 3 | Node Management page. See Section 7 for full spec. |
| src/pages/discover.vue | Vue 3 | Discovery page. See Section 8.7 for full spec. |
| src/components/NodeCard.vue | Vue 3 | Card/row component for a single node in the nodes page table. |
| src/components/AddNodeDialog.vue | Vue 3 | Modal for adding a new node. Confirms rewards address, optional storage limit, resource warning. |
| src/components/DiscoveryResultCard.vue | Vue 3 | Card showing a discovered pin: name, size, pinned date, Autonomi address copy button, 'Retrieve from Autonomi' button. |
| scripts/download-sidecar-qbittorrent.ps1 | PowerShell | **Built in Phase 2a.** Downloads the qBittorrent NSIS installer, runs it silently (`/S /D=<dir>`), and renames the extracted `qbittorrent.exe` to `qbittorrent-<triple>.exe`. Note the actual filename differs from the `download-qbit-sidecar.*` name earlier revisions used. |
| scripts/download-sidecar-qbittorrent.sh | Shell | **Built in Phase 2a as an explicit error stub** — no upstream portable Linux/macOS build exists. Do not replace it with a guess; see the Phase 2 resolved block. |
| scripts/download-sidecar-x0x.ps1 / .sh | PowerShell / Shell | **Built in Phase 2a.** Downloads the x0xd binary for the current platform from saorsa-labs/x0x GitHub releases, following the same platform-triple logic as download-sidecar.sh. The binary is acquired but deliberately not wired as a sidecar until Phase 9b. |

### 5.4 Modified files — targeted changes only

| File | Change required |
|---|---|
| src-tauri/src/lib.rs | Add qBittorrent and x0xd sidecar start/stop alongside existing ant sidecar. Add first-launch config pre-acceptance for qBittorrent. On x0xd start, wait for api.port and api-token files to be written before marking x0xd as ready. Register new Tauri commands from node_ops.rs, discovery_ops.rs, and x0x_ops.rs. **The qBittorrent half is done (Phase 2b): commands registered and a `RunEvent::Exit` hook kills qBittorrent while deliberately leaving `ant` running.** (Superseded 2026-12-29: on exit, `ant` is stopped only if this session started it and no nodes need it, §6.0 D3.) |
| src-tauri/tauri.conf.json | Add `binaries/qbittorrent` and `binaries/x0xd` to externalBin array alongside ant. Add required shell plugin permissions for all sidecars. **`binaries/qbittorrent` is done (Phase 2b); x0xd is added in Phase 9b.** Also re-identify the app per §5.0a step 6. |
| src/components/TorrentTable.vue (or equivalent) | Add 'Autonomi' column definition as rightmost column. Column header tinted teal. Cell renders <AutonomiBadge> which shows beacon status for unchecked torrents and pin status for checked ones. (Superseded 2026-12-29: not a default column, and no automatic beacon status, §6.0 D4, D6.) |
| src/components/Sidebar.vue (or equivalent) | Add 'Autonomi' section below Categories with 'Pinned' and 'Not pinned' filter entries. Add 'Available on Autonomi' filter sourced from useDiscoveryStore (torrents whose beacon has been confirmed but not yet locally pinned). |
| src/components/TorrentDetailPanel.vue (or equivalent) | Add 'Autonomi' tab. Visible when status is 'pinned' OR when beacon status is 'available'. Tab content is <AutonomiDetailTab>. |
| src/components/Toolbar.vue (or equivalent) | Add <WalletButton> to far right. Add <NodeEarningsIndicator> adjacent to wallet button. |
| src/components/StatusBar.vue (or equivalent) | Add right-aligned pinned count note: '{{ pinnedCount }} file(s) permanently preserved on Autonomi'. |
| src/app.vue or main navigation | Add Nodes and Discover navigation entries (tabs or icons) routing to /nodes and /discover pages. |
| vite.config.ts / Vue Router config | Add /nodes and /discover to VueTorrent’s Vue Router route definitions. Ensure the Vite base path and build output directory match frontendDist in tauri.conf.json. |

## 6. Build Phases

Work through these phases in order. Each phase has a brief that can be passed directly to Claude Code. Complete and test each phase before starting the next. Phases 1–4 establish the foundation; phases 5–6 add Autonomi pinning; phase 7 adds node management; phases 8–9 add polish and the full discovery layer.

> ℹ Note (v1.3): the records of Phases 1 to 5 and every superseded design were moved, verbatim, to `docs/archive/SPECIFICATION-archive.md`. Where this document cites a resolved block "in §6" or "in §5.0a" that is no longer here, it is there, and still binding.

### 6.0 Roadmap as revised in v1.3 (2026-11-10) — governs phase order and scope

> ⛔ **Plan change (v1.3).** Written in the progress review the owner asked for on 2026-11-10. **This section governs wherever older text in §3, §4.3, §6, §7 or §8 disagrees.** (2026-12-29: D1–D12 below override R1–R11 where they differ.) It reverses no ⛔ decision: publish-only, the safety wall, the hybrid manifest, dual beacons, unsigned certificates and per-publisher pointers all stand. **The owner confirmed every item, R1 to R11, on 2026-11-10,** and added R8a on 2026-12-11. Treat them as settled.

#### Locked decisions of 29 December 2026 (v1.4) — D1 to D12

> ⛔ **Resolved (2026-12-29, owner decision), except D12, which is open.** These override any older text in this document, including R1, R7, R8 and R8a below, and in `docs/archive/SPECIFICATION-archive.md`. The full plan, with the format's encoding and reader rules, the UI direction and the ordered PR list, is in [`docs/plan/next-stage-plan.md`](plan/next-stage-plan.md). **None of the changes are built yet:** the "As built" records below describe the code until the PR named here lands.

**D1 — metadata and versions live inside the manifest (format A4; plan section 4, PR 12).** Replaces R1's "in the small-file bundle".
- The manifest gains one top-level field: `anttorrent: { format: 1, paths: 1, metadata: <tracker-less .torrent bytes> }`. What the metadata contains, and the infohash check, are as in R1.
- **A reader refuses a newer `format` or `paths`**, and never re-encodes a fetched manifest.
- **Entry paths come from the verified metadata**, not from qBittorrent's names, so renaming a torrent or file in qBittorrent no longer changes the published address.
- It must land before the first mainnet publish, because it changes addresses.

**D2 — a single small file is stored standalone (B3+; PR 12).** If exactly one non-padding file is under 128 MiB, and it is at least 3 bytes, it is stored as its own public file and there is no bundle. Otherwise the small files go in `.anttorrent-bundle.tar` as before. The rule looks at the whole layout, not one file's size. The hybrid layout and the 128 MiB threshold stay.

**D3 — the `ant` daemon starts only on first use (PR 8).**
- **On launch:** AntTorrent starts qBittorrent only. Until node management exists it starts no daemon at all. Publishing uses ant-core inside the app and does not need the daemon.
- **On exit:** stop the daemon **only if both** (a) it was not already running before AntTorrent launched, meaning this session started it, **and** (b) no nodes were started that require it to be left running. Otherwise leave it running.
- **Why not always stop it:** the official Autonomi app shares the same daemon, and nodes rely on it to restart them after a crash or upgrade.
- **How:** through `stop_daemon_internal()`. There is no `CommandChild` to keep, because `ant node daemon start` is a short-lived launcher that starts the real daemon detached.
- Anyone running nodes outside AntTorrent starts their daemon another way: the official app, or `ant node daemon start`.

**D4 — Autonomi is looked up on request only, and never for private torrents (PR 14).** Adding a torrent never triggers a lookup, and neither does a schedule, a finished download, a lack of seeds or app start-up. See R8a as revised.

**D5 — the public name is "permanent copy", and the verb is "Publish"** (PR 6). User-facing text does not say "pin", "beacon", "manifest", "bundle" or "chunk", and does not promise "forever". Internal names (`pinned`, `check_beacon`) stay.

**D6 — the compact table is the default view (PR 5).** Default columns: Name, Size, Progress with status, Down, Up, Time left, Seeds. List and grid stay available.

**D7 — the client-only preview is a formal milestone.** It is a clean Windows torrent client with every publishing feature hidden by one build-time flag. ~~**Ask Autonomi about the ant-ui licence now** (§9.7), because the preview depends on the answer.~~ **Resolved 2026-12-29 (owner):** no permission is needed from Autonomi, as long as ant-ui is properly attributed (§9.7), so the preview does not wait on this.

**D8 — payment safety comes first (PRs 4 and 7).** The payment-safety gaps in the plan's section 2 must be fixed before any mainnet publish.

**D9 — a Tauri-free Rust core comes early (PR 9).** Publish, retrieve and journal logic moves into a crate that does not depend on Tauri, before the format work, so that it can be tested without the app.

**D10 — files are matched by qBittorrent's padding-aware index.** qBittorrent's file list skips padding files, so its `index` is the position in the metadata's file list once padding files are removed. The file count and every size must also match, or AntTorrent refuses. **Never match by path and size:** qBittorrent's names change when a user renames a file or when Windows needs a different name.

**D11 — "add stopped" sends `stopped`, not `paused` (PR 10).** qBittorrent 5.2.2's add API reads only `stopped` and ignores `paused`, which is what the Add dialog sends today. Retrieval (R7) depends on this.

**D12 — ⚠ Open question: should the `.anttorrent` folder name stay reserved?** With D1, metadata is no longer stored under it. The choice is to keep reserving the name for future use or to release it. It can affect published paths, so the owner decides **before the first mainnet publish**. Until then, leave the sanitiser as it is and do not assume an answer.

**Order of work.** The plan's PR list (section 6) replaces the order implied by the phase table below. The client-only preview is the first milestone, and payment safety, the Rust core and format v1 all land before the first mainnet publish. The phase numbers stay for reference.

**What the review found.**
1. **Only half the promise is built, and the other half was scheduled last.** Publishing is nearly finished. Nothing lets anyone *download* a publish: `retrieve_publish` exists in Rust but has no UI, and the plan put retrieval inside Phase 9b, after node management and behind a third sidecar.
2. **A dead magnet cannot be retrieved as designed.** §4.1 has the retriever rebuild paths from the torrent's file list, and §4.3 verifies against its piece hashes. A magnet with no peers has neither: metadata only comes from peers. The publish carries the infohash but not the metadata.
3. **The Publish dialog blocks on work that can take hours.** The cost appears only after the whole torrent is encrypted and quoted (about 4 minutes per 300 MiB on the devnet), inside a modal, and only once a wallet is connected. Closing the dialog throws the work away. Rust already emits `publish-progress` events; the frontend does not listen, so a long publish shows only a spinner.
4. **Discovery carries more machinery than v1 needs.** A share link that carries the address delivers user story 5 with no discovery layer at all.

**Phase order now.** Existing phase numbers are kept so older references still resolve.

| Phase | Scope | What changed in v1.3 |
|---|---|---|
| **Client-only preview** (2026-12-29, D7) | The torrent client with publishing hidden | New milestone, ahead of the rest |
| 6 (finish) | Merkle finding, `multibatch`, **R1 metadata in the publish** (2026-12-29: inside the manifest, D1), payment safety (D8), then mainnet acceptance | R1 is new and must land before the first mainnet publish |
| **6.5 (new)** | **Publish UX (R2–R5), then Retrieve and share (R6–R8)** | New phase, ahead of nodes |
| 7 | Node management | Reduced scope (R9) |
| 8 | Polish and integration testing | Unchanged |
| 9b | Publisher feeds and the Discover tab | No x0x, no BEP 44, simpler reputation (R10–R11) |
| **9c (new, optional)** | x0x gossip | Split out of 9b; build only if 9b's discovery proves too thin |

#### Before the first mainnet publish

**R0 — no raw chunks (owner decision, 2026-12-12).**

> ⛔ **Resolved (2026-12-12, owner decision) — AntTorrent stores nothing as a raw chunk.** Autonomi confirmed that raw chunks are being deprecated. Their timing does not matter: if they are going, we do not use them. This supersedes every `chunk_put` / raw-chunk instruction in this spec, including §4.1 point 1, §4.2, §4.3, §4.4, the Phase 6 and 9b briefs and the glossary. Phase 1.5's result stays true as history, but nothing new is built on it.
> - **Everything AntTorrent stores is a public file**, stored with the same self-encrypting upload as content (`Visibility::Public`). Its address is the address of its public data map.
> - **The manifest** is a public file. Its address is still the torrent's published address. Cost: about 4 chunks instead of 1 (3 data chunks plus the data map). The ~4 MiB fallback in §4.1 point 1 becomes the only path.
> - **Beacons** are public files with the same contents as before (infohash bytes + `ANTTORRENT_PIN_v1`). Self-encryption is deterministic, so any client still computes a beacon's address locally, by encrypting those bytes without uploading, and checks whether that address exists. About 4 chunks each instead of 1.
> - **Certificates (Phase 9b)** are public files, still standalone and still stored only after the content.
> - **If self-encryption ever changes how addresses are derived,** a lookup computes the beacon address both the old way and the new way. This needs no promise from Autonomi, so we do not ask for one; keep the old derivation available (a pinned crate version or vendored code) when that happens.
> - ~~**The R1 metadata** stays in the small-file bundle.~~ (Superseded 2026-12-29: it goes inside the manifest, D1.) The raw-chunk alternative in R1 is void.
> - **Code:** `publish_ops.rs` drops `prepare_chunk_payment` / `chunk_put_with_proof`, and `Cargo.toml` drops the `raw-chunks` feature. This lands with R1, before the first mainnet publish, because it changes the manifest and beacon addresses. Re-run the devnet suite afterwards, and add a check that a beacon address computed locally matches the stored one.
> - **Readers:** a plain `ant` CLI user reads a publish with `ant file download <address>` → `.ant` → `ant manifest download`. Pikatto can read the manifest through antd's stream endpoint.
>
> ℹ **As built (2026-12-12), R0 and R1 together; devnet suite green** (small, folder, medium, mixed, large, hybrid on 10 nodes: byte-identical, metadata returned tracker-less and kept out of the files, every beacon found by `check_beacon`, nothing due on re-prepare).
> - **No `raw-chunks` feature** in `Cargo.toml`. The manifest is a public file (`prepare_part`); beacons are small public files (`data_prepare_upload_with_visibility`).
> - **Beacon address** = `ant_core::browser::encrypt_public_file(bytes).address`, computed locally. `prepare_publish` refuses if a prepared beacon would land anywhere else. A unit test pins one address, so an upgrade that moves it fails in tests.
> - **`check_beacon(infohash)`** (40 or 64 hex) is built, in `publish_ops.rs` until `discovery_ops.rs` exists: one `chunk_exists` on the computed address.
> - **R1:** the frontend sends qBittorrent's export (`exportTorrent`, base64); `torrent_metadata.rs` keeps `info` byte for byte plus `piece layers`, and refuses unless SHA-1 / SHA-256 of `info` match the v1 / v2 infohash. Every publish now has a bundle. (To be replaced, 2026-12-29: D1 and D2.) `retrieve_publish` returns the metadata (base64) and never writes `.anttorrent/` into the destination; it no longer takes `manifest_storage`.
> - **Paths:** the bundle's `.anttorrent` directory is reserved, so a torrent file of that name gets `~2`. (⚠ Whether to keep this reservation is open, D12.) This is part of **`anttorrent-paths-v1`**: the version only needs to change once content is on mainnet, and none is (owner decision, 2026-12-12).
> - **Cost on devnet:** manifest 4 chunks (was 1), each beacon 4 (was 1), metadata adds nothing when the torrent has small files and a 4-chunk bundle when it has none. A one-file 100 KiB publish: 8 chunks plus a 4-chunk beacon, 0.14 test ANT.

**R1 — every publish carries the torrent's metadata.** It changes the manifest's address, so it cannot be added after publishes exist.
- **What is stored:** a tracker-less `.torrent`: the `info` dictionary byte-for-byte as hashed, plus the `piece layers` for v2 and hybrid torrents. **Never the announce URLs**, which can hold private-tracker passkeys.
- **Source:** qBittorrent's `torrents/export` (already wrapped as `exportTorrent`), fetched by the frontend and passed to `prepare_publish`. Rust strips it and refuses to publish unless the `info` dictionary hashes to the torrent's infohash.
- **Where (2026-12-29, D1): inside the manifest, in its `anttorrent.metadata` field.** The rest of this point is superseded: ~~in the small-file bundle, at the reserved path `.anttorrent/metadata.torrent`.~~ ~~If the manifest format can reference a raw chunk, use that instead (1 chunk).~~ (Void: no raw chunks, R0.) ~~A torrent with no small files gains a bundle, about 4 chunks; record the measured cost.~~
- **What it buys:** retrieval from a bare magnet or infohash; verification by qBittorrent itself (R7); and a retrieved torrent that seeds again.
- **Also settle now:** `SPLIT_THRESHOLD` stays 128 MiB (§4.1 asks for this before the first mainnet publish). Re-run the devnet suite after R1.

#### Phase 6.5a — Publish UX

None of this changes what is stored. Re-run the devnet suite afterwards, because R3 changes what drives `prepare_publish`.

**R2 — an instant estimate, with no wallet.** A new `estimate_publish` command multiplies the chunk model in `publish_layout.rs` by a sampled per-chunk price. The dialog shows "about 12.4 ANT" within a couple of seconds, before any encryption. A wallet is asked for only when it is time to pay.

**R3 — preparing runs in the background.** The store owns the prepare, as it already owns the publish.
- The row badge reads `Preparing… 34%`, then `Ready — review and pay`. Clicking that opens the confirm dialog with the exact cost and the full safety wall.
- A prepare that finishes within about 15 seconds stays in the open dialog, so small torrents feel as they do today.
- A prepared publish still expires (`PENDING_PUBLISH_TTL`, 30 minutes), because wave-batch chunks sit in memory. Raise a toast and an OS notification when it is ready. Check how long ant-core's quotes stay valid and match the TTL to it.

**R4 — real progress, and no silent loss of a paid publish.**
- Listen to `publish-progress`. The badge and the detail tab show `Publishing 41%` and the part being stored.
- Closing the window while a publish is storing or stalled asks first: both are paid, and quitting abandons them.

**R5 — smaller fixes.**
- The dialog's four warning paragraphs become one alert with three short lines. Every element of the safety wall stays.
- The dialog warns when the torrent is marked private (`info.private = 1`).
- The sidebar's `Published (n)` counts every record, including torrents since removed from qBittorrent, so it can exceed the rows shown. Count the rows, and list every record under **My publishes** (below).

**Navigation.** One top-level **Autonomi** page with tabs, instead of separate Nodes and Discover entries: **My publishes** (6.5), **Nodes** (7), **Discover** (9b). My publishes lists every publish record with its address, date and cost, including torrents no longer in qBittorrent — today those records have no UI at all.

#### Phase 6.5b — Retrieve and share

**R6 — share links.** This resolves §9.6's augmented-magnet question: yes, in v1.
- **Out:** "Copy share link" on the detail tab, the row menu and My publishes gives `magnet:?xt=…&dn=…&x.as=<manifest address>`. From Phase 9b it also carries `x.pub=<publisher pointer>`.
- **In:** the Add dialog recognises `x.as` and offers "Download from Autonomi". A bare Autonomi address pasted there works too, and so does `ant://<address>` (2026-12-29).
- **Built only from the infohash, name and address** (2026-12-29), never copied from qBittorrent's magnet, which can carry private tracker URLs. A private torrent has no share link.

**R7 — qBittorrent is the verifier (replaces §4.3's verification approach and §3.6 steps 5–7).** The mandatory rule in §4.3 stands: nothing is presented as retrieved until it is verified against the infohash. The mechanism changes.
1. Fetch the manifest and the embedded metadata. Refuse unless the `info` dictionary hashes to the expected infohash. That one hash check authenticates every piece hash.
2. If the torrent is not in qBittorrent, add it from that metadata, stopped. (2026-12-29: send `stopped`, not `paused`, D11. For a torrent already in qBittorrent, follow reader rule 5 in the plan's section 4; do not use `setLocation`.)
3. `retrieve_publish` writes the files into the torrent's save path. (2026-12-29: files are matched by the padding-aware index, D10, checked in a temporary folder first, and never overwrite an existing file.)
4. Ask qBittorrent to recheck. It verifies every piece, exactly as it would for a download, and the torrent starts seeding.
5. If the recheck leaves the torrent incomplete, delete what was retrieved (2026-12-29: only the files this run created), say so, and flag the source.

This drops the custom `verify_content` command, the v1 piece-stream reassembly, the 10% sampling, the "partially verified" state and quarantine. Steps 2 and 4 are ordinary Web API calls from the Vue service layer, so "no torrent logic in Rust" holds.

**R8 — show "Available on Autonomi" only when it can be acted on.**
- The badge and the filter appear only for a torrent whose address is known (share link, known feed, or later gossip). A beacon alone says "exists somewhere" with nothing to click, so it shows only as a line in the detail tab and in the Add dialog (R8a).
- **Check beacons only when the user asks, and never for private torrents (2026-12-29, D4).** ~~Check beacons for **incomplete torrents with no seeds**, and on demand.~~ §3.6 scheduled checks for completed torrents, which already have their files.
- `check_beacon` moves here from Phase 9b.

**R8a — check Autonomi from the Add dialog, on request** (owner decision, 2026-12-11; revised by the owner 2026-12-29, D4).

> ⛔ **Revised (2026-12-29): the lookup runs only when the user asks for it, and never for a private torrent.** Adding a torrent does not trigger it. A share link needs no lookup, because `x.as` already carries the address. A torrent known to be private is not offered the check.

~~When a magnet or `.torrent` is added, the dialog looks its infohash up and shows one line per torrent:~~ When the user asks, the dialog looks the infohash up and shows one line per torrent:

| Result | When | Action offered |
|---|---|---|
| "Available on Autonomi" | The address is known (`x.as`, or a known feed from Phase 9b) | "Download from Autonomi" (R6, R7) |
| "Published on Autonomi, but the location is unknown" | A beacon exists, no address is known | None; the copy suggests asking for a share link |
| "Not found on Autonomi" | No beacon | None |
| "Couldn't check Autonomi" | Not connected, zero peers, or the lookup failed or timed out | None. **Never report this as "Not found"** |

- **It never blocks adding.** Once asked for, the lookup runs in the background, and the normal Add button works throughout.
- **Known address first, then the beacon.** For a hybrid torrent check both beacons; either one counts.
- **Copy stays honest.** A beacon is unauthenticated, so it is never shown as proof that the content is genuine; R7's recheck decides that. "Not found" covers only torrents published with AntTorrent under this exact infohash.
- **Infohash source:** a magnet carries it. A `.torrent` file needs it computed from the raw `info` bytes in the frontend, or from qBittorrent if its Web API can do so without adding the torrent (check when building). A plain HTTP link to a `.torrent` gets no check until the file has been fetched.

**Acceptance for 6.5:** on a second profile, paste a share link for a torrent with zero seeds. It ends at 100% and seeding, verified by qBittorrent. Repeat with one byte of a retrieved file altered before the recheck, and confirm it is rejected. In the Add dialog, confirm all four R8a results, including "Couldn't check" with the network disconnected. (2026-12-29: ask for each check, and also confirm that adding a torrent sends no lookup and that a private torrent is never looked up.)

#### Phase 7 — nodes, reduced

**R9.** This closes §7.7's and §7.10's open questions (owner, 2026-11-10).
- Keep ant-ui's `daemon_request` proxy and port `daemon-api.ts` and `stores/nodes.ts` (§7.7 option a). Typed commands can follow if the boundary ever leaks.
- Earnings are aggregate only (§7.10 option B). Drop the per-node column and the separate toolbar indicator; show the total on the Nodes tab and in the wallet menu.
- **Do not compute earnings as a balance delta.** The rewards address is the connected wallet, which also pays for publishes and receives top-ups. Count payments received through the payment vault. Check which events the vault emits before designing the display.

#### Phase 9b — feeds without gossip; Phase 9c — gossip

**R10 — Phase 9b builds feeds only.** Certificates, the publisher pointer and its safeguards are exactly as §8.0 specifies. What changes is how a client learns of publishers:
- downloading through a share link adds its `x.pub` publisher to the known set;
- "Follow publisher" accepts a pasted pointer address;
- an optional seed list ships with the app (already noted in §8.0).

The x0xd sidecar, `x0x_ops.rs`, the SSE proxy and the live feed move to **Phase 9c**, built only if discovery through feeds proves too thin. The x0xd pin (0.27.0) is far behind upstream (0.48.1 on 2026-11-07), and it is a third binary to acquire on every platform.

**R11 — cuts inside 9b.**
- **BEP 44 is removed:** `get_dht_tip` and `put_dht_tip` leave §2.6, §5.3 and §8.8. §9.5 expected this, and with gossip out of 9b nothing uses them.
- **Reputation is one flag per publisher:** set when a publish from that feed fails qBittorrent's recheck; flagged feeds are hidden by default. No counts or thresholds.
- **The feed cache is JSON** through the existing persistence plugin, not SQLite.
- **Certificates for publishes made before 9b** are written the first time the user publishes after upgrading, from the records in useAutonomiStore.

#### Not changed, deliberately

The safety-wall ceremony, the cheaper-payment-mode rule and its memory budget, resumable storing, and the three-backend boundaries were reviewed and left alone.

### Phases 1 to 5 — COMPLETE

> ℹ **Complete and verified (June–September 2026).** The briefs, every `ℹ Resolved` / `⛔` block and the verification records are in `docs/archive/SPECIFICATION-archive.md`, moved verbatim in v1.3. **Those blocks are still binding facts; they were moved, not withdrawn.** `docs/PROGRESS.md` records what each phase built. The facts most likely to matter again:
> - **Beacon addressing (Phase 1.5):** `BLAKE3(payload_bytes)` is the chunk address of a raw chunk. Raw chunks are read with `ant chunk get`, not the file download path.
> - **qBittorrent port:** candidates are 18080–18083. A port is free only if the bind succeeds **and** nothing answers an HTTP probe there. The frontend reads the port with `invoke('get_qbit_port')`.
> - **Ownership before adoption:** where a password exists, an authenticated login is the sole proof that an instance is ours. The PID file with an image-name check is the fallback only before a password exists.
> - **qBittorrent 5.x login** succeeds with HTTP 204 and a `QBT_SID_<port>` cookie, and fails with 401. Detect success by the cookie. Never compare the response body.
> - **Windowless operation** needs `[GUI] StartUpWindowState=Hidden`, `General\SystemTrayEnabled=true` and `[Preferences] Advanced\updateCheck=false`. The tray icon is accepted for the POC.
> - **`POLICY_KEYS` is exactly six keys**, re-applied on every launch: those three plus `WebUI\Enabled`, `WebUI\HostHeaderValidation` and `LegalNotice\Accepted`. Credentials are first-run only. Adding a key is a decision.
> - **qBittorrent has no CORS support** and rejects any foreign `Origin`. All calls go through `src/services/qbit/tauriAdapter.ts` over `tauri-plugin-http`, which needs both the `cookies` and `unsafe-headers` features. This is transport only.
> - **Sidecar versions:** pair the `ant` binary and the `ant-core` crate by release date, bump the script pin and `Cargo.toml` together, keep `evmlib` on the version `ant-core` resolves, and verify versions from the running process.
> - **Linux and macOS qBittorrent acquisition** is unresolved in the scripts; the planned route is in `docs/PROGRESS.md` (2026-11-07).

### Phase 6 — Live Autonomi backend

Goal: Replace stubs with real ant-core operations. Uploads actually go to Autonomi.

Claude Code brief: "Port autonomi_ops.rs from ant-ui into this project's src-tauri/src/ as the starting point, then extend it with two additions specific to AntTorrent: (1) alongside the content upload (file_upload / dir_upload_public), append the infohash beacon blob chunk to the same upload batch as described in Section 4.3 — implement this as a direct chunk_put in autonomi_ops.rs for now (it moves behind ebr_ops.rs put_beacon in Phase 9a). (2) After a successful upload, store the returned content_address in useAutonomiStore. That is all — certificate construction, personal_sign, EBR writes, and gossip are NOT part of this phase (v0.9: they move to Phase 9b, where the chain tip they depend on first exists; building them here produced certificates with no real prev to point at). Register all Tauri commands from autonomi_ops.rs in lib.rs. Replace the stub implementations in autonomiService.ts with real invoke() calls. The upload flow must use the external signer payment pattern from ant-ui's utils/payment.ts — port this file unchanged. Port the WalletConnect AppKit plugin from ant-ui. The wallet button should now show a real WalletConnect QR modal and display actual ANT balance from Arbitrum One. Test the full pin flow end-to-end: click pin, get real cost estimate, approve WalletConnect payment on mobile, confirm upload completes, beacon chunk exists at the computed address (verify with ant chunk get), content_address stored in useAutonomiStore, and the content retrievable by address."

### Phase 6.5 — Publish UX, retrieve and share (new in v1.3)

Goal: publishing gives an instant estimate and real progress, and anyone holding a share link can download a publish with no seeders. The full brief is **§6.0 R2–R8**, including the acceptance test. It needs §6.0 R1 (metadata in the publish) to have landed in Phase 6.

### Phase 7 — Node management UI and backend

> ℹ **v1.3:** scope is reduced — see §6.0 R9, which closes §7.7 and §7.10 (owner, 2026-11-10). Nodes becomes a tab of the Autonomi page, not a top-level entry, and item (6) of the brief below (the toolbar indicator) is dropped.

Goal: Users can run Autonomi nodes from the Nodes tab and earn ANT.

> ⛔ **Superseded in part (2026-12-29, §6.0 D3):** the brief says the ant daemon "is already running as the ant sidecar". It is not started at launch. Node management starts it on first use, and the exit rule in D3 applies.

Claude Code brief: "(1) Create node_ops.rs with Tauri commands: start_node(rewards_address: String), stop_node(node_id: String), get_nodes(), get_node_stats(node_id: String). These call the ant daemon REST API which is already running as the ant sidecar. (2) Create useNodeStore.ts as described in Section 7. (3) Create the nodes.vue page as described in Section 7 — NodeCard.vue, AddNodeDialog.vue, resource warning logic. (4) Add navigation to the nodes page in the app shell. (5) Connect the rewards address: when AddNodeDialog opens, pre-fill the rewards address from walletStore.connectedAddress. If no wallet connected, show a prompt to connect first. (6) Add the NodeEarningsIndicator to the toolbar. Test: add a node, confirm it appears as Running, confirm the ant daemon is managing the antnode process, confirm node stats update."

### Phase 8 — Polish and integration testing

Goal: Full end-to-end testing of all features together. Edge cases handled.
- Test: download a torrent, pin it, retrieve it by Autonomi address.
- Test: retrieve from Autonomi, verify content matches infohash — confirm success message.
- Test: retrieve from Autonomi with deliberately wrong address — confirm verification failure error and content discarded.
- Test: run a node, wait for first earnings, check wallet balance increases.
- Test: insufficient ANT balance — confirm blocked with clear message.
- Test: close app mid-upload — confirm 'Interrupted' state on restart.
- Test: app launch with a qBittorrent port conflict — confirm fallback port used.
- Test: app launch while the user's **own** qBittorrent is running on the first candidate port — confirm AntTorrent does not adopt it, and does not kill it on quit (see the adoption open question in §6).
- Test: wallet disconnect while upload in progress — confirm graceful error.
- Test: multi-file torrent pin — confirm directory upload with beacon in the same batch, and (once Phase 9b lands) the single signed certificate uploaded as a separate post-upload chunk. Confirm nothing extra appears inside the content directory.
- Test: all platforms (Windows, macOS, Linux) — confirm sidecar binaries correct.

### Phase 9a — EBR layer — SUPERSEDED (v1.2), not built

> ⛔ **Do not implement.** Discovery uses one pointer per publisher (§8.0). The original brief is in `docs/archive/SPECIFICATION-archive.md`.

### Phase 9b — x0x gossip + chain traversal discovery

> ⛔ **Narrowed in v1.3 — read §6.0 R10–R11 after §8.0.** Phase 9b builds publisher feeds and the Discover tab only. Brief items (1) and (6) and every other x0x part move to the optional **Phase 9c**. `put_beacon` already exists from Phase 6 and `check_beacon` from Phase 6.5. The DHT commands are removed. Reputation is one flag per publisher. Content verification is qBittorrent's recheck (R7).

> ⛔ **Amended (v1.2, 2026-11-01) — read §8.0 before this brief; where they disagree, §8.0 wins.** The changes to the brief below: (0) `prev` is the target of the user's own publisher pointer, not a community tip; after the certificate stores, update the publisher pointer to it (create it at counter 0 on the user's first publish, deriving the publisher key per §8.0), paid through the external signer. **There is no certificate `personal_sign`** (dropped 2026-11-01, §4.2): ignore the brief's EIP-191 step, and its signature checks in (3) and (7). (1) Gossip payload adds `publisher`. (2) `traverse_chain` walks one publisher's feed from its pointer's head. (3) On startup, read each known publisher pointer — not an EBR community tip; `read_community_tip` does not exist. On a gossip event, add the publisher to the known set and accept the certificate only once it is reachable from that publisher's head. (5) Badge states come from the beacon and the feed cache; there is no register state. (7) Reputation is keyed by publisher pointer, not wallet address. Also: implement `put_beacon` / `check_beacon` here, in discovery_ops.rs.

Goal: The community index chain traversal, x0x gossip, and Discover page are all live. x0xd is already running as a sidecar from Phase 2 — this phase wires it into the application logic.

Claude Code brief: "(0) Certificate creation and signing — moved here from Phase 6 (v0.9): after a pin's content upload completes, build the pin certificate JSON per Section 4.2 (prev = current known chain tip from x0x poll / EBR read, or empty string for genesis), obtain the EIP-191 signature via WalletConnect personal_sign, upload the certificate as a standalone chunk_put, and store certificate_address as the new chainTip in useAutonomiStore. (1) Implement x0x_ops.rs: three Tauri commands — publish_tip_gossip(tip_address, infohash, name) which POSTs to x0xd /publish with topic 'anttorrent.pins'; subscribe_gossip() which connects to x0xd's SSE /events endpoint and forwards matching topic messages to the Vue layer via Tauri event emit('x0x-pin-event', payload); and get_x0x_status() which calls x0xd /health and returns the online peer count. Read x0xd's api.port and api-token from the path stored in app config. (2) Implement the chain traversal commands in discovery_ops.rs: fetch_certificate(address) which downloads and deserialises a pin certificate JSON from Autonomi; traverse_chain(tip_address, limit) which walks backwards via prev pointers up to limit entries, stopping at any already-cached address. (3) Implement useDiscoveryStore.ts as described in Section 8.6. On startup: read EBR community tip (invoke read_community_tip — now live from Phase 9a); call traverse_chain to sync new certificates into local cache; subscribe to x0x gossip. On gossip event: fetch certificate, verify signature matches signer_address, update cache. (4) Implement the Discover page (pages/discover.vue) per Section 8.7. (5) Update AutonomiBadge to show beacon/register states per Section 8.4. (6) Wire publish_tip_gossip into the post-pin flow in autonomi_ops.rs. Non-blocking. (7) Add wallet reputation tracking to useDiscoveryStore: track per-signer-address valid/invalid certificate counts. Certificates from addresses with a history of invalid entries are shown with a warning badge in the Discover feed."

## 7. Node Management

### 7.1 What nodes do

Autonomi nodes contribute disk space and bandwidth to the decentralised storage network. In return, the network pays ANT token rewards to the node operator's Ethereum address. Rewards are proportional to the amount of data stored and served.

For AntTorrent users, running nodes is the path to earning ANT without purchasing tokens — enabling them to eventually pin files at no out-of-pocket cost. This is the core economic loop of the product.

### 7.2 How the node system works technically

The ant daemon (~~already running as a sidecar~~ started on first use since 2026-12-29, §6.0 D3) manages node processes. It:
- Downloads the antnode binary on first use and keeps it updated.
- Starts and stops antnode instances as directed via its REST API.
- Assigns each node a unique port (dynamic port discovery — no manual configuration).
- Tracks node state (status, PID, uptime, version) and per-node config including the rewards address and metrics port.

> ⛔ **Corrected (v1.1) — the daemon does NOT report earnings.** Earlier revisions listed "reports earnings per node (cumulative ANT paid to the rewards address)" as a daemon capability. It is not one. The REST surface returns `status`, `pid`, `uptime_secs`, `version` and node config — there is no earnings, rewards-received, or balance field anywhere in it. ant-ui's own node store declares an optional `earnings?: string` on its node type and nothing ever populates it. Every earnings feature in this document depends on a data source that does not yet exist: the toolbar indicator (§3.3), the Nodes summary bar (§7.3), `useNodeStore.totalEarned` (§7.6), and the "run nodes → earn ANT → pin for free" loop in user stories 2 and 3 (§1.3). See §7.10 before building any of them.

AntTorrent's node_ops.rs communicates with the ant daemon REST API to expose these capabilities as Tauri commands. The Vue frontend never communicates directly with the ant daemon — it always goes through Tauri invoke.

### 7.3 Nodes page layout

The Nodes page is a full-width panel accessible from the top-level navigation. It has three zones:

| Zone | Content |
|---|---|
| Summary bar (top) | Total nodes running, total storage contributed, total ANT earned (all time), current ANT balance (from wallet store). 'Add Node' button on the right. |
| Node table (centre) | One row per node. Columns: Status indicator, Node ID (abbreviated peer ID), Uptime, Connected peers, Storage used, ANT earned (this node). Actions: Stop / Remove buttons per row. |
| Resource guide (bottom) | Static advisory text: recommended maximum nodes based on available RAM, note that nodes perform better on stable connections and machines left running continuously. |

### 7.4 Node status values

| Status | Colour | Meaning |
|---|---|---|
| Starting | Amber | Node process is launching. Not yet connected to network. |
| Running | Green | Node is connected to peers and actively serving data. |
| Stopping | Amber | Stop command sent, process shutting down. |
| Stopped | Grey | Node is not running. Row remains visible, can be restarted. |
| Error | Red | Node process exited unexpectedly. Error message shown on hover. |

### 7.5 Add Node dialog

Opens when user clicks 'Add Node'. Contains:
- Rewards address field — pre-filled with the connected wallet address. Read-only if wallet connected, editable if not (with a note to connect wallet for automatic fill).
- Storage limit field — optional. Slider or text input, in GB. Default: no limit (uses available disk). Recommended: set a limit to avoid filling the disk.
- Resource warning — shown if the recommended maximum node count for this machine would be exceeded. Counts running qBittorrent, ant daemon, and x0xd as baseline resource users before adding antnode instances.
- Confirm / Cancel buttons.

### 7.6 useNodeStore specification

| Property / action | Type | Description |
|---|---|---|
| nodes | Ref<NodeStatus[]> | Array of all known nodes (running and stopped). Persisted to disk. |
| hasRunningNodes | ComputedRef<boolean> | True if any node has status 'Running'. |
| totalEarned | ComputedRef<number> | Sum of earned ANT across all nodes. **⚠ No data source — see §7.10.** |
| fetchNodes() | async action | Reads `GET /api/v1/nodes/status`. Updates nodes array. Called on page load and every 10s when hasRunningNodes is true. |
| addNodes(rewardsAddress, count) | async action | `POST /api/v1/nodes`. Registers node(s) with status 'Stopped'; does **not** start them (§7.7). |
| startNode(nodeId) | async action | `POST /api/v1/nodes/{id}/start`. Updates node status to 'Starting'. |
| stopNode(nodeId) | async action | `POST /api/v1/nodes/{id}/stop`. Updates node status to 'Stopping'. |
| removeNode(nodeId) | async action | `DELETE /api/v1/nodes/{id}`. Only valid for stopped nodes. |

> ℹ **Note (v1.1).** `nodeId` is a `number` throughout, not a string. And this store is a **port of ant-ui's existing `stores/nodes.ts`** (~21 KB, already implementing polling, status reconciliation, and the full add/start/stop/remove lifecycle), re-skinned for Vuetify — not a new build.

### 7.7 node_ops.rs Tauri commands — specification

> ℹ **Resolved (v1.1) — this table has been rewritten against the real API.** §9.3 previously asked for the ant daemon's node-management API spec. It exists, it is REST, and it is **already implemented in typed TypeScript** in ant-ui's `utils/daemon-api.ts` — which is the authoritative reference, not this table. The earlier version of this table was invented and got the paths, the shapes, and the ID type wrong.

Real endpoint surface, as implemented in `utils/daemon-api.ts`:

| Operation | Endpoint | Notes |
|---|---|---|
| Daemon status | `GET /api/v1/status` | Returns `{running, pid, port, uptime_secs, nodes_total, nodes_running, nodes_stopped, nodes_errored}` |
| All node statuses | `GET /api/v1/nodes/status` | Returns `{nodes: NodeStatusSummary[], total_running, total_stopped}` |
| One node, full detail | `GET /api/v1/nodes/{id}` | Config + runtime state |
| Add node(s) | `POST /api/v1/nodes` | Body takes `count`, `rewards_address`, `network_id`, `binary_source`, `bootstrap_peers`, `env_variables`, optional `node_port` / `metrics_port` / `data_dir_path` / `log_dir_path`. Returns `{nodes_added}` |
| Start one | `POST /api/v1/nodes/{id}/start` | |
| Stop one | `POST /api/v1/nodes/{id}/stop` | |
| Start all | `POST /api/v1/nodes/start-all` | No equivalent in the old table |
| Stop all | `POST /api/v1/nodes/stop-all` | No equivalent in the old table |
| Remove | `DELETE /api/v1/nodes/{id}` | |

Three differences from the old table that will break code written against it:

- **All paths are prefixed `/api/v1/`.** The old table omitted the prefix entirely.
- **`node_id` is a `number`, not a `String`.** Type it `u32` in Rust, not `String`.
- **Adding and starting are separate operations.** There is no single `start_node(rewards_address)`. `POST /api/v1/nodes` *registers* one or more nodes (note `count` — it is a batch call), then `POST /api/v1/nodes/{id}/start` runs one. `AddNodeDialog` (§7.5) must drive both, and its "Confirm" is two round-trips.
- **`GET /nodes/{id}/stats` does not exist**, and no endpoint returns earnings. Per-node runtime detail comes from `GET /api/v1/nodes/{id}`. See §7.10.

> ℹ **Resolved (owner, 2026-11-10; §6.0 R9): option (a) — keep `daemon_request` and port `daemon-api.ts` on top of it.** The question below is kept for its description of the two options.
>
> ~~⚠ **Open question (v1.1)**~~ **— typed commands, or keep the existing proxy?** ant-ui's frontend does not use per-operation Tauri commands for nodes. It calls the daemon through a single generic `daemon_request(url, method, body)` command in `lib.rs`, which validates that the host is localhost (SSRF guard) and proxies the HTTP call, plus a separate SSE proxy for live events. That already works end-to-end and satisfies §2.3's "the Vue layer never talks to the daemon directly" — but only in spirit, since it is a generic HTTP tunnel rather than the typed `node_ops.rs` command surface §5.3 asks for. Decide before Phase 7: **(a)** keep `daemon_request` and port `daemon-api.ts` on top of it — near-zero work, weaker boundary; or **(b)** write typed `node_ops.rs` commands and have the frontend call those — more work, and the boundary is enforced by the type system rather than by convention. Whichever is chosen, `node_ops.rs` is a port-and-extend job, not a from-scratch build (§2.2 was right; §5.3's "written from scratch" was wrong and has been corrected).

### 7.8 Resource management

Running too many nodes alongside active torrenting can degrade performance. The recommended approach:
- Show a resource warning in AddNodeDialog if the user attempts to add a node that would exceed a recommended count. The recommended count is calculated as: floor(available_system_RAM_GB / 0.5) capped at 5 for a v1 default.
- Display current RAM usage and disk usage in the Nodes page summary bar so users can make informed decisions.
- Do not enforce a hard cap — inform and advise, do not block.

> ⚠ Open question: Research the actual RAM and disk requirements per antnode instance at the current network version. The 0.5GB estimate above is provisional. Correct this before Phase 7 build begins.

### 7.9 Integration with wallet

The wallet address and node management are tightly coupled. These are the integration points:
- walletStore.connectedAddress is passed as the default rewards_address in AddNodeDialog.
- walletStore.antBalance is displayed in the Nodes page summary bar alongside earnings.
- If the user disconnects their wallet while nodes are running, nodes continue running (rewards still go to the address they were started with). A non-blocking notice is shown: 'Wallet disconnected — nodes are still running and earning to the original rewards address.'
- The NodeEarningsIndicator in the toolbar reads from useNodeStore.totalEarned. It is only rendered when useNodeStore.hasRunningNodes is true.

### 7.10 Earnings data source — RESOLVED: option B, aggregate only

> ℹ **Resolved (owner, 2026-11-10; §6.0 R9).** Earnings are aggregate only, from payments received through the payment vault — **not** a balance delta, because the rewards wallet also pays for publishes. The per-node "ANT earned" column in §7.3 and the toolbar indicator are dropped. Option C (`paid_list.mdb`) stays a possible later upgrade. The rest of this section is the record of how the options were narrowed.

> ⚠ **Open question (v1.1). This is a product decision, not a lookup.** As established in §7.2, the ant daemon exposes no earnings data. Everything in this document that displays ANT earned is therefore currently unimplementable as specified. This is not a small gap — node earnings are half the product's stated value proposition (§1.1) and the whole of user stories 2 and 3 (§1.3).

Two candidate sources, neither yet validated:

**Option A — antnode's own metrics.** Each node is assigned a `metrics_port` by the daemon (the field is already present in the API and in ant-ui's node type), and antnode exposes Prometheus-format metrics there. If a rewards or payments-received counter is published, this gives true per-node attribution, which is what §7.3's per-node "ANT earned" column needs. Requires: confirming the metric exists at the current network version, scraping and parsing Prometheus text format in `node_ops.rs`, and handling nodes whose metrics port is unset. Per-node granularity is the reason to prefer this.

**Option B — on-chain balance delta.** Watch the rewards address on Arbitrum One and attribute increases to node activity. Requires no new daemon capability and is trivially reliable at the aggregate level, but cannot attribute earnings to a specific node when several share one rewards address — which is the default, since §3.4 step 5 auto-fills every node with the connected wallet address. Would support the toolbar indicator and the summary bar, but not the per-node column.

Resolve by testing Option A against a running antnode. If the metric exists, take A. If it does not, take B and **remove the per-node earnings column from §7.3**, keeping earnings aggregate-only — do not ship a column that silently reads zero. Either way, decide before Phase 7 is briefed; the answer changes the Nodes page layout, not just its plumbing.

> ⛔ **Option A is ELIMINATED — tested against a real running node on mainnet, August 2026.** `ant-node` **0.17.1 ships with its metrics server compiled out.** The `--metrics-port <PORT>` flag still exists in `--help` ("Metrics port for Prometheus scraping (0 to disable)", env `ANT_METRICS_PORT`) because the clap argument is declared unconditionally — but there is no server behind it. It is a **silent no-op**: the node starts normally, reports `running`, and opens **no TCP listener at all** (only QUIC/UDP). Verified three ways: the flag form, the env-var form, and a string scan of the shipped binary, which contains **zero** occurrences of `# HELP`, `# TYPE`, `prometheus`, `open-metrics` or any `ant_node_*` metric name. Control: the same scan *does* find `metrics-port` and its help text, so the binary is not packed and the absence is real.
>
> Two related corrections to the paragraph above, both wrong as written:
> - **"Each node is assigned a `metrics_port` by the daemon" is false at ant-core 0.5.0.** `AddNodeOpts` has no `metrics_port` field, and `NodeConfig` does not return one. That field exists only in ant-ui's `utils/daemon-api.ts`, which is **stale** — see the note in §7.7.
> - **The daemon never enables metrics regardless.** `supervisor.rs` contains no occurrence of the string `metrics`; the spawned command line is `--rewards-address --root-dir --bootstrap… --stop-on-upgrade --evm-network` and nothing else. Passing `ANT_METRICS_PORT` through `AddNodeOpts.env_variables` reaches the process but changes nothing, because the server is not in the build.
>
> **Consequence:** per-node earnings attribution has no available source. Unless Option C below is taken, apply this section's own instruction — take **Option B** and **remove the per-node earnings column from §7.3**, keeping earnings aggregate-only.

**Option C — the node's local `paid_list` database (NEW, untested).** Each running node maintains `<data_dir>/paid_list.mdb`, an LMDB database alongside `chunks.mdb`. On a node minutes old it was already 2.1 MB and growing. The name and placement strongly suggest a per-node record of payments received, which is exactly the per-node attribution Option A was wanted for, and it needs no daemon change. **Risks, which are real:** it is an undocumented internal store, its schema is not a public contract and can change without notice, and reading another process's LMDB while that process holds it open is fragile. Would need a spike to confirm the contents mean what the name implies before any UI is designed around it.

> ⚠ **Still open — narrowed to a product decision between B and C.** The empirical question is settled; what remains is whether per-node attribution is worth taking a dependency on an undocumented internal database. **B** is safe, aggregate-only, and costs the §7.3 column. **C** preserves the column at the price of coupling to ant-node internals. A useful middle path: ship **B** now so earnings work at all, and treat **C** as a spike that can upgrade the display later without changing the data model.

## 8. Discovery Layer

This section defines how AntTorrent enables users — including those who did not pin the file — to discover whether a torrent is available on Autonomi, find its content address, and retrieve it. The discovery layer has three components for the POC. EBR (the fourth component) is deferred to post-POC — x0x gossip and chain traversal cover all POC user stories with acceptable performance.

### 8.0 Discovery foundation — per-publisher pointers (v1.2, 2026-11-01)

> ⛔ **Resolved (2026-11-01, owner decision). Discovery is built on Autonomi's native pointers, one per publisher. EBR is removed from the plan.** Native pointers arrived in ant-cli 0.3.9 / ant-core 0.11.0 (2026-10-01; ADR-0016 in `ant-node`), with ownership transfer in 0.3.11 (ADR-0018). The EBR design in §8.2–8.5 existed only to *emulate* a mutable pointer on an immutable network; it is superseded and kept in the archive for reference only. **This section governs wherever older text in §4.2, §6 or §8 disagrees.** Do not build `ebr_ops.rs`.

**What a pointer is** (ADR-0016/0018 and the ant-client changelog, read 2026-11-01). A 5,303-byte record: the owner's ML-DSA-65 public key, a `u64` counter, and a target (a chunk, or another pointer). Its address derives from the owner key and never changes. Every state is paid (one quote per state, priced like a chunk); reads are free, and a read needs two peers of the close group to agree. A higher counter wins. The owner key is a 32-byte seed: lose it and the pointer can never be updated, leak it and there is no rotation or recovery. A *transfer* signs a final state at counter `u64::MAX` and is irreversible. ant-core has an external-payer path — `pointer_sign_create` / `pointer_sign_update`, `prepare_pointer_payment`, `pointer_put_paid` — which fits the split payment flow in §2.5 unchanged. Both ADRs are still *Proposed*, and pointer read/write quorum bugs were fixed in 0.3.10 and 0.3.11: re-read the changelog on every ant-core bump.

**The design.**
1. **One feed per publisher.** Each user who publishes owns one *publisher pointer*. Its target is their most recent pin certificate (§4.2), and each certificate's `prev` is that same user's previous certificate. A feed is a linear, single-writer chain: there is no community chain, no community tip, no merge certificate, and no fork to heal (the chain-healing part of §8.5 and fork handling in §8.6 no longer apply).
2. **The pointer authenticates the feed.** Certificates hang off the signed pointer head by content-addressed `prev` links, so the head covers every certificate behind it ("sign the head, not the content"). A reader enters a feed through its pointer. A certificate met out of context (an address in gossip, say) is trusted only once it is found reachable from its publisher's head.
3. **Publisher key.** Never the wallet key. On the user's first publish, derive the 32-byte seed as `HKDF-SHA256(ikm = EIP-191 personal_sign over a fixed message, info = 'anttorrent:publisher-key:v1')` and cache it locally. The same wallet then re-derives the same feed on any device (the chainmark idea in §8.11). The fixed message must name AntTorrent and tell the user never to sign it anywhere else: whoever holds that signature holds the publisher key. Record the resulting pointer address in useAutonomiStore, so a re-derivation that yields a different address is detected instead of silently starting a second feed. ⚠ Determinism is open — see below.
4. **Publish order** (extends §3.5 and the beacon rule): content → beacon → certificate → pointer state (created at counter 0 on the first publish, then one past the served counter). Each step only after the one before it has stored. The content address is known at prepare time (verified 2026-09-27), so the certificate bytes and the pointer state can be quoted before payment; whether their quotes can join the content's wave-batch `payForQuotes` call is **unverified** — confirm in Phase 9b, as §4.4 did for the beacon.
5. **Discovery.** x0x gossip announces `{publisher, cert, infohash, name}`. Each client persists the set of publisher pointers it has seen, reads each on startup (one free GET apiece) and walks new certificates back to the first one already cached. The beacon (§4.3) is unchanged.
6. **Never a shared pointer key; never transfer.** A pointer whose key ships in the binary or can be derived by anyone — a "community tip", a per-infohash register — can be finalised by anyone with a transfer at `u64::MAX`: a permanent hijack that nothing can undo. AntTorrent never creates such a pointer and never calls `pointer_transfer`.
7. **Reputation is per publisher pointer**, not per wallet address (§8.9).

**Trade-offs, accepted with the decision.**
- **No permanent global entry point.** A fresh install with no gossip peers knows no publishers. The POC was already here — the EBR community tip was post-POC and BEP 44 is expected to be unavailable (§9.5) — and §8.10's empty state covers it. Post-POC options: ship a non-authoritative seed list of publisher pointers with the app, or design a global registry later.
- **No direct infohash → address lookup.** The post-POC per-infohash register has no safe pointer equivalent (an open-write pointer is hijackable, point 6). Resolution is beacon → cache of known feeds → gossip; user stories 4–5 stay PARTIAL, as before.
- **Cost.** Each publish adds one paid pointer state (about one chunk). EBR would have cost 65 chunks per write.
- **Key loss or compromise is permanent.** On loss, start a new feed; the old one stays readable. On compromise, the attacker can repoint or finalise that feed, and readers' reputation for it must be reset.
- **A young primitive.** Shipped October 2026, ADRs still Proposed.

> ⛔ **Resolved (2026-11-01, owner decision) — the five safeguards below are adopted as written and are mandatory in Phase 9b.** The publisher key may be derived from a wallet signature only when the enrolment double-sign matches and the signature recovers to the connected wallet's address; otherwise the key is a random seed with a mandatory backup. Every user is offered the backup.
>
> **Do our target wallets sign deterministically? — investigated 2026-11-01.** Point 3 needs the same signature for the same message every time. That is a convention of signing libraries (RFC 6979), not a protocol rule: a wallet using a random nonce produces a signature that is just as valid but different every time.
>
> **Findings.**
> - **Deterministic, confirmed from source:** Ledger's Ethereum app signs `personal_sign`, EIP-712 and transactions with `CX_RND_RFC6979` (`src/features/sign_message/ui_common_sign_message.c`). Trezor's `crypto/ecdsa.c` uses RFC 6979 under `USE_RFC6979`, which defaults to 1. Trust Wallet's wallet-core vendors the same trezor-crypto with the same default. `noble-curves` — the secp256k1 behind viem, ethers v6 and ethereum-cryptography — defaults to `extraEntropy: false`, i.e. pure RFC 6979.
> - **Deterministic, confirmed by test elsewhere:** MetaMask and Coinbase Wallet (EOA mode) produced byte-identical `personal_sign` signatures in snaha/swarm-id's testing (issue #450, PR #821).
> - **Very likely deterministic, by inheritance (not tested):** wallets built on those libraries, such as Rabby and Rainbow.
> - **Not deterministic — and also not usable:** smart-contract accounts (Safe, ERC-4337 accounts, Coinbase Smart Wallet) return an EIP-1271 signature rather than a plain EOA ECDSA signature, and passkey-backed ones sign through WebAuthn, which is not reproducible. Recovering the signer from such a signature does not give the wallet's address, so they are caught by that check.
> - **Probably not deterministic (general knowledge, not verified here):** MPC / threshold-signing wallets, whose nonces are generated jointly and at random. Historical go-ethereum also used a random k.
> - **Nothing guarantees it stays true.** A wallet update could switch to hedged signatures (`noble-curves` exposes `extraEntropy: true`) without notice.
>
> **Adopted design** (the pattern swarm-id merged on 2026-10-01). Determinism only matters for *re-deriving* the key on a new device or after a reinstall, because the seed is cached locally after the first derivation.
> 1. **Enrol by signing twice.** On the first publish, request the signature twice and compare after normalising `v` (27/28 vs 0/1). Only if they match, derive the key.
> 2. **Check the signer.** Require the signature to recover to the connected wallet's address; this refuses smart-contract and passkey wallets up front with a clear message.
> 3. **Fall back to a random seed.** If either check fails, generate a random seed instead and require an explicit backup/export step before the first publish completes.
> 4. **Back it up either way.** Cache the seed locally and offer the same export for deterministic wallets too, since a future wallet update could break re-derivation.
> 5. **Record the pointer address** in useAutonomiStore, as point 3 already requires.

> ℹ **Wallet-signature dependence after v1.2.** With the per-pin certificate signature dropped (§4.2), this one-time derivation is the **only** wallet signature AntTorrent ever asks for. Everything else the wallet does is pay.

### 8.1 Overview: four-layer discovery

> ℹ **v1.2:** the per-infohash EBR row is dropped, and the append-chain row is now "per-publisher feeds — a chain of certificates per publisher, headed by that publisher's pointer (permanent; one free GET per known publisher in steady state)". Everywhere this section says "chain tip", read "publisher feed heads" (§8.0).

| Layer | Mechanism | Permanence | Speed | Primary role |
|---|---|---|---|---|
| Infohash beacon | Single raw chunk on Autonomi keyed by infohash + marker | Permanent | Fast — 1 chunk probe | Binary yes/no: 'has this infohash ever been pinned?' No address. |
| x0x gossip | Pub/sub topic 'anttorrent.pins' via x0xd daemon | Ephemeral — in-memory while peers online | Instant — push notification | Real-time tip updates; live 'what's being pinned' feed. Redundant with EBR; gracefully absent. |
| Append-chain index | Linked list of pin certificates on Autonomi, tip tracked via community tip EBR register | Permanent — each certificate is an immutable chunk | Slow for full traversal; 1 GET in steady state (frontier cache) | Full metadata: name, size, infohash, content address, timestamp, signer. |

#### Discovery flow for a given infohash

> ℹ **2026-12-29 (§6.0 D4):** this flow runs only when the user asks, and never for a private torrent.

1. Check beacon (1 fast chunk probe). Not present → almost certainly not pinned. Present → proceed.
2. Query x0x gossip peers for the certificate address associated with this infohash. If online peers have seen this pin, they return the certificate_address immediately. Fetch and verify the certificate.
3. If no x0x peers have the certificate address: traverse the chain index from the known tip. Walk backwards until the infohash is found in the chain. Slower but complete and permanent.

In practice, steps 2 and 3 cover the vast majority of cases once the network has any activity. The DHT BEP 44 fallback is for rare bootstrap scenarios only.

### 8.2 to 8.6 — EBR and the community chain — SUPERSEDED (v1.2)

> ⛔ **Not built; do not implement.** The EBR primitive (§8.2), its register types (§8.3), `ebr_ops.rs` (§8.4), the security analysis written for them (§8.5) and the single community append-chain (§8.6) are replaced by §8.0. The original text is in `docs/archive/SPECIFICATION-archive.md`. What carries over:
> - **Content verification is the primary defence** against a publish that points at wrong or malicious content. It is mandatory (§4.3), and done by qBittorrent's recheck (§6.0 R7).
> - **Reputation is per publisher pointer**, as one flag (§6.0 R11).
> - **Feeds cannot fork.** Each is single-writer, so there is no chain healing and no merge certificate.
> - **An app update pointer is out of scope for v1.** If ever built it is a maintainer-owned pointer with an offline key, and must not ship without minisign-verified manifests and an HTTPS fallback.

### 8.7 x0x gossip integration

> ℹ **v1.2:** the payload is `{ publisher: '<pointer_address>', tip: '<cert_address>', infohash, name }` (`signer` is removed — `personal_sign` was dropped, §4.2). A receiver adds `publisher` to its known set and accepts `tip` only once it is reachable from that publisher's pointer head. Where this section says "EBR", read "known publisher pointers".

| Use case | x0x operation | Detail |
|---|---|---|
| Publish new tip on pin | POST /publish, topic: 'anttorrent.pins' | Payload: JSON { tip: '<cert_address>', infohash: '<hex>', name: '<torrent_name>', signer: '<wallet_address>' }. Non-blocking — failure does not affect pin. |
| Subscribe to tip updates | POST /subscribe + SSE /events | On receiving a message, call fetch_certificate(tip). Verify certificate signature. Update localCache and chainTip. Redundant with EBR; x0x is faster (push vs poll). |
| Live pins feed on Discover page | SSE /events filtered to 'anttorrent.pins' | Render incoming pin announcements in real time. Show signer address and trust indicator. |

> ✅ Claude Code — tip: x0x gossip is complementary to EBR, not a replacement. If x0xd is offline, the EBR community tip register provides the same information on the next poll cycle. Never block the discovery flow waiting for a x0x response.

### 8.8 discovery_ops.rs Tauri command specification

> ℹ **v1.2 additions (§8.0):** `derive_publisher_key()` (first-publish wallet signature → seed; returns the pointer address), `update_publisher_pointer(cert_address)` (prepare → external pay → `pointer_put_paid`; creates at counter 0 the first time), `read_publisher(pointer_address)` (`pointer_get` → head certificate address), and `put_beacon` / `check_beacon` (moved from the dropped `ebr_ops.rs`). `traverse_chain` takes a publisher's head. `fetch_certificate` verifies reachability from the head; there is no EIP-191 signature to check (dropped, §4.2), so the "signature invalid" error below does not exist.

| Command | Parameters | Returns | Notes |
|---|---|---|---|
| fetch_certificate | address: String | Result<PinCertificate, String> | Downloads and deserialises a signed pin certificate JSON from Autonomi. Verifies that signature field is a valid EIP-191 signature over the expected message from signer_address. Returns error if signature invalid. |
| traverse_chain | tip_address: String, limit: u32 | Result<Vec<PinCertificate>, String> | Walks chain backwards via prev pointers. Calls fetch_certificate at each step. Stops at already-cached addresses. Returns all new, signature-verified certificates. |

### 8.9 useDiscoveryStore specification

> ℹ **v1.2:** `chainTip` becomes `knownPublishers` (persisted: pointer address → last-seen head); `registerCache` and `readInfohashRegister` are dropped; `syncChain()` reads every known publisher pointer instead of an EBR tip; `signerReputation` is keyed by publisher pointer.

| Property / action | Type | Description |
|---|---|---|
| chainTip | Ref<string> | Address of most recently known pin certificate. Persisted to disk. |
| localCache | SQLite / JSON cache | Union of all known certificates from all sources, keyed by infohash. Fields: infohash, autonomiAddress, name, sizeBytes, pinnedAt, certificateAddress, signerAddress, signatureVerified. |
| beaconCache | Ref<Map<string, BeaconStatus>> | In-memory: infohash → beacon check result. Monotonic (never goes from 'available' back to 'not_pinned'). |
| registerCache | Ref<Map<string, RegisterEntry[]>> | In-memory: infohash → list of valid per-infohash register entries (signed certificate addresses). Monotonic. |
| signerReputation | Ref<Map<string, ReputationEntry>> | Per-signer-address counts: { validPins: number, invalidPins: number, flagged: boolean }. Persisted to disk. |
| recentPins | ComputedRef<PinCertificate[]> | Last 50 localCache entries ordered by pinnedAt descending. |
| syncChain() | async action | Reads EBR tip, calls traverse_chain, inserts new signature-verified certificates into localCache. |
| checkBeacon(infohash) | async action | Calls check_beacon. Updates beaconCache. |
| readInfohashRegister(infohash) | async action | Calls read_infohash_register, fetches and verifies each returned certificate, updates registerCache and localCache. |
| searchByInfohash(infohash) | sync function | Returns CachedPin \| null from localCache. |
| searchByName(query) | sync function | Returns CachedPin[] from localCache matching name LIKE %query%. |
| onGossipMessage(msg) | action | On x0x event: calls fetch_certificate, verifies signature, updates localCache and chainTip. Updates signerReputation. |
| recordVerificationResult(signerAddress, valid) | action | Updates signerReputation for a signer address. If invalid count exceeds threshold (default 3), sets flagged = true. Flagged entries shown with warning in Discover feed. |

### 8.10 Discover page specification

First-user bootstrap: If no x0x peers are available and no local chain tip exists (first-ever AntTorrent user, or fresh install with no cached state), the Discover page shows: 'No community pins discovered yet. Pin a torrent to start the community index.' This is expected behaviour for early adoption. Once the first pin exists and its certificate_address is broadcast via x0x, all subsequent users will find it.

| Zone | Content |
|---|---|
| Search bar (top) | Input accepting torrent name, infohash (40 or 64 char hex), or magnet link. 'Check' triggers: (1) beacon check, (2) per-infohash register read, (3) localCache search. Results shown inline with trust indicators (signature verified badge, signer address, reputation indicator). |
| Live feed (centre) | Scrollable list of recently pinned content from localCache (newest first). Each entry: name, size, pinned date, signer address (abbreviated + reputation badge), Autonomi address (copy), 'Retrieve' button. Real-time x0x updates push new entries to top. |
| Index status (bottom) | Total pins indexed, number of known publishers (v1.2 — was the EBR community tip address), last sync time, x0x status (peer count), 'Sync now' button. If x0xd offline: 'Gossip offline — known publishers still sync' in amber (not an error). |

> ⚠ Open question: x0x sidecar availability: confirm pre-built x0x binaries exist for all target platforms. x0x is now complementary rather than load-bearing for discovery — if binaries are unavailable for a platform, EBR-only mode is acceptable for v1 on that platform.


### 8.11 Post-POC options considered but not in scope for v1

Three mechanisms solve adjacent problems well. None is needed for the POC; they are recorded here so they are not rediscovered from scratch later.

**AntTP — HTTP gateway for streaming and preview.** [`github.com/traktion/AntTP`](https://github.com/traktion/AntTP) is a Rust/Actix HTTP server that serves Autonomi archives as `/{archive_address}/{file_name}` with directory listings, HTTP Range (206) and HEAD support. AntTorrent does **not** need it for core retrieval — the Tauri backend calls `ant-core` directly and has no browser in the retrieval path. Where it becomes interesting is **preview before download**: Range support means a pinned video could be streamed or scrubbed without first fetching the whole object, which is a genuinely compelling feature for a torrent audience evaluating a pin. If adopted later, two constraints apply: run it as a service sidecar on localhost (default port 18888), and pin a release that targets the 2.0 libraries — AntTP's pointer, PNR (pointer name resolution) and bookmark features are 1.0-era and must not be used, and releases through February 2026 targeted 1.0. Media served this way should be remuxed to H.264+AAC MP4 with `-movflags +faststart`, or range-based seeking will not work.

**On-chain calldata index (the "chainmark" pattern).** Documented normatively in `etchit-android/docs/chainmark-format-v1.md`. The insight is that AntTorrent is *already* paying on Arbitrum One, so the chain is already present as a permanent, wallet-scoped, append-only log. Entries are `(content_address, title, timestamp, action)` tuples, AES-GCM encrypted off-chain and written as transaction calldata; readers replay them chronologically. The encryption key is derived from a wallet signature over a fixed message, so any device holding the same wallet re-derives the same key with one signature and no key transfer. Each transaction is sent to a fresh, deterministic, provably-unowned recipient derived as `SHA-256("…/recipient" || nonce)[12:32]`, with the same nonce embedded in the calldata — readers recompute it and **structurally reject** a mismatch before attempting any AEAD operation, filtering junk with no key access at all. That rejection pattern is worth borrowing regardless of whether the index itself is adopted.

For AntTorrent this solves **"my pins, on my other device"** with implementation risk close to zero — no combinadic encoding, no frontier search, no commit markers, no fork resolution. It does **not** replace the community index: the format is strictly per-wallet and clients must not merge across wallets. It also costs one L2 transaction per entry and leaks a transaction-graph fingerprint even though contents are encrypted. The natural fit is as a **durable personal layer** alongside the existing stack — on-chain index for the user's own pin history, x0x for real-time sharing, beacons for fast existence checks, and the certificate chain for the community index.

**ActivityPub — publisher discovery and domain trust (to explore, added 2026-12-11).** Suggested by the author of Pikatto, a web catalogue of torrents on Autonomi, which trusts a torrent by the domain it came from. A publisher would post each publish from a fediverse account, linking the publish and their publisher pointer (§8.0). Following accounts would let a client learn of publishers, and an account at a domain could vouch for a feed, which is the trust Pikatto already uses. It addresses §8.0's main trade-off (a fresh install knows no publishers) and is an alternative to x0x gossip (Phase 9c); Pikatto could read the same posts. Open points: fediverse servers are infrastructure, against the no-central-infrastructure aim, though they are optional and independently run; the feed, not the post, stays the authority, so a post is trusted only once its publish is found in the publisher's feed; and Rust has no settled ActivityPub client. Evaluate alongside x0x before Phase 9c.

## 9. Outstanding Questions

These must be resolved before or during the build phase indicated. Do not make assumptions.

### 9.1 Before Phase 2 (architecture)

> ℹ **The ant-ui part is resolved (owner, 2026-12-29): no permission needed, attribution required (§9.7).** The rest of this question still stands.
>
> ⚠ Open question: Licensing: Confirm GPL-3.0 (VueTorrent) + GPL-3.0 (ant-ui) are compatible for combination as a new distributed application. Confirm ant-client and ant-node binary licences. x0x is dual-licensed MIT/Apache-2.0 — confirm this is compatible with GPL-3.0 combination. Obtain legal sign-off before any public release.

> ℹ Resolved: qBittorrent legal disclaimer pre-acceptance: config key is [LegalNotice] Accepted=true in qBittorrent.ini/conf. Use --profile=<path> flag to keep AntTorrent's qBit config isolated from any existing user installation. Confirmed permitted under qBittorrent's GPL-2.0+ licence. Also resolved: pin qBittorrent to a specific version — check VueTorrent README for compatible API version before Phase 2. (v1.1: the acquisition script does not yet honour this — see the Phase 2 resolved block.)

> ⚠ Open question: Platform priority: Which platform is developed and tested first — Windows, macOS, or Linux? This determines the first sidecar binary set to obtain and test. Recommendation: Windows first. The developer's primary platform is Windows 11, and the target user base (torrent community) is overwhelmingly Windows. Build and validate the POC on Windows. Linux and macOS builds are post-POC.

### 9.2 Before Phase 6 (live Autonomi)

> ℹ **Resolved (v1.0). Test on mainnet.** Autonomi mainnet on Arbitrum One is live and was used successfully for the Phase 1 and Phase 1.5 validations. **The Autonomi alpha test network is no longer available** — it was retired due to low usage, so there is no free end-to-end test environment. All Phase 6–9 testing therefore runs against mainnet with real ANT. This is acceptable: per-chunk storage costs are low, and the artifacts under test (beacons at ~37–49 bytes, certificates at a few hundred bytes, EBR marker chunks at 32 bytes) are the smallest objects the network stores. Budget a small ANT balance for testing and keep the cost-estimate call in the loop so no test upload is unbounded.
>
> ⛔ **Amended (v1.2, 2026-08-31) — a free local environment does exist, and should carry the Phase 6 development loop.** The premise above ("no free end-to-end test environment") conflated the retired *alpha testnet* with the absence of any free option. A **local devnet** is available and this codebase already supports it: `load_devnet_manifest` is a registered Tauri command (`src-tauri/src/lib.rs`), `autonomi_ops.rs` deliberately handles the loopback-QUIC case for "a genuine local Anvil + local ant-node setup", and `src/stores/autonomiSettings.ts` + `src/autonomi/wallet-config.ts` already read devnet overrides. Upstream entry points: `ant dev start --ant-node-dir ../ant-node` (from the **`ant-dev` package in `ant-sdk`**, *not* the direct-network `ant` CLI — two different tools share the name), and `LocalDevnet::start_minimal()` / `LocalDevnet::create_funded_client(...)` in ant-core.
>
> **Revised policy:** the local devnet is the **development loop** for Phase 6 — the ant-core 0.5.x payment path (quoting, Merkle batching, upload finalize) gets its first exercise there, for free, rather than on first contact with real money. **Mainnet remains the acceptance environment**: it is the real network, the artifacts under test are tiny, and Phases 1/1.5 were validated there. Nothing is signed off on devnet alone. Devnet manifest field shapes are flagged **volatile** upstream — fetch the live reference rather than hardcoding them.

> ⚠ Open question: Upload resumption: Confirm with ant-core documentation that partial uploads can be resumed (i.e. chunks already uploaded are not re-uploaded). If not supported in the current SDK version, the interrupted upload UX must show 'retry from scratch' rather than 'resume'.

> ⚠ Open question: Large file ceiling: Is there a practical chunk-count ceiling for Merkle tree payment? What happens when a 100GB torrent folder is uploaded? Define expected duration and any timeout risks.

> ℹ Resolved: chunk_exists equivalent confirmed via manual Phase 1.5 test (June 2026): ant chunk put stores a raw chunk without self-encryption, and BLAKE3(content) matches the network chunk address exactly — validated on mainnet. Existence can be checked via ant-core's chunk lookup without downloading. Retrieval (if ever needed) uses ant chunk get, not the file/DataMap download path.

> ℹ Resolved: CONFIRMED via manual Phase 1.5 test (June 2026): ant chunk put uploads a raw chunk bypassing self-encryption. Tested with a small payload (infohash-sized bytes + marker string) on Autonomi mainnet — the resulting network address exactly equals BLAKE3(raw_payload_bytes), confirming deterministic, locally-computable addressing for raw chunks. The beacon design is validated as-is.

> ⚠ **Open question:** Archive re-upload deduplication (cost). If a user pins a torrent whose files partly overlap content already stored on Autonomi — a re-download, a cross-seeded release, or a second torrent containing the same files — does the quote charge only for genuinely new chunks, or for everything? This determines whether cost estimates for overlapping pins are accurate and whether repeated pinning of similar content is cheap or expensive. Test with a deliberate partial-overlap upload before relying on either behaviour in cost-estimate UI copy.

### 9.3 Before Phase 7 (nodes)

> ℹ **Resolved (v1.1). Ant daemon REST API for node management.** The node lifecycle endpoints **are** exposed on the daemon's REST surface — they are not CLI-only. The full surface is enumerated in §7.7 and implemented, with types, in ant-ui's `utils/daemon-api.ts`; that file is the reference implementation and should be ported. Three corrections came out of reading it, all now folded into §7.7: paths are prefixed `/api/v1/`, `node_id` is a number, and adding a node is separate from starting it. **`GET /nodes/{id}/stats` does not exist and no endpoint returns earnings — see §7.2 and §7.10.**
>
> **Binary name resolved (v1.0):** the binary published in `ant-client` releases and acquired in Phase 2a is **`ant`** (verified: `ant --version` → `ant 0.2.9`). Current docs.autonomi.com additionally refer to a local daemon as `antd`; treat that as a docs-side naming question, not a blocker — AntTorrent bundles and starts `ant` (2026-12-29: on first use, not at launch, §6.0 D3).

> ⚠ Open question: antnode resource requirements: Confirm actual RAM per node instance, disk per node instance, and bandwidth impact at current network version. Used to calibrate the resource warning in AddNodeDialog.

> ⚠ Open question: Wallet disconnect while nodes running: Confirm that nodes continue earning to their original rewards address if the WalletConnect session expires. The wallet address is passed at node start — confirm it is stored by the ant daemon and does not require a live wallet session.

### 9.4 Before Phase 9a — moot (v1.2)

> ℹ Phase 9a is superseded (§8.0), so its four EBR questions need no answer. They are in `docs/archive/SPECIFICATION-archive.md`.

### 9.5 Before Phase 9b (x0x + chain traversal)

> ⚠ Open question: x0x sidecar availability: confirm pre-built x0x binaries exist for all target platforms via github.com/saorsa-labs/x0x/releases. x0x is now complementary (not load-bearing) — if binaries are unavailable for a platform, ship EBR-only discovery for that platform in v1 and add x0x in a subsequent update.

> ℹ **Resolved by design (v1.2):** per-publisher feeds are single-writer and cannot fork (§8.0), so the question below no longer arises. Original text: ~~Chain fork handling: confirm the union-of-all-branches approach is acceptable before implementing traverse_chain. The recommended approach — accept all valid certificates from all forks, follow whichever tip arrived first — means the local cache may contain certificates from both sides of a fork. This is correct behaviour, not a bug.~~

> ℹ **Closed by removal (v1.3, §6.0 R11).** The BEP 44 commands are out of the plan, so the question below no longer needs an answer.

> ℹ **v1.2:** the EBR half of the question below is moot (no per-infohash registers). The half that remains — does qBittorrent expose the v2 hash separately from the v1 infohash for hybrid torrents — still matters for the beacon and the certificate's `infohash_version`, and joins the hybrid-torrent beacon assumption in `docs/PROGRESS.md`.
>
> ⚠ Open question: v2 infohash support in EBR: the per-infohash register seed uses the raw infohash bytes as IKM. For v1 torrents this is 20 bytes; for v2/hybrid it is 32 bytes. Both produce valid HKDF inputs. Confirm that qBittorrent API exposes the v2 content hash separately from the v1 infohash for hybrid torrents, and ensure ebr_ops.rs handles both correctly with the right version flag.

### 9.6 UX decisions (can be deferred to Phase 8)

> ⚠ Open question: Auto-pin option: Should there be a setting to automatically pin all completed downloads to Autonomi without per-torrent confirmation? If so, what cost guardrails apply (maximum spend per auto-pin)?

> ⚠ Open question: Sharing Autonomi addresses: Beyond copy-to-clipboard, should there be a shareable link format? The Autonomi ecosystem may define a canonical address URI scheme — confirm and implement if so.

> ⚠ Open question: Existing qBittorrent users: If a user already has qBittorrent installed, AntTorrent's bundled qBittorrent creates a separate instance with its own download history. Should AntTorrent offer to import an existing qBittorrent profile on first launch? (v1.1: distinct from the *adoption* bug in §6, which is a correctness issue and must be fixed regardless of how this UX question is answered.)

> ℹ **Resolved in v1.3 (§6.0 R6): in v1, in Phase 6.5**, as the share link, and read back by the Add dialog.
>
> ~~⚠ Open question:~~ Augmented magnet links: AntTorrent should output augmented magnet links including an x.as parameter carrying the Autonomi content address (e.g. magnet:?xt=urn:btih:HASH&x.as=AUTONOMI_ADDRESS). This is a low-effort addition to the Autonomi detail tab. Confirm whether to include in v1 or defer.

### 9.7 Licensing — raised Phase 3, resolved 2026-12-29

> ℹ **Resolved — AntTorrent ships under GPL-3.0, and that is accepted.** The base repository chosen in §5.0a, **VueTorrent, is GPL-3.0** (verified against the inherited `LICENSE`; it is GPL, not AGPL). AntTorrent is therefore a derivative work: distributing binaries means distributing the whole combined work under GPL-3.0 and making corresponding source available. This was an implicit consequence of the §5.0a base-repo decision that the spec never stated. The project owner has accepted it — there is no intent to charge for AntTorrent or restrict its use — so this is **settled, not a blocker**. Do not re-raise it, and do not propose a permissive relicence: it is not available.
>
> Obligations that still apply and must not be dropped: retain VueTorrent's copyright notices and the `LICENSE` file, state the licence in release artifacts, and publish corresponding source for any distributed build. Note the in-app "VueTorrent" wordmark is a *branding* question, not a licence one — GPL does not require keeping it, but the copyright notices must stay.

> ℹ **Resolved (owner, 2026-12-29) — no permission is needed from Autonomi for `ant-ui`, as long as it is properly attributed.** It no longer blocks the preview or any other build. The attribution is in `README.md` and `THIRD_PARTY_NOTICES.md`, and the installer ships the notices with `LICENSE`. The copy AntTorrent started from states GPL-3.0 in its README (kept at `legacy/ant-ui/README.md`).
>
> The question as it stood before, kept for context:
>
> ~~⚠ **Open question**~~ **— `ant-ui` ships NO licence file, and the owner's stance does not resolve this one.** The entire Rust backend in `src-tauri/` came from `WithAutonomi/ant-ui`, whose tree has no `LICENSE` or `COPYING` at root (confirmed against the pre-merge branch). Absent an explicit grant, default copyright reserves all rights: willingness to be open-source does not confer redistribution rights over **someone else's** code, and AntTorrent cannot license out what it was never licensed to use.
>
> Two distinct risks: (a) there may be no right to redistribute `src-tauri/` at all; (b) even with a grant, the terms must be **GPL-3.0 compatible** — MIT and Apache-2.0 are, **GPL-2.0-only is not**, and a GPL-2-only backend combined with a GPL-3 frontend cannot be distributed at all.
>
> ~~**2026-12-29 (§6.0 D7): ask now.**~~ (Superseded the same day, above.) The client-only preview is a distributed build and waits on the answer. ant-ui has since gained MIT / Apache-2.0 files, after our fork point (`docs/PROGRESS.md`, 2026-12-10), so a one-line confirmation is what is needed.
>
> ~~**Resolve with WithAutonomi before the first distributed build**~~ (superseded, above) — not before the next phase. It costs an email now and a re-architecture later. Check `Cargo.toml` metadata and the repository's own README/releases first; the absence of a root licence file may simply be an oversight upstream.

## 10. Glossary

| Term | Definition |
|---|---|
| ant | The Autonomi daemon binary from ant-client. Manages node processes and exposes a REST API. Runs as a Tauri sidecar in AntTorrent, started on first use rather than at launch (2026-12-29, §6.0 D3). Source: github.com/WithAutonomi/ant-client |
| ant-client | The Autonomi CLI tool and daemon source repository (github.com/WithAutonomi/ant-client). AntTorrent uses its released binary only. |
| ant-core | The Rust SDK library providing file encryption (self-encryption), chunk storage, and EVM payment. Used directly in autonomi_ops.rs. Part of the ant-client repo. Docs: docs.autonomi.com/developers |
| ant-node | The Autonomi P2P storage node binary (antnode). One or more instances run per user. Managed by the ant daemon, not directly by Tauri. |
| ant-ui | The existing Autonomi desktop GUI app — Tauri 2 + Nuxt 3 + Vue 3 (github.com/WithAutonomi/ant-ui). AntTorrent ports its Tauri shell, Rust backend, and WalletConnect integration into the VueTorrent fork (v0.9: ant-ui is no longer itself forked — see Phase 2). |
| AntTP | Rust/Actix HTTP gateway that serves Autonomi archives over standard HTTP with Range and HEAD support (github.com/traktion/AntTP). Not used in the POC; recorded in §8.11 as the route to streaming preview of pinned media. Its pointer/PNR/bookmark features are 1.0-era and must not be used on 2.0. |
| Chainmark | The on-chain (EVM calldata) index pattern from etch/it, documented in `chainmark-format-v1.md`. A per-wallet, encrypted, append-only log written as Arbitrum transaction calldata. Recorded in §8.11 as a near-zero-risk option for personal pin history. |
| Vuetify 3 | The Material Design component library VueTorrent is built on. All new AntTorrent UI components must use it — there is no Tailwind in this project. |
| ANT token | The EVM token used to pay for Autonomi storage on Arbitrum One. Also earned as rewards by node operators. |
| Append-chain index | (v1.2) The union of all publisher feeds — each a linked list of pin certificates stored permanently on Autonomi, each referencing that publisher's previous certificate via prev, headed by the publisher pointer. There is no single community chain (§8.0). |
| Arbitrum One | The EVM-compatible L2 blockchain used for Autonomi storage payments and node reward disbursement in production. |
| Arbitrum Sepolia | The testnet equivalent of Arbitrum One. Not used by AntTorrent — the Autonomi alpha network was retired, so all testing runs against Autonomi mainnet on Arbitrum One (see §9.2). |
| AppKit (Reown) | The WalletConnect UI toolkit used by ant-ui for wallet connection. Provides the QR modal and wallet session management. |
| Beacon blob | (2026-12-12: a public file, not a raw chunk; §6.0 R0.) A 37–49 byte raw chunk uploaded to Autonomi, keyed by infohash + marker string. Enables fast binary existence checks (1 chunk probe). Does not carry a content address — find that in the cache of known publisher feeds or via gossip (§8.0). |
| Chain tip | (v1.2) The head of one publisher's feed: the certificate their publisher pointer currently targets. |
| Content address | A unique, permanent identifier for data stored on Autonomi, derived from the content itself. Never changes. Used to retrieve files. |
| Content verification | The mandatory process of verifying content retrieved from Autonomi against the known BitTorrent infohash before presenting it to the user. Primary defence against false content address attacks on the per-infohash EBR register. |
| Hybrid manifest | (v1.2; storage changed 2026-12-12, §6.0 R0: a public file, not a raw chunk.) AntTorrent's publish format (§4.1): an ADR-0006 `.ant` manifest stored as one raw chunk, listing each file ≥ 128 MiB as its own public file plus one deterministic tar bundle of the rest. (2026-12-29: it also carries the torrent's metadata and format versions, and a single small file is standalone, §6.0 D1, D2.) Its chunk address is the torrent's published address. |
| Infohash | The canonical identifier for a torrent's content in the BitTorrent protocol. v1: SHA-1 of the info dictionary (20 bytes / 40 hex chars). v2: Merkle root of file data (32 bytes / 64 hex chars). Used as the anchor for beacon blobs and per-infohash EBR registers. |
| Merkle payment | Gas-efficient ant-core payment mode for large uploads: one EVM transaction covers all storage chunks via a Merkle proof. Threshold: 64+ chunks. EBR group writes (exactly 64 markers + 1 commit) always hit this threshold. |
| Pin certificate | (v1.2: unsigned — no `signer_address` or `signature`; it is authenticated by the publisher pointer that heads its feed, and carries a `publisher` field, §4.2/§8.0.) A signed JSON metadata chunk created for every pin and uploaded as a separate standalone chunk AFTER the content upload completes — never bundled into the content directory. Contains infohash, name, size, autonomi_address, prev pointer, timestamp, signer_address, and EIP-191 signature. Forms the links of the append-chain index. There is exactly one certificate per pin. |
| Pointer | (v1.2) Autonomi's native mutable record (ADR-0016): a signed, owner-keyed reference to a chunk or another pointer, at an address derived from the owner key. Every state is paid; reads are free; a transfer is a permanent final state. |
| Publisher pointer | (v1.2) The one pointer each publishing user owns, targeting their latest pin certificate; the head and authenticator of their feed. Its key is derived from a wallet signature, never the wallet key itself (§8.0). |
| Pinia | The Vue 3 state management library. All shared application state lives in Pinia stores. |
| qbittorrent (the sidecar) | The bundled qBittorrent binary, always named `qbittorrent-<target-triple>` in `src-tauri/binaries/` regardless of platform or upstream release filename. Runs as a background process and exposes the qBittorrent Web API at localhost:18080 by default (resolved dynamically — see §6 Phase 2). On Windows this is the GUI build run windowless via `General\StartMinimized=true`; there is no upstream `qbittorrent-nox` for Windows, and earlier revisions of this document used that name incorrectly throughout (see §2.4). |
| Rewards address | The Ethereum wallet address specified when starting an Autonomi node. The network pays ANT token rewards to this address. |
| Sidecar | Tauri's mechanism for bundling and auto-managing external binaries inside the app installer. AntTorrent uses three: qbittorrent, ant daemon, x0xd. Base names are platform-neutral because `externalBin` resolves `binaries/<name>-<target-triple>` from a single entry across all platforms. |
| Signer reputation | (v1.2: keyed by publisher pointer, not wallet address.) Per-wallet-address tracking of valid vs invalid pin certificates in useDiscoveryStore. Certificates from addresses with repeated invalid entries are shown with a warning badge and eventually filtered by default. |
| Split payment flow | ant-ui's payment architecture: the Rust backend encrypts and collects quotes; the frontend passes payment to the user's wallet via WalletConnect for signing. Private keys never enter the app. |
| Tauri | Rust-based framework for building native desktop apps with a web frontend. Produces small, fast, cross-platform installers. |
| VueTorrent | A full-featured qBittorrent WebUI built in Vue 3 + TypeScript (github.com/VueTorrent/VueTorrent). AntTorrent integrates this as the base torrent client interface inside the Tauri shell. |
| WalletConnect | Open protocol for connecting mobile/hardware wallets to desktop apps via QR code. |
| x0x | A post-quantum encrypted gossip pub/sub network for peer-to-peer messaging, built on QUIC with NAT traversal (github.com/saorsa-labs/x0x, MIT/Apache-2.0). Used by AntTorrent as a real-time complement to publisher feeds for pin announcements — optional, not load-bearing. |
| x0xd | The x0x daemon process (from github.com/saorsa-labs/x0x). Runs as an optional Tauri sidecar in AntTorrent. Binds to a dynamically assigned port written to an api.port file in the platform data directory on first start. Exposes a local REST/SSE API used by x0x_ops.rs. |

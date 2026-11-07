# AntTorrent — Product Specification

**Version 1.2** · BitTorrent client with permanent Autonomi archival, node-based earnings, and decentralised discovery through per-publisher feeds.

| Field | Value |
|---|---|
| Version | **1.2 (2026-11-01)** — Discovery is re-based on Autonomi's native **pointers** (owner decision): one pointer per publisher heads that publisher's certificate chain, and the EBR layer, the community tip, the community chain and merge certificates are removed from the plan. See **§8.0**, which governs wherever older text in §8 disagrees. (The v1.2 label on the 2026-08-31 testing amendment in §9.2 predates this revision and belongs to it.) **Previously 1.1** — Reconciliation pass against the actual Phase 2a/2b codebase. Corrections, all evidenced in the repo: the `qbittorrent-nox` name is replaced by "the qBittorrent sidecar" throughout, with the bundled sidecar base name fixed at `qbittorrent` (no upstream nox build exists for Windows, and the base name must stay platform-neutral or `externalBin` breaks). §9.3's ant daemon node-endpoint question is **resolved** — the REST surface exists and is already implemented in ant-ui's `utils/daemon-api.ts`; §7.7's command table is rewritten to match it. A new **resolved** note records that the daemon exposes **no earnings data at all**, which makes the earnings source an open product decision (§7.10). §2.2 vs §5.3 contradiction over `node_ops.rs` resolved in favour of "port and extend" — ant-ui already ships a complete node implementation. §4.6's `/v1/files/cost` REST reference removed; cost estimation is SDK-side. §5.0a gains a product-identity/updater migration step. New open questions raised but deliberately **not** answered: beacon payment batching (§4.4), BEP 44 availability (§9.5), and the 18080 migration path plus the foreign-qBittorrent adoption bug it exposes (§6). |
| Status | Development-ready. Phases 1, 1.5, 2a, 2b complete. |
| Prepared | 17 June 2026 · v0.9 revision 7 July 2026 · v1.0 revision 25 July 2026 · v1.1 revision 25 July 2026 · **v1.2 revision 1 November 2026** |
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
> **NEXT ACTION:** finish **Phase 6**.
> 1. ~~Bump to the current Autonomi stack (**ant-core 0.14.0 / ant-cli 0.3.12 / ant-node 0.23.1**).~~ **DONE 2026-11-01** — devnet suite re-run green on 0.14, every figure identical to 0.10 (see `docs/PROGRESS.md`).
> 2. ~~Implement the **hybrid manifest** publish format and the cheaper-payment-mode rule (§4.1) on devnet.~~ **DONE 2026-11-01** — devnet suite green on 10 and 25 nodes (see `docs/PROGRESS.md`).
> 3. ~~Bump to ant-core 0.15.0 / ant-cli 0.3.13 / ant-node 0.24.0; dual beacons for hybrid torrents (§4.3); qBittorrent libtorrent 2.0 build; resumable storing after payment; publish through the real dialog on devnet.~~ **DONE 2026-11-07** (see `docs/PROGRESS.md`).
> 4. Multi-batch Merkle (>256 chunks) on the 25-node devnet — the `multibatch` suite case; never yet run.
> 5. Mainnet acceptance through the real Publish dialog with the owner's phone wallet. Read the §3.5 resolved block first — the owner's 2026-09-27 decision that AntTorrent only publishes (public), with no private upload.
>
> **Blocking decisions raised by the v1.1 reconciliation — resolve these before the phase named:**
> | Decision | §  | Needed before |
> |---|---|---|
> | Earnings data source — **metrics port ELIMINATED** (compiled out of ant-node 0.17.1); now B (on-chain delta, aggregate only) vs C (node's local `paid_list.mdb`, per-node but undocumented) | §7.10 | Phase 7 briefing |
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
- Section 8 — Discovery layer: per-publisher pointer feeds (§8.0, governing), x0x gossip, infohash beacon, certificate design, attack resilience. The EBR design (§8.2–8.5) is superseded and kept for reference only; adjacent options recorded in §8.11.
- Section 9 — Outstanding questions: decisions needed before or during build
- Section 10 — Glossary: definitions for all technical terms

> ⛔ **Claude Code — important.** `⚠ Open question` callouts are unresolved decisions. Do not make assumptions about them — surface them to the project owner before proceeding past the phase where they appear. `ℹ Resolved` callouts record decisions already settled empirically; treat them as fact and do not re-litigate them.

> ✅ **Claude Code — tip.** `✅` callouts are specific guidance for AI-assisted development — read them before starting the relevant task.

## 1. Vision and Purpose

### 1.1 The product

AntTorrent is a desktop BitTorrent client with three capabilities layered on top of familiar torrent functionality:
- Permanent archival — the ability to pin any completed download to the Autonomi decentralised storage network, where it will exist permanently, content-addressed, and retrievable by anyone with the address.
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

> ℹ Note (v1.2): the per-infohash EBR register these stories leaned on is dropped (§8.0). Story 4's "reads the per-infohash register" now reads "looks the infohash up in the cache of known publisher feeds"; resolution is beacon → known feeds → x0x gossip. The note below still holds: stories 4 and 5 are PARTIAL, and a publisher the user has never heard of cannot be found without gossip.
>
> ℹ Note (v0.9): POC scope: until Phase 9a (per-infohash EBR register) ships, third-party address resolution relies on x0x gossip (requires online peers) or full chain traversal (O(n) walk). The beacon gives a fast, reliable yes/no but never carries an address. The last two user stories above are therefore PARTIAL in the POC — set expectations accordingly in UI copy and testing.

## 2. Technical Architecture

### 2.1 One app, three engines, one communications layer

AntTorrent is a single native desktop application distributed as a standard installer (.exe / .dmg / .AppImage). The user installs one thing and sees one application. Internally it manages four background processes — three core engines on which the app depends, and one communications sidecar that enhances discovery but degrades gracefully if unavailable:

| Binary | Role | How managed | Required? |
|---|---|---|---|
| qBittorrent (bundled as `qbittorrent`) | BitTorrent client. Handles all P2P downloading, seeding, tracker communication. Run windowless via `General\StartMinimized=true`, not via a headless build — see the naming note below. | Tauri sidecar — auto-started on app launch, killed on quit | Core — app cannot function without it |
| ant (from ant-client) | Manages Autonomi network connectivity, node process lifecycle, exposes REST API on localhost for node ops. | Tauri sidecar — auto-started on app launch, killed on quit | Core — upload and nodes require it |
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

All three are started from lib.rs on app launch. qBittorrent and ant are killed on app quit; x0xd is also killed on quit. qBittorrent requires a config file pre-written on first launch to accept its legal disclaimer before the process starts. x0xd creates its own data directory on first launch; lib.rs reads api.port and api-token from that directory to authenticate Rust-side requests.

> ℹ **Resolved (v1.1). The torrent sidecar is named `qbittorrent`, not `qbittorrent-nox`.** Earlier revisions called it `qbittorrent-nox` throughout. That name is wrong on two counts and has been removed from this document. (1) There is no upstream `qbittorrent-nox` build for Windows — the Windows release is the GUI build, `qbittorrent.exe`, made windowless by `General\StartMinimized=true` in the pre-written config (verified in Phase 2a by the absence of a `MainWindowTitle` on the running process). (2) The Tauri sidecar base name must be platform-neutral, because `externalBin` resolves `binaries/<name>-<target-triple>` from a single entry across all platforms. The bundled name is therefore `qbittorrent` on every platform, whatever the upstream release filename happens to be, and the download scripts rename to it. Where a genuinely headless build is used (Linux/macOS, once acquisition is resolved), it is still bundled as `qbittorrent`.

Build-order note (v0.9): x0xd remains an optional sidecar in the final architecture as described above, but it is bundled and wired in Phase 9b — not Phase 2. The POC ships with two sidecars (qbittorrent and ant); nothing in the POC depends on x0xd.

> ✅ Claude Code — tip: When implementing sidecar management in lib.rs, model the qBittorrent sidecar identically to how ant-ui manages the ant sidecar. For x0xd, follow the same pattern. All three sidecars should be managed consistently: start on launch, kill on quit, log stderr, handle crash restart with backoff.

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
| DHT tip bootstrap (last resort) | invoke('get_dht_tip') | discovery_ops.rs → qBittorrent BEP 44 DHT API | Secondary fallback only — used if no known publishers and no x0x peers on a fresh install. **⚠ May not be implementable at all — see §9.5.** |
| Get x0x network status | invoke('get_x0x_status') | x0x_ops.rs → x0xd GET /health | { running: bool, peer_count: u32 } — shown in Discover page status zone |

## 3. User Experience

### 3.1 Design principle

AntTorrent must pass the qBittorrent user test: open it, feel at home. Every torrent workflow behaves identically to vanilla qBittorrent. Autonomi features are additive and never interrupt or complicate the torrent experience.

### 3.2 Application layout

Standard four-zone torrent client layout:
- Toolbar — top. Standard torrent actions (Add, Magnet, Resume, Pause, Delete) on the left. Wallet status and node earnings indicator on the far right.
- Sidebar — left. Standard filter categories (Status, Categories, Tags, Trackers) plus a new 'Autonomi' section below them.
- Transfers list — centre. The main table. One new column: 'Autonomi'.
- Detail panels — bottom, shown when a torrent is selected. Standard tabs (General, Trackers, Peers, Content, Speed) plus a new 'Autonomi' tab for pinned torrents and torrents with confirmed beacon availability.
- Top-level navigation — tabs or icons for: Transfers (default), Nodes, Discover.
- Status bar — bottom. Standard stats plus a right-aligned note showing pinned file count.

### 3.3 Autonomi additions — complete list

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

When a completed torrent in the transfers list has beacon status 'available', the Autonomi column shows a 'Retrieve from Autonomi' button. This flow defines what happens when the user clicks it.
1. A completed torrent shows 'Available on Autonomi' in the Autonomi column (beacon check confirmed). User clicks the 'Retrieve from Autonomi' button.
2. App queries x0x gossip peers for the certificate_address associated with this infohash. Brief 'Searching…' spinner shown.
3. If found via gossip: fetch the certificate from Autonomi, extract the autonomi_address field (the pinned content address).
4. If not found via gossip: traverse the chain from the locally cached tip, walking backwards until the infohash is found. Show 'Searching permanent index…' progress indicator. If no tip is cached, show 'No community pins found for this torrent' and stop.
5. Call ant-core download with the resolved autonomi_address. Save content to the qBittorrent default download directory. Show a download progress indicator.
6. Verify downloaded content against the torrent infohash (mandatory — see Section 4.3). If verification fails: show error 'Retrieved content does not match the expected torrent. This may indicate a malicious pin. Content has been discarded.' Log the certificate_address as suspect in useDiscoveryStore.signerReputation.
7. If verification passes: show the torrent in the transfers list with a teal 'Retrieved from Autonomi' badge. The file is saved to the download directory. The transfer is treated as complete — no qBit seeder involvement.

Background beacon checking schedule: beacons are checked automatically (1) when a torrent completes downloading, and (2) on app startup for all completed torrents not already pinned or retrieved, rate-limited to 1 check per second. Results are cached in useDiscoveryStore.beaconCache — a beacon confirmed as 'available' is never rechecked (monotonic).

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
| signer_address | string | The Ethereum wallet address (checksummed, EIP-55) of the user who created this pin. Used for reputation tracking and attack detection. Derived from the connected wallet — never self-reported by the client; the WalletConnect session provides it. |
| signature | string | Hex-encoded EIP-191 personal_sign signature over SHA-256(schema + infohash + autonomi_address + pinned_at), signed by the wallet at signer_address. Populated at certificate construction time (post-upload) via WalletConnect personal_sign, then the signed certificate is uploaded as a separate standalone chunk. See Section 4.2 signing flow. |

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

> ⛔ **Resolved (2026-11-01, owner decision) — certificates carry no wallet signature. The per-pin `personal_sign` is dropped.** The publisher pointer authenticates the whole feed (§8.0): its signed head covers every certificate behind it through content-addressed `prev` links, so a per-certificate EIP-191 signature adds nothing to integrity. **The certificate fields `signer_address` and `signature` are removed** (the table above is superseded on those two rows), and `publisher` takes over attribution. The signing flow below is **void**: after the content stores, build the certificate, `chunk_put` it, then update the publisher pointer to it. A publish therefore asks the wallet only to *pay*, never to sign a certificate; the one wallet signature left in the system is the one-time publisher-key derivation in §8.0. What is given up: a lone certificate can no longer be attributed to a wallet without going through its feed — accepted, as readers must enter through the feed anyway (§8.0 point 2). This overrides the "do not deviate" certificate rule's signing step in CLAUDE.md; the rest of that rule stands — one standalone certificate chunk per pin, uploaded only after the content.
>
> Original flow, superseded:

Signed certificates enable reputation tracking and attack detection. Because the Autonomi address is unknown before upload, signing occurs in two steps:
1. Upload the main content (directory or file) and beacon blob via dir_upload_public. Record the returned content_address.
2. Populate autonomi_address with the returned address. Construct the message to sign: SHA-256(schema + infohash + autonomi_address + pinned_at).
3. Call WalletConnect personal_sign to sign the message. The user approves this on their phone alongside the payment approval — it can be presented as a single 'Confirm pin' action from the user's perspective.
4. Upload the signed certificate as a standalone small chunk (client.chunk_put). Store its address in useAutonomiStore alongside the content address.
5. The per-infohash EBR register entry and community tip EBR write reference the signed certificate address. There is exactly ONE certificate per pin — the signed post-upload chunk. Nothing is ever bundled into the content directory (v0.9: the residual two-certificate wording is removed; it contradicted the Certificate placement rule above).

> ✅ Claude Code — tip: The two-step signing flow adds one small extra chunk upload after the main upload completes. This is a few bytes and costs negligibly. It must not be bundled into the main Merkle batch because the Autonomi address is not known until after the batch completes. Treat it as a post-upload finalisation step — if it fails, retry silently; the pin is still successful, only the index entry is unsigned.

### 4.3 The infohash beacon blob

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

Verification approach by torrent type:
- v2 / hybrid torrents: verify the Merkle root of retrieved file data against the v2 content hash. Fast and exact.
- v1 torrents — small files (under 100MB): verify all piece hashes against the infohash info dictionary. Full verification before presenting to user.
- v1 torrents — large files (100MB+): verify first piece, last piece, and a random 10% sample of pieces. Mark as 'partially verified' and continue full verification in background. If background verification fails, show a warning and quarantine the content.

The infohash info dictionary (piece hashes) is available from the qBittorrent API for any torrent the user has loaded. AntTorrent always has this data available for torrents in its transfers list.

Implementation note (v0.9): v1 piece verification is more than a per-file hash compare. Pieces are SHA-1 hashes over the CONCATENATED byte stream of all files in torrent order, and pieces span file boundaries. The verifier must reassemble that stream using the file list, piece length, and piece hashes (qBittorrent API: torrents/files, torrents/properties, torrents/pieceHashes) before hashing. Budget for this when implementing verify_content and testing it in Phase 8.

#### Caveat: v1 infohash and piece size

BitTorrent v1 infohashes are derived from the torrent's info dictionary, which includes piece size. Two .torrent files for the same underlying files but with different piece sizes have different v1 infohashes and will therefore produce different beacons. In practice, popular content has one dominant piece structure that circulates widely; the beacon approach serves the common case well. For v2/hybrid torrents, the content hash is derived from file data directly and is unaffected by piece size — beacons are fully canonical for v2.

### 4.4 Payment consolidation

> ℹ **v1.2:** the certificate needs no `personal_sign` any more (§4.2), so the "sign certificate" confirmation below is gone. From Phase 9b a publish pays for content, beacon, certificate chunk and one pointer state; whether the last two can share the content's wave-batch transaction is unverified (§8.0 point 4). The "may ask you to confirm more than once" copy stays correct either way.

The main content and beacon blob are covered by a single EVM payment interaction (one WalletConnect approval). The pin certificate cannot join that batch: its address depends on content_address, so it necessarily settles as a second, very small transaction — and its signature requires a personal_sign approval. The user therefore sees up to three phone confirmations per pin (pay upload → sign certificate → pay certificate chunk). UX copy must NOT promise a single approval; present it as one 'Confirm pin' action that may ask the wallet to confirm more than once:
- The pin certificate is uploaded as a separate chunk_put call AFTER dir_upload_public completes. It is a tiny post-upload step (milliseconds). Payment for the certificate chunk is a separate small transaction from the main Merkle batch. At certificate size (~500 bytes) this cost is negligible.
- The beacon blob is a single raw chunk appended to the same upload batch. At 37–49 bytes it produces exactly one chunk, added to the Merkle tree at negligible cost.
- The user sees one cost estimate covering all artifacts. The beacon is an invisible implementation detail; the certificate entails the additional wallet confirmations described above.

> ℹ **Resolved (2026-09-27, from the ant-core 0.10 API).** ant-core has **no public way to add an arbitrary chunk to a file's payment batch** — the public DataMap is bundled internally (`spill.push`), but nothing else can be. The beacon is therefore quoted on its own with `Client::prepare_chunk_payment` and paid through the external signer like any wave-batch quote. In practice: for a **wave-batch** publish (fewer than 64 chunks, ≲16 MB) the beacon's quotes are paid in the **same** `payForQuotes` call as the content — one approval; for a **Merkle** publish the content needs one `payForMerkleTree` per ~1 GiB batch plus one `payForQuotes` for the beacon. A token-allowance approval may precede either. The confirm dialog therefore says the wallet "may ask you to confirm more than once" and never promises a number. The beacon is stored only after the content finalises. Verified 2026-09-27: a mainnet prepare of a folder whose beacon already existed returned zero beacon payments (`prepare_chunk_payment` → `None`).
>
> ~~⚠ **Open question (v1.1) — the beacon may not actually share the content upload's payment batch.**~~ This section, and §3.5 step 8, both assume the beacon chunk rides along in the same Merkle batch as the content and therefore costs one EVM approval between them. That assumption has not been verified against ant-core and looks doubtful: `dir_upload_public` / `file_upload` take a path, and there is no documented call that commits a directory upload *and* an arbitrary raw `chunk_put` under a single payment. Phase 6's own brief hedges by saying "implement this as a direct `chunk_put`" — which is a second operation, and for uploads below the Merkle threshold plausibly a second transaction. **Confirm against ant-core before writing any pin-flow cost or approval copy.** If the beacon does settle separately, the worst case is four wallet confirmations per pin (content → beacon → certificate signature → certificate chunk), not the three §4.4 currently describes, and the UX copy in §3.5 and §4.6 must be written to that number. If ant-core does expose a way to combine them — an explicit batch or quote-merging API — record it here and keep the three-confirmation flow.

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

### 5.0a Repository re-parenting — REQUIRED before Phase 3

> ⛔ **Claude Code — important. Read before touching any code.** The repository you are working in is a fork of **ant-ui**. From this revision onward the base repository is **VueTorrent**, with ant-ui's `src-tauri/` ported into it. Nothing built so far is wasted, but the project must be re-parented before Phase 2c. Do not skip this and do not attempt to graft VueTorrent's Vite SPA into a Nuxt project — that is the dead end this step exists to avoid.

**Why.** VueTorrent is a Vite + Vue 3 + Vuetify 3 single-page application on its own toolchain. ant-ui is a Nuxt application. The frontend that ships in AntTorrent is VueTorrent's; ant-ui contributes only its Rust backend and wallet/payment utilities. Making VueTorrent the base repository and porting `src-tauri/` onto it is far cleaner than the reverse.

**What carries over unchanged.** This is the same `src-tauri/`, simply re-parented — the Rust work from Phases 2a and 2b is preserved:

- `src-tauri/src/sidecar.rs` — shared binary discovery, detached spawn, kill-by-PID, PID-file helpers
- `src-tauri/src/qbit_ops.rs` — port resolution, profile/config writing, `ensure_qbittorrent_running`, `get_qbit_port`, `get_qbit_credentials`, `stop_qbittorrent`
- `src-tauri/src/config.rs` — including the `qbit_webui_port` and `qbit_webui_password` fields
- `src-tauri/src/lib.rs` — command registration and the `RunEvent::Exit` hook
- `src-tauri/tauri.conf.json` — `externalBin` entries
- `src-tauri/binaries/` — all three acquired binaries
- `scripts/download-sidecar*.ps1` / `.sh` — including the UTF-8 BOM fix for Windows PowerShell 5.1

**What is discarded and rebuilt.** These were written against ant-ui's Nuxt frontend, which is not used:

- `stores/sidecars.ts` — rebuild as a Vuetify/Pinia store inside VueTorrent's `src/stores/` in Phase 3
- the `app.vue` sidecar wiring — rebuild against VueTorrent's root component in Phase 3

**Migration procedure.**

0. **Commit the Phase 2a/2b work in the ant-ui fork first.** As of the v1.1 reconciliation it was entirely uncommitted — `qbit_ops.rs`, `sidecar.rs`, `stores/sidecars.ts` and the three new download scripts were untracked, with `lib.rs`, `config.rs`, `tauri.conf.json` and `app.vue` unstaged. Step 2 copies from that tree; copy from a commit, not from a dirty working directory.
1. Fork `https://github.com/VueTorrent/VueTorrent` and clone it as the new project root.
2. Copy the preserved `src-tauri/` directory and `scripts/` directory across wholesale.
3. Copy ant-ui's `utils/payment.ts`, `utils/wallet-config.ts` and contract ABI assets into the VueTorrent tree (these are framework-agnostic TypeScript — they do not depend on Nuxt).
4. Add Tauri's dev dependencies to VueTorrent's `package.json`; keep VueTorrent's existing Vite toolchain intact.
5. Set `base: './'` in `vite.config.ts` and point `frontendDist` in `tauri.conf.json` at VueTorrent's `dist/` output.
6. **Re-identify the application.** The ported `tauri.conf.json` carries ant-ui's identity wholesale and must not ship as-is: `productName` is `Autonomi`, `identifier` is `com.autonomi.ant-gui`, the window title is `Autonomi`, and — most importantly — the updater `endpoints` array points at `https://github.com/WithAutonomi/ant-ui/releases/latest/download/latest.json` with ant-ui's minisign `pubkey`. Left unchanged, a shipped AntTorrent build would auto-update itself into ant-ui. Change all four, and generate AntTorrent's own minisign keypair for the updater (store the private key alongside the future `HARDCODED_APP_SECRET_32_BYTES` — see §9.4).
7. **Re-verify in the new repository before declaring the migration complete — asserting identity, not reachability.**
>
> ⛔ **Claude Code — do not substitute the older four-line criteria here.** Phase 2b's original wording ("both sidecars start, the WebUI answers on the resolved port, clean quit kills qBittorrent while `ant` survives, force-kill + relaunch adopts the orphan by PID") **passes in all three of the failure modes Phase 2c found** — see the `⛔` block in §6. Every one of them left the app starting and appearing healthy. "Something answered on this port" and "a process with that PID is alive" are never evidence of *whose* process it is. The criteria below replace them; each names the regression it exists to catch.
>
> Establish the baseline first: before launching AntTorrent, confirm **no** qBittorrent process is running, and note the `ant` daemon's PID if one is already up (it legitimately survives across runs).
>
> | # | Criterion | Assert (identity) | Catches |
> |---|---|---|---|
> | 7.1 | Both sidecars start | A qBittorrent process exists that did **not** exist at baseline, its PID matches the recorded PID file, and `is_pid_running(pid, "qbittorrent")` confirms the image name — not merely that the PID is alive. Same for `ant`. | PID recycling; a foreign process inheriting a stale PID file |
> | 7.2 | The WebUI we talk to is **ours** | `invoke('get_qbit_port')` returns *P*; `POST /api/v2/auth/login` on *P* with the plaintext from `get_qbit_credentials` returns **204 with a `SID` cookie**. A 200 from `/api/v2/app/version` is explicitly **not** sufficient and must not be accepted as the check. | Driving the user's qBittorrent while babysitting a second, useless process |
> | 7.3 | The port genuinely **moves** when the first candidate is taken | With a *foreign* qBittorrent (its own profile, its own credentials) bound to `0.0.0.0:18080` **before** AntTorrent launches: the resolved port is **not** 18080, our ini's `WebUI\Port` matches the resolved fallback, and our instance's WebUI answers there. | `resolve_free_port` trusting `TcpListener::bind` — Rust sets no `SO_EXCLUSIVEADDRUSE`, so binding `127.0.0.1:P` **succeeds** while another process serves `0.0.0.0:P`. The observed failure was a spawned qBittorrent with no WebUI at all |
> | 7.4 | The foreign instance is neither adopted nor killed | Same setup as 7.3: its PID never appears in our PID file, and after a **clean quit of AntTorrent it is still running**. | Terminating an unrelated application's session on quit |
> | 7.5 | Clean quit | Our recorded qBittorrent PID is gone (verified by PID + image, not by "the port stopped answering"); the `ant` PID from 7.1 is **still alive** — deliberate, nodes keep earning. | A dead port read as a dead process; "fixing" the deliberate asymmetry |
> | 7.6 | Force-kill + relaunch adopts **our** orphan | Kill AntTorrent (not qBittorrent). Record the orphan's PID. After relaunch, the adopted PID **equals that recorded PID**, and 7.2's authenticated probe against it still succeeds. | Adopting *something* rather than *ours* |
> | 7.7 | A stale PID file is not honoured blindly | Point the PID file at a live non-qBittorrent process. Assert AntTorrent neither adopts nor kills it, and starts its own instance instead. | The PID-recycling path in `is_pid_running` |
> | 7.8 | Windowless operation survives the port | No window appears and `MainWindowTitle` is **empty** — note a *minimized* window still reports a title, so an absent-title check alone proves nothing (this is how the original verification was unsound). A tray icon is expected and accepted (§6). | `StartUpWindowState` / `CheckForUpdates` regressions after the ini rewrite |
> | 7.9 | Versions are read from the **running processes** | Confirm the `ant` daemon and qBittorrent versions from the live processes, never from the files in `src-tauri/binaries/`. | The mtime trap — cargo skips re-staging a newer binary, so `binaries/` and what actually runs can disagree (§6) |
>
> 7.3, 7.4 and 7.6 require a second, deliberately foreign qBittorrent; run them, do not reason about them. All three of Phase 2c's bugs were found by running the scenario and would have survived a code read.
>
> > ℹ **Resolved (v1.1) — sidecar STARTUP moves into Rust's `setup()` hook; it is no longer the frontend's job.** Running step 7 immediately exposed that the re-parented app started **no sidecars at all**: `ensure_qbittorrent_running` and `ensure_daemon_running` were only registered as `invoke` handlers, and their sole caller was `stores/sidecars.ts` via `app.vue` — the exact wiring this section discards and defers to Phase 3. Shutdown, meanwhile, has always lived in Rust's `RunEvent::Exit`. The re-parented app could therefore **kill a qBittorrent it never started**, and the asymmetry was invisible for as long as the Nuxt frontend existed.
> >
> > This is an ordering defect in §5.0a itself: steps 1–6 delete the trigger for the very thing step 7 verifies. The owner's resolution is to make the lifecycle symmetric — both sidecars are now spawned from `setup()` (`tauri::async_runtime::spawn`, not awaited, so a slow port probe cannot stall window creation). Sidecars become app-lifecycle-owned and independent of whichever frontend is mounted. **Phase 3 must therefore NOT reintroduce a frontend-driven start**; the rebuilt store consumes `get_qbit_port` / `get_qbit_credentials` and reports status, nothing more.
>
> > ℹ **Step 7 PASSED, August 2026, all nine criteria, on the re-parented tree.** Evidence, in the order run: qBittorrent spawned at a PID absent from the baseline with the PID file agreeing and the image name confirmed (7.1); `POST /api/v2/auth/login` → **204 + `QBT_SID_18080`** with the stored password, **401** with a wrong one (7.2); with a foreign qBittorrent holding `:::18080` first, AntTorrent resolved to **18081**, wrote that port into its own ini, and authenticated there (7.3) while the foreign instance kept its PID out of our PID file and **survived our clean quit** (7.4); clean quit killed our PID and left `ant` alive (7.5); force-killing the app and relaunching **adopted the identical orphan PID** rather than respawning, and re-authenticated against it (7.6); a PID file pointed at a live `powershell.exe` was neither adopted nor killed, and a fresh instance started instead (7.7); `MainWindowTitle` empty **and `MainWindowHandle` 0** — no window exists at all, which is stronger than the title check (7.8); versions read from the live processes: qBittorrent **v5.2.2** via its own API, `ant` **0.3.1** from the image the running PID executes (7.9).
> >
> > Two incidental confirmations. Removing the foreign instance let the next launch re-resolve **18081 → 18080 with no migration step**, which is the first empirical confirmation of the "no migration needed" resolution in §6. And after qBittorrent had rewritten the ini itself, all six `POLICY_KEYS` were present exactly once and correctly spelled — the in-place upsert does not duplicate keys across restarts.
> >
> > One trap worth recording for whoever builds the next fixture: on 5.2.2 an **unauthenticated `GET /api/v2/app/version` answers `403`, not `200`**. `probe()` treats any HTTP response as "something answered", so this does not weaken the port check — but a fixture that asserts `200` to confirm its foreign instance is up will wrongly conclude the instance failed to start.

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
| src-tauri/src/lib.rs | Tauri app entry point, sidecar management, ensure_daemon_running, daemon proxy. Add qBittorrent sidecar management alongside existing ant sidecar management. **Done in Phase 2b.** |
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
| src-tauri/src/discovery_ops.rs | Rust | (v1.2) Also owns the publisher pointer and the beacon: derive_publisher_key, update_publisher_pointer, read_publisher(pointer), put_beacon, check_beacon — see §8.0 and §8.8. Tauri commands for chain traversal: fetch_certificate(address), traverse_chain(tip_address, limit), and secondary-fallback DHT commands: get_dht_tip(), put_dht_tip(tip_address). See Section 8.5 for full specification. |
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
| src-tauri/src/lib.rs | Add qBittorrent and x0xd sidecar start/stop alongside existing ant sidecar. Add first-launch config pre-acceptance for qBittorrent. On x0xd start, wait for api.port and api-token files to be written before marking x0xd as ready. Register new Tauri commands from node_ops.rs, discovery_ops.rs, and x0x_ops.rs. **The qBittorrent half is done (Phase 2b): commands registered and a `RunEvent::Exit` hook kills qBittorrent while deliberately leaving `ant` running.** |
| src-tauri/tauri.conf.json | Add `binaries/qbittorrent` and `binaries/x0xd` to externalBin array alongside ant. Add required shell plugin permissions for all sidecars. **`binaries/qbittorrent` is done (Phase 2b); x0xd is added in Phase 9b.** Also re-identify the app per §5.0a step 6. |
| src/components/TorrentTable.vue (or equivalent) | Add 'Autonomi' column definition as rightmost column. Column header tinted teal. Cell renders <AutonomiBadge> which shows beacon status for unchecked torrents and pin status for checked ones. |
| src/components/Sidebar.vue (or equivalent) | Add 'Autonomi' section below Categories with 'Pinned' and 'Not pinned' filter entries. Add 'Available on Autonomi' filter sourced from useDiscoveryStore (torrents whose beacon has been confirmed but not yet locally pinned). |
| src/components/TorrentDetailPanel.vue (or equivalent) | Add 'Autonomi' tab. Visible when status is 'pinned' OR when beacon status is 'available'. Tab content is <AutonomiDetailTab>. |
| src/components/Toolbar.vue (or equivalent) | Add <WalletButton> to far right. Add <NodeEarningsIndicator> adjacent to wallet button. |
| src/components/StatusBar.vue (or equivalent) | Add right-aligned pinned count note: '{{ pinnedCount }} file(s) permanently preserved on Autonomi'. |
| src/app.vue or main navigation | Add Nodes and Discover navigation entries (tabs or icons) routing to /nodes and /discover pages. |
| vite.config.ts / Vue Router config | Add /nodes and /discover to VueTorrent’s Vue Router route definitions. Ensure the Vite base path and build output directory match frontendDist in tauri.conf.json. |

## 6. Build Phases

Work through these phases in order. Each phase has a brief that can be passed directly to Claude Code. Complete and test each phase before starting the next. Phases 1–4 establish the foundation; phases 5–6 add Autonomi pinning; phase 7 adds node management; phases 8–9 add polish and the full discovery layer.

> ℹ Note: Phase 1 requires no code at all. Do not skip it — it validates the entire concept end-to-end before any build work begins.

### Phase 1 — Manual proof of concept (no code)

Goal: Confirm the full loop works before writing anything.
1. Install qBittorrent desktop normally. Download a small, legal torrent (e.g. an Ubuntu ISO).
2. Install ant-ui desktop app separately.
3. Connect a wallet in ant-ui (MetaMask mobile via WalletConnect).
4. In ant-ui, upload the downloaded ISO file using the Files page.
5. Confirm the upload completes and produces an Autonomi address.
6. Confirm the address can be used to retrieve the file.
7. Note the actual ANT cost for a file of that size.

Success criteria: a file downloaded via BitTorrent has been permanently stored on Autonomi and retrieved by address. All three technologies (BitTorrent, Autonomi upload, WalletConnect payment) are confirmed working.

### Phase 1.5 — Beacon addressing validation (MANDATORY before Phase 2)

Goal: Confirm that raw chunk addressing on Autonomi is deterministic and locally computable. This is a potential showstopper for the entire beacon and certificate discovery system — validate it before writing any application code.
- Upload a known payload via 'ant chunk put <file>' using the ant CLI (SECRET_KEY set from a funded wallet). Returns a chunk address on the live Autonomi mainnet.
- Compute the expected address locally: BLAKE3(payload_bytes).
- Retrieve the chunk with 'ant chunk get -o <output_path> <chunk_address>' and confirm the retrieved bytes match the original payload exactly.
- VALIDATED (June 2026): BLAKE3(payload_bytes) matches the network chunk address exactly. Confirmed on Autonomi mainnet using ant chunk put / ant chunk get. Retrieval requires ant chunk get, NOT the standard file/DataMap download path — raw chunks are not retrievable via ant file download, which expects a DataMap address. This is expected: AntTorrent never downloads beacon content in production, only checks existence, so this distinction does not affect the design.
- Beacon addressing is CONFIRMED VIABLE. Proceed to Phase 2.

> ℹ Resolved: Validated on mainnet (June 2026). BLAKE3(payload_bytes) matches the network chunk address exactly, confirmed via ant chunk put / ant chunk get. Beacon addressing is viable as designed. Proceed to Phase 2.

### Phase 2 — Tauri shell with dual sidecar

Goal: One Tauri app that silently manages qBittorrent and the ant daemon as background processes. (x0xd joins in Phase 9b, alongside the code that uses it.)

Claude Code brief: "Fork the VueTorrent repository (https://github.com/VueTorrent/VueTorrent) — this is the starting point for the entire project; its Vite + Vue 3 frontend stays intact on its own toolchain. Add a Tauri 2 shell by porting ant-ui's src-tauri/ directory wholesale (lib.rs, autonomi_ops.rs, config.rs, Cargo.toml, tauri.conf.json) together with ant-ui's sidecar download scripts. Then add qBittorrent as a second sidecar binary alongside the ported ant sidecar, bundled under the platform-neutral base name `qbittorrent` (see §2.4). x0xd is NOT added in this phase — it is deferred to Phase 9b. Download scripts for each binary must follow the same pattern as ant-ui's existing download-sidecar.sh: fetch the latest release from the respective GitHub releases page (qBittorrent: github.com/qbittorrent/qBittorrent/releases — IMPORTANT: pin to a specific version (e.g. 5.0.x). Check VueTorrent's README for the qBittorrent API version it targets and use that release. Do NOT download 'latest' — the qBittorrent Web API has had breaking changes between major versions and version mismatch will cause silent failures), rename to the Tauri platform-triple convention, and place in src-tauri/binaries/. In lib.rs, add start/stop logic for each that mirrors exactly how ant is managed. For qBittorrent: on first launch, write a qBittorrent config file to the platform app-data directory that pre-accepts the legal disclaimer and sets the Web UI port to 18080, probing 18080→18083 for a free port and storing the result in AppConfig (8080–8083 are heavily contended on developer machines), and generates a random WebUI credential exactly as specified in §5.0b: a UUID4 password generated on first launch only, plaintext stored in AppConfig.qbit_webui_password, PBKDF2-HMAC-SHA512 derived (100,000 iterations, 16-byte random salt) and written as WebUI\\Username=anttorrent plus WebUI\\Password_PBKDF2="@ByteArray(base64salt:base64hash)" under [Preferences], and exposed to the frontend via invoke('get_qbit_credentials'). Three facts that will otherwise cost you a debugging session: qBittorrent does NOT use bcrypt and does NOT read a hash from WebUI\\Password — that combination fails silently; WebUI\\Enabled=true must also be set or the WebUI never binds a port at all; and WebUI\\LocalHostAuth=false must NOT be used, as it removes authentication for every local process (evaluated and explicitly rejected — see §5.0b). Confirm that launching the Tauri app starts both background processes, that localhost:18080/api/v2/app/version returns a valid response (after lib.rs confirms qBit is ready and stores the resolved port for the Vue layer to read via invoke('get_qbit_port')), and that quitting the app kills both processes cleanly. Do not build any UI in this phase."

> ℹ **Resolved (v1.0).** Port conflict handling is implemented. AntTorrent probes **18080** first and falls back to 18081, 18082, 18083 — 18xxx is chosen because 8080–8083 are heavily contended on developer machines. The resolved port is stored in `AppConfig.qbit_webui_port` and written into the qBittorrent config before spawn; the Vue layer always reads it via `invoke('get_qbit_port')` rather than assuming a value. (Phase 2b shipped this probing 8080–8083.)

> ℹ **Resolved (v1.1, implemented) — the 18080 move needs no migration mechanism.** v1.1 claimed the constant change was a no-op on existing installs because `ensure_qbittorrent_running` probes `AppConfig.qbit_webui_port` first and returns early. That overstated the problem: qBittorrent is **killed on quit** by the `RunEvent::Exit` hook, so after a clean quit nothing answers on the stale port, the early return does not fire, and `resolve_free_port()` re-resolves into the new candidate range and overwrites the persisted value. The ini-rewrite path updates `WebUI\Port` in place, so the profile and its generated credentials survive. The early return only fires when something *is* listening — either our own orphan after a crash (legitimate, and it migrates on the next clean launch) or a foreign qBittorrent, which is the adoption bug resolved immediately below. **Neither a config-schema version nor a profile reset is required**; config versioning should be introduced when a migration genuinely needs it, not speculatively here. Implemented: `CANDIDATE_PORTS` is `[18080, 18081, 18082, 18083]` and `default_qbit_webui_port()` returns 18080.

> ℹ **Resolved (v1.1, implemented) — ownership must be proven before adoption.** The readiness probe only checked that `GET /api/v2/app/version` answers, which a user's own qBittorrent does exactly as ours does — so AntTorrent could adopt it, record its PID, and terminate it on quit, destroying an unrelated session. Reachability is not evidence of ownership. `ensure_qbittorrent_running` now proves ownership two ways before adopting, in order:
> 1. **PID file first.** `sidecar::is_pid_running(pid, "qbittorrent")` confirms the recorded PID is alive *and* running a qbittorrent image. The image check is required because PIDs are recycled — liveness alone would let an unrelated process inherit a stale PID file and be killed on quit. The prefix match covers both `qbittorrent.exe` (installed) and `qbittorrent-<triple>.exe` (dev). This is also the only ownership signal available before any password has been generated.
> 2. **Authenticated probe as fallback.** `authenticate_as_ours` POSTs to `/api/v2/auth/login` with `AppConfig.qbit_webui_password` and requires a 2xx **plus an issued session cookie**. No stored password means ownership cannot be established, so it returns `false` and we decline to adopt.
>
> > ℹ **Resolved empirically (v1.1) — the `Ok.` / `Fails.` login contract is 4.x-era and does not hold on the bundled 5.2.2.** Measured against the running sidecar: success is **HTTP 204 with an empty body** and a `QBT_SID_<port>` cookie; failure is **HTTP 401** with the body `Unauthorized`. A first implementation that tested for a body of `Ok.` therefore never matched, and would have refused to adopt our *own* instance. Detect success via the `Set-Cookie` header instead — 4.x and 5.x both issue a session cookie only on success (`SID` vs `QBT_SID_<port>`, so match the `SID` substring), which makes the check version-independent. Do not reintroduce a body-text comparison.
>
> Anything failing both checks is left running and untouched, and any process still held by our own PID file is killed as a stray rather than leaked once per launch. Note this also makes the auth gate the de-facto migration mechanism for the 18080 move on machines where a foreign qBittorrent occupies 8080. Related: §9.6's question about importing an existing qBittorrent profile is a *different* question and does not cover this.
>
> > ⛔ **Claude Code — the same mistake lives in three places. Verified end-to-end against a real foreign instance, July 2026.** "Something answered on this port" is never evidence of *whose* process answered. The adoption probe was only the most visible instance; two more were found by running the scenario rather than reading the code, and both left the app apparently working:
> > 1. **`resolve_free_port` trusted `TcpListener::bind`.** Rust does not set `SO_EXCLUSIVEADDRUSE`, so on Windows binding `127.0.0.1:<port>` **succeeds while another process is bound to `0.0.0.0:<port>` and actively serving it**. The fallback port was therefore never reached: AntTorrent wrote its own ini with the occupied port, and the qBittorrent it spawned came up with a BitTorrent session port but *no WebUI at all*. A candidate is only free if the bind succeeds **and** nothing answers an HTTP probe there.
> > 2. **The post-spawn readiness poll called bare `probe`.** With the foreign instance answering on that port, `ensure_qbittorrent_running` returned success — so the app would have driven the *user's* qBittorrent for all torrent data while babysitting a useless second process. Readiness must authenticate, exactly like adoption.
> > 3. **A live PID does not prove the listener is ours.** Those two facts come apart precisely in the case above: our process alive with no WebUI, a foreign process answering. Where a password exists, authentication is the sole authority; the PID file is the fallback only before a password has been generated, and otherwise just supplies a killable PID.
> >
> > **Consequence for §5.0a step 7.** Phase 2b's success criteria as written pass in all three failure modes — none of them prevents the app from starting and appearing healthy. Re-verification after re-parenting must assert *identity*, not reachability: that the adopted PID is the pre-existing one, that the port actually moves when the first candidate is occupied by a foreign instance, and that the instance AntTorrent talks to accepts AntTorrent's own credentials.

> ⚠ Open question: x0xd data directory (v0.9: applies at Phase 9b, when x0xd is bundled): x0xd writes its api.port and api-token files to a platform-specific path (~/.local/share/x0x on Linux, ~/Library/Application Support/x0x on macOS, %APPDATA%/x0x on Windows). The Rust backend must read these after x0xd starts rather than hardcoding port 12700, as x0x named instances use different paths.


> ℹ **Resolved during Phases 2a/2b — do not re-derive these.**
> **NSIS silent extraction works.** qBittorrent's Windows installer is NSIS-based; `qbittorrent_5.2.2_x64_setup.exe /S /D=<dir>` (unquoted, last argument) extracts silently with exit code 0. Do not use the PortableApps `.paf.exe` build — it has no supported silent-extraction flags and 7-Zip extraction of it is explicitly unsupported.
> **Config path is one level deeper than expected.** With `--profile=<dir>`, qBittorrent writes to `<dir>\qBittorrent\config\qBittorrent.ini` — not `<dir>\config\qBittorrent.ini`. Build the path as `qbit_profile_dir().join("qBittorrent").join("config").join("qBittorrent.ini")`.
> **`qbittorrent.exe` on Windows is the GUI build.** There is no upstream `qbittorrent-nox` for Windows.
> **(v1.1) `General\StartMinimized=true` alone does NOT suppress the window, and the stated verification for it was unsound.** Earlier revisions claimed suppression was "verified by the absence of a `MainWindowTitle`" — but a *minimized* window still reports a title, so that check would have passed either way. Observed in Phase 2c testing: a real window on screen, reporting `MainWindowTitle = "qBittorrent v5.2.2"`. Three corrections, all now enforced on every launch via `POLICY_KEYS` in `qbit_ops.rs` (the in-place ini rewrite was previously port-only, so existing profiles could never receive them):
> - **`[GUI] StartUpWindowState=Hidden`** is the key that actually governs the window on 5.x. qBittorrent migrates `General\StartMinimized` into it (see `[Meta] MigrationVersion`) but only ever as `Minimized`, which keeps a taskbar button and can be restored by any dialog.
> - **`General\SystemTrayEnabled=true`** — `Hidden` depends on it; with no tray icon qBittorrent has no way to restore the window and does not honour the setting.
> - ~~**`General\CheckForUpdates=false`**~~ **Corrected 2026-11-01: the key is `[Preferences] Advanced\updateCheck=false`.** qBittorrent never reads `General\CheckForUpdates` (its source only has `Preferences/Advanced/updateCheck`, `src/base/preferences.cpp`). The original verification passed only because no newer release existed to prompt about; the popup appeared as soon as 5.3.0 shipped. `POLICY_KEYS` in `qbit_ops.rs` now writes the correct key. The rest of this bullet stands: it defaults **on**. The resulting modal raises the main window (this was the actual cause of the visible window) and invites the user to upgrade a binary whose version is pinned deliberately. A bundled sidecar must never offer to update itself.
>
> With all three applied, `MainWindowTitle` is empty and no window appears. **A tray icon remains** — see the open question below.

> ℹ **Resolved (v1.1) — the qBittorrent tray icon is ACCEPTED for the POC.** §2.1 says these binaries are "never visible to the user", but on Windows the only available build is the GUI one and hiding its window requires the system tray to be enabled, so a persistent qBittorrent tray icon remains. The project owner has accepted this as a documented POC limitation: the window is gone, which was the actual problem, and the icon is not worth further engineering at this stage. Do not spend time on it or re-raise it during the POC. Two paths exist if it matters later — test whether `StartUpWindowState=Hidden` still holds with the tray disabled (untested; qBittorrent may fall back to showing the window), or wait for Linux/macOS `qbittorrent-nox` acquisition to be resolved, since a genuinely headless build has no tray at all. Revisit before first external release, not before.

> ℹ **Resolved (v1.1) — `POLICY_KEYS` may overwrite user settings, by design.** The in-place ini rewrite was previously port-only, deliberately, so that in-app settings the user changed were never disturbed. That left existing profiles unable to receive the window/update fixes above. The owner has approved widening it: the keys in `POLICY_KEYS` are **sidecar policy, not user preference**, and are re-applied on every launch. Everything outside that list is still left exactly as the user or qBittorrent left it. Keep the list minimal — adding to it is a decision, not a routine change.
>
> > ℹ **Resolved (v1.1, second pass) — the list is exactly six keys, and credentials are deliberately excluded.** A scope review found the list did not match its own stated purpose. It carried only the three window/update keys, while the **handshake keys** — the ones AntTorrent's own code depends on — were written once at profile creation and never re-asserted, leaving no recovery path short of deleting the profile. `WebUI\Port` was already re-applied on every launch, but as a separate line rather than through the list. Added: **`WebUI\Enabled=true`** (without it qBittorrent binds no HTTP port at all and logs only `(C) WebUI: Credentials are not set` — a user can switch this off in qBittorrent's own settings), **`WebUI\HostHeaderValidation=false`**, and **`LegalNotice\Accepted=true`** (unaccepted, qBittorrent blocks on a startup prompt and never binds the WebUI). **`WebUI\Username` and `WebUI\Password_PBKDF2` are NOT in the list** and stay first-run-only: re-asserting them would overwrite a password the user set in qBittorrent's UI on every launch, and a user-changed password already fails *loudly* in `authenticate_as_ours` rather than silently binding no port. Confirmed still absent: every general torrent preference — download location, bandwidth limits, categories, connection settings — which persist untouched.
> **No `--version` flag exists on the Windows GUI build.** Use `-h` for a smoke test; `--version` raises a "Bad command line" dialog.
> **PowerShell 5.1 needs a UTF-8 BOM.** Scripts containing em dashes fail to parse when invoked directly without one. All `scripts/download-sidecar*.ps1` files carry a BOM for this reason.
> **Linux/macOS qBittorrent acquisition is unresolved and deferred.** `qbittorrent-nox` is not published as an upstream portable binary; the `.sh` acquisition script is a stub that errors clearly rather than guessing.
> **(v1.1) The acquisition script does not currently pin the version. — FIXED.** `download-sidecar-qbittorrent.ps1` resolved GitHub's `latest` release whenever `QBIT_TAG` was unset, contradicting the "Do NOT download 'latest'" instruction in the brief above. It now defaults to `$QbitPinnedTag = "release-5.2.2"` with `QBIT_TAG` retained as the override. The binary in `src-tauri/binaries/` was already 5.2.2, so no re-acquisition was needed.
> ℹ **Resolved (v1.1) — the `ant` binary and the `ant-core` crate are aligned, on the CURRENT release: crate `ant-core-v0.5.0`, binary `ant-cli-v0.3.1`.** They were on 0.2.8 / 0.2.9 respectively. Rather than align on the old pair, the project moved to the newest release, because the bulk of the change since 0.2.9 lands in `quote.rs` (+734/−134), `merkle.rs` (+499/−260) and `batch.rs` (+278/−49) — the payment path Phase 6 depends on, under active repair upstream. Verified with the correct daemon actually running: `cargo check` clean, `Autonomi connect succeeded (5 peers)`, `/api/v1/status` returns `running:true`, `/api/v1/nodes/status` valid, qBittorrent sidecar auth still 204, no panics.
>
> Five traps, all now fixed. Every one of them fails silently:
> - **⛔ The two version numbers are NOT the same, and pairing them by number is wrong.** Release artifacts (the daemon binary) are tagged `ant-cli-vX.Y.Z`; the crate is tagged `ant-core-vX.Y.Z`. They are cut on the same *dates* but numbered independently, and **diverged after 0.2.9** — `ant-cli-v0.3.1` and `ant-core-v0.5.0` are both 2026-07-23. **Pair them by RELEASE DATE.** (An earlier revision of this document asserted they were "cut together so X.Y.Z matches"; that held only at 0.2.9, by coincidence, and is corrected here.)
> - **Unpinned download scripts caused the original drift.** `download-sidecar.ps1` / `.sh` resolved GitHub's `latest`, so the binary moved while `Cargo.toml` stood still. Both now pin `ant-cli-v0.3.1`, with `ANT_TAG` as the override. Bump the script pin and the `Cargo.toml` tag together, or neither.
> - **⛔ A freshly downloaded sidecar can silently fail to reach the running app.** Archive extraction preserves the *original* timestamps, so a new binary can carry an mtime **older than the last build**. Cargo's `rerun-if-changed` fingerprint is mtime-based, so it concludes nothing changed and never re-stages the sidecar into `target/<profile>/`. Observed live on this bump: `binaries/` held 0.3.1, `--version` on it reported 0.3.1, the app started and connected to mainnet — while actually executing the **0.2.9** binary still sitting in `target/debug/`. All three download scripts now stamp the install time onto the binary after copying. **When verifying a sidecar version, check the running process, never the file in `binaries/`.**
> - **`evmlib` must track whatever ant-core resolves transitively** (0.9.x for ant-core 0.5.0). A mismatch does not fail to resolve — cargo builds *both* copies, and `evmlib::wallet::Wallet` and `ant_core::data::Wallet` become distinct types, producing baffling `expected Wallet, found Wallet` errors. ant-core's own `Cargo.toml` calls `ant-protocol` "the ONE pin" for evmlib and warns against direct deps for exactly this reason; AntTorrent keeps one only because `QuoteHash` / `TxHash` are not re-exported through ant-core. **Re-check this line on every ant-core bump.**
> - **`UploadEvent::WaveComplete` was removed in 0.5.0.** `autonomi_ops.rs` already discarded the event, so nothing was lost — per-wave progress remains observable via the `ChunkStored` running total.
>
> The `ant-protocol = "=2.2.2"` workaround that 0.2.9 required is **gone**: 0.5.0 declares 2.3.0 natively.

> ⚠ **Open question — the payment path is still unvalidated at 0.5.0.** Startup, mainnet connection and the daemon REST surface are verified, but they do not touch quoting, Merkle batching or payment — which is precisely where the 0.2.9 → 0.5.0 change is concentrated. That code only gets real coverage in Phase 6, against mainnet with real ANT. Treat "0.5.0 runs" as "nothing obviously regressed", not as validation of the payment path, and budget for surprises in Phase 6's first live upload.

### Phase 3 — VueTorrent inside Tauri

Goal: VueTorrent running inside the Tauri shell, displaying live torrent data from the qBittorrent sidecar.

Claude Code brief: "Wire the VueTorrent frontend — already the base repository from Phase 2 — to the Tauri shell. VueTorrent's src/, components/, stores/, and Vite config remain exactly where they are; nothing is copied between projects and ant-ui's Nuxt frontend is not used at all. VueTorrent is a Vite + Vue 3 single-page application — NOT Nuxt; it has no SSR and no Nitro server (the earlier Nuxt instructions were wrong and would send Claude Code down a dead end). Keep VueTorrent's Vite toolchain intact: build with vite build, set a relative base (base: './') in vite.config.ts so assets resolve under Tauri's asset server, and point frontendDist in tauri.conf.json (Tauri 2; formerly distDir) at VueTorrent's dist/ output directory. No SSR or static-generation flags are needed — a Vite SPA is already fully client-side. The app should configure the qBittorrent API base URL from the stored port in config (loaded via Tauri invoke on startup). Confirm: the Transfers page loads, shows live torrent data, adding a magnet link works, and download progress updates in real time."

> ✅ Claude Code — tip: VueTorrent already handles qBittorrent API communication via its existing service layer. Do not rewrite this. Only configure the base URL — everything else already works.

> ⛔ **Corrected (Phase 3, August 2026) — "only configure the base URL" is NOT sufficient under Tauri, and no qBittorrent setting makes it so.** `QBitProvider` uses a *relative* `baseURL: 'api/v2'`, which is correct only when qBittorrent serves VueTorrent itself or the Vite dev proxy is in front. Under Tauri the page origin is `http://localhost:3000` (dev) / `http://tauri.localhost` (built), so the call becomes cross-origin — and measured against the bundled 5.2.2:
> - a request carrying **any** foreign `Origin` is rejected **401**, reads included (qBittorrent's own CSRF check, logged as `Origin header & Target origin mismatch`);
> - `OPTIONS` preflight returns **501 Not Implemented**;
> - the binary contains **zero** `Access-Control-*` strings — there is no CORS support to enable.
>
> **Resolution: route the transport through Rust.** `src/services/qbit/tauriAdapter.ts` is an axios adapter over `tauri-plugin-http`, applied only when `isTauri()` so browser/dev use is unaffected. None of QBitProvider's ~100 methods changed; `setBaseUrl()` points it at the port `get_qbit_port` resolved. See the amended backend-boundary rule in CLAUDE.md: this is transport, not logic.
>
> > ⛔ **`tauri-plugin-http` needs the `unsafe-headers` feature, despite the name.** The plugin **unconditionally appends** an `Origin` header set to the webview's own URL, which is precisely what qBittorrent rejects — so the naive integration fails with every request 401ing while login appears to succeed. Only with `unsafe-headers` does the plugin honour an explicitly-empty `Origin` by removing the header entirely, which is what the adapter sends. The `cookies` feature is also required: qBittorrent's session is the `QBT_SID_<port>` cookie. Note the plugin's `.cookies` file is flushed on exit, so an empty file mid-session is **not** evidence the jar is broken.
>
> > ⛔ **VueTorrent's own login path is broken against qBittorrent 5.x** and had to be fixed here. `QbitProvider.login` used `validateStatus: status === 200 || status === 403`, so a successful **204** threw into the error branch and returned `undefined`; `authStore` then compared that to `'Ok.'`, the 4.x body contract. This is the same trap §6 documents for the Rust side. `login()` now keys off status and normalizes to `'Ok.'`/`'Fails.'` so callers keep one contract across 4.x and 5.x. **Do not reintroduce a body-text comparison.**
>
> ℹ **Phase 3 verified end-to-end, August 2026.** Transfers page renders live data from the sidecar (torrent list, per-torrent state, alltime/session stats, free space, torrent count); a magnet added through the Web API appears in the UI; and download progress updates in real time — observed sweeping 40.4% → 55.0% with downloaded bytes, ETA and speed all moving between frames. A plain browser `fetch` to the same URL still throws `Failed to fetch`, confirming the adapter is what makes it work rather than some incidental relaxation. **Adding a magnet by clicking through the UI was subsequently exercised by hand (2026-08-24) and worked**, closing the last acceptance item; the earlier automated check had driven the add through the API.

### Phase 4 — Autonomi Pinia store and service

Goal: The Autonomi state layer exists and persists, ready for UI to consume.

Claude Code brief: "Create useAutonomiStore.ts as a Pinia store. It maps torrent hashes (strings) to objects of type { status: 'unpinned' | 'uploading' | 'pinned' | 'interrupted', address?: string, cost?: number, uploadedAt?: Date }. All completed torrents (from the existing torrents store) are automatically represented in this store with status 'unpinned' if not previously seen. Store state persists to disk using the Tauri store plugin so pin status survives app restarts. Create autonomiService.ts with stub functions that return mock data: uploadPath() returns a fake address after 2 seconds, getQuote() returns 0.05 after 500ms. These stubs will be replaced in Phase 6."

### Phase 5 — Autonomi UI layer

Goal: The full Autonomi UI is visible and interactive, using stub data.

Claude Code brief: "Using the store from Phase 4, add all Autonomi UI elements to the VueTorrent interface. (1) Add the Autonomi column to the transfers table as the rightmost column — render AutonomiBadge.vue in each cell. (2) Add the Autonomi section to the sidebar with Pinned and Not-pinned filters. (3) Add the WalletButton component (ported from ant-ui) to the toolbar far right — in this phase it can show mock 'Connected: 0x1234…' state. (4) Add PinConfirmDialog.vue — it should open when a badge is clicked, show mock cost data, and on confirm call autonomiService.uploadPath() (the stub). (5) Add the AutonomiDetailTab to the detail panel for torrents with status 'pinned'. (6) Add the pinned count to the status bar. At the end of this phase, the full Autonomi UI flow should work end-to-end using stub data."

### Phase 6 — Live Autonomi backend

Goal: Replace stubs with real ant-core operations. Uploads actually go to Autonomi.

Claude Code brief: "Port autonomi_ops.rs from ant-ui into this project's src-tauri/src/ as the starting point, then extend it with two additions specific to AntTorrent: (1) alongside the content upload (file_upload / dir_upload_public), append the infohash beacon blob chunk to the same upload batch as described in Section 4.3 — implement this as a direct chunk_put in autonomi_ops.rs for now (it moves behind ebr_ops.rs put_beacon in Phase 9a). (2) After a successful upload, store the returned content_address in useAutonomiStore. That is all — certificate construction, personal_sign, EBR writes, and gossip are NOT part of this phase (v0.9: they move to Phase 9b, where the chain tip they depend on first exists; building them here produced certificates with no real prev to point at). Register all Tauri commands from autonomi_ops.rs in lib.rs. Replace the stub implementations in autonomiService.ts with real invoke() calls. The upload flow must use the external signer payment pattern from ant-ui's utils/payment.ts — port this file unchanged. Port the WalletConnect AppKit plugin from ant-ui. The wallet button should now show a real WalletConnect QR modal and display actual ANT balance from Arbitrum One. Test the full pin flow end-to-end: click pin, get real cost estimate, approve WalletConnect payment on mobile, confirm upload completes, beacon chunk exists at the computed address (verify with ant chunk get), content_address stored in useAutonomiStore, and the content retrievable by address."

### Phase 7 — Node management UI and backend

Goal: Users can run Autonomi nodes from the Nodes tab and earn ANT.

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

### Phase 9a — EBR layer — SUPERSEDED (v1.2, 2026-11-01)

> ⛔ **Do not implement.** Autonomi now has native pointers, and §8.0 builds discovery on one pointer per publisher. The beacon commands this phase would have consolidated (`put_beacon`, `check_beacon`) go into discovery_ops.rs in Phase 9b. The community tip register and the per-infohash registers are dropped; the app update register, if ever built, would be a maintainer-owned pointer with an offline key (§8.5 Attack 5), not EBR. The original brief is kept below for reference only.

Goal (historical): Existence-Bit Register operations are live. Community tip register updates on every pin. Per-infohash open register enables direct address lookup. Beacon checks work.

Claude Code brief: "Implement ebr_ops.rs with all EBR commands defined in Section 8.3. The EBR primitive works as follows — read Section 8.2 in full before starting: (1) Each register has a seed derived via HKDF-SHA256. Community tip register seed: HKDF(domain='anttorrent:community-tip:v1', ikm=COMMUNITY_TIP_REGISTER_SEED). Per-infohash register seed: HKDF(domain='anttorrent:infohash-register:v1', ikm=infohash_bytes). (2) From each seed, derive 512 marker addresses per group: marker_addr(group, i) = BLAKE3(HKDF(seed, info=group_index_bytes || i_bytes)). Write a bit by uploading the marker content (the 32-byte HKDF output) via client.chunk_put. Read a bit via client.chunk_exists(marker_addr). (3) Constant-weight encoding: always upload exactly 64 markers per group (chosen by combinadic/unranking of the value). Commit by uploading a separate commit marker after all 64 data markers. Read: find the highest committed group (frontier search), probe all 512 addresses in parallel, decode the 64 present ones. (4) For the community tip register: value is the chain tip Autonomi address (256-bit XorName). After every successful pin, write a new group with the new tip address. (5) For per-infohash open registers: seed is derivable by anyone from the infohash. Value is the signed certificate Autonomi address. Any pinning user writes a new group entry. Readers collect all committed groups (all valid entries, not just the frontier). (6) Consolidate the beacon path into ebr_ops.rs: Phase 6 wrote the beacon via a direct chunk_put in autonomi_ops.rs; move that behind put_beacon, and wire check_beacon into the discovery flow. Test: pin a torrent, then call check_beacon — should return 'available'. Call read_infohash_register — should return the signed certificate address. Call fetch_certificate on that address — should return the signed, populated certificate."

> ⛔ Claude Code — important: The HARDCODED_APP_SECRET_32_BYTES for the community tip register seed must be a fixed, known constant built into the AntTorrent binary — NOT randomly generated per install. All AntTorrent clients worldwide must derive the same community register address. Choose 32 random bytes at project inception, encode as a hex constant in the codebase, and never change it. This constant is not secret — it is public by nature of being in the binary — but it is domain-specific so it cannot be confused with any other protocol's registers.

### Phase 9b — x0x gossip + chain traversal discovery

> ⛔ **Amended (v1.2, 2026-11-01) — read §8.0 before this brief; where they disagree, §8.0 wins.** The changes to the brief below: (0) `prev` is the target of the user's own publisher pointer, not a community tip; after the certificate stores, update the publisher pointer to it (create it at counter 0 on the user's first publish, deriving the publisher key per §8.0), paid through the external signer. **There is no certificate `personal_sign`** (dropped 2026-11-01, §4.2): ignore the brief's EIP-191 step, and its signature checks in (3) and (7). (1) Gossip payload adds `publisher`. (2) `traverse_chain` walks one publisher's feed from its pointer's head. (3) On startup, read each known publisher pointer — not an EBR community tip; `read_community_tip` does not exist. On a gossip event, add the publisher to the known set and accept the certificate only once it is reachable from that publisher's head. (5) Badge states come from the beacon and the feed cache; there is no register state. (7) Reputation is keyed by publisher pointer, not wallet address. Also: implement `put_beacon` / `check_beacon` here, in discovery_ops.rs.

Goal: The community index chain traversal, x0x gossip, and Discover page are all live. x0xd is already running as a sidecar from Phase 2 — this phase wires it into the application logic.

Claude Code brief: "(0) Certificate creation and signing — moved here from Phase 6 (v0.9): after a pin's content upload completes, build the pin certificate JSON per Section 4.2 (prev = current known chain tip from x0x poll / EBR read, or empty string for genesis), obtain the EIP-191 signature via WalletConnect personal_sign, upload the certificate as a standalone chunk_put, and store certificate_address as the new chainTip in useAutonomiStore. (1) Implement x0x_ops.rs: three Tauri commands — publish_tip_gossip(tip_address, infohash, name) which POSTs to x0xd /publish with topic 'anttorrent.pins'; subscribe_gossip() which connects to x0xd's SSE /events endpoint and forwards matching topic messages to the Vue layer via Tauri event emit('x0x-pin-event', payload); and get_x0x_status() which calls x0xd /health and returns the online peer count. Read x0xd's api.port and api-token from the path stored in app config. (2) Implement the chain traversal commands in discovery_ops.rs: fetch_certificate(address) which downloads and deserialises a pin certificate JSON from Autonomi; traverse_chain(tip_address, limit) which walks backwards via prev pointers up to limit entries, stopping at any already-cached address. (3) Implement useDiscoveryStore.ts as described in Section 8.6. On startup: read EBR community tip (invoke read_community_tip — now live from Phase 9a); call traverse_chain to sync new certificates into local cache; subscribe to x0x gossip. On gossip event: fetch certificate, verify signature matches signer_address, update cache. (4) Implement the Discover page (pages/discover.vue) per Section 8.7. (5) Update AutonomiBadge to show beacon/register states per Section 8.4. (6) Wire publish_tip_gossip into the post-pin flow in autonomi_ops.rs. Non-blocking. (7) Add wallet reputation tracking to useDiscoveryStore: track per-signer-address valid/invalid certificate counts. Certificates from addresses with a history of invalid entries are shown with a warning badge in the Discover feed."

## 7. Node Management

### 7.1 What nodes do

Autonomi nodes contribute disk space and bandwidth to the decentralised storage network. In return, the network pays ANT token rewards to the node operator's Ethereum address. Rewards are proportional to the amount of data stored and served.

For AntTorrent users, running nodes is the path to earning ANT without purchasing tokens — enabling them to eventually pin files at no out-of-pocket cost. This is the core economic loop of the product.

### 7.2 How the node system works technically

The ant daemon (already running as a sidecar) manages node processes. It:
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

> ⚠ **Open question (v1.1) — typed commands, or keep the existing proxy?** ant-ui's frontend does not use per-operation Tauri commands for nodes. It calls the daemon through a single generic `daemon_request(url, method, body)` command in `lib.rs`, which validates that the host is localhost (SSRF guard) and proxies the HTTP call, plus a separate SSE proxy for live events. That already works end-to-end and satisfies §2.3's "the Vue layer never talks to the daemon directly" — but only in spirit, since it is a generic HTTP tunnel rather than the typed `node_ops.rs` command surface §5.3 asks for. Decide before Phase 7: **(a)** keep `daemon_request` and port `daemon-api.ts` on top of it — near-zero work, weaker boundary; or **(b)** write typed `node_ops.rs` commands and have the frontend call those — more work, and the boundary is enforced by the type system rather than by convention. Whichever is chosen, `node_ops.rs` is a port-and-extend job, not a from-scratch build (§2.2 was right; §5.3's "written from scratch" was wrong and has been corrected).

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

### 7.10 Earnings data source — UNRESOLVED, decide before Phase 7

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

> ⛔ **Resolved (2026-11-01, owner decision). Discovery is built on Autonomi's native pointers, one per publisher. EBR is removed from the plan.** Native pointers arrived in ant-cli 0.3.9 / ant-core 0.11.0 (2026-10-01; ADR-0016 in `ant-node`), with ownership transfer in 0.3.11 (ADR-0018). The EBR design in §8.2–8.5 existed only to *emulate* a mutable pointer on an immutable network; it is superseded and kept below for reference only. **This section governs wherever older text in §4.2, §6 or §8 disagrees.** Do not build `ebr_ops.rs`.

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
| Per-infohash EBR register **(POST-POC — not in the POC build)** | Open EBR register, seed derivable from infohash, public-write | Permanent — each group's markers are immutable chunks | Medium — 512 parallel probes, ~1–3s. Cached after first read. | Direct address retrieval: returns signed certificate address without chain traversal. |
| x0x gossip | Pub/sub topic 'anttorrent.pins' via x0xd daemon | Ephemeral — in-memory while peers online | Instant — push notification | Real-time tip updates; live 'what's being pinned' feed. Redundant with EBR; gracefully absent. |
| Append-chain index | Linked list of pin certificates on Autonomi, tip tracked via community tip EBR register | Permanent — each certificate is an immutable chunk | Slow for full traversal; 1 GET in steady state (frontier cache) | Full metadata: name, size, infohash, content address, timestamp, signer. |

#### Discovery flow for a given infohash

1. Check beacon (1 fast chunk probe). Not present → almost certainly not pinned. Present → proceed.
2. Query x0x gossip peers for the certificate address associated with this infohash. If online peers have seen this pin, they return the certificate_address immediately. Fetch and verify the certificate.
3. If no x0x peers have the certificate address: traverse the chain index from the known tip. Walk backwards until the infohash is found in the chain. Slower but complete and permanent.

In practice, steps 2 and 3 cover the vast majority of cases once the network has any activity. The DHT BEP 44 fallback is for rare bootstrap scenarios only.

### 8.2 Existence-Bit Register (EBR) primitive — SUPERSEDED (v1.2)

> ⛔ **§8.2–8.4 are historical reference only — do not implement** (§8.0). In §8.5, Attack 2's content-verification requirement and Attack 4's reputation tracking still apply, now keyed by publisher pointer; Attacks 1 and 3 and chain healing do not, as their registers and community chain no longer exist; Attack 5's mitigations carry over unchanged to a maintainer-owned pointer, which is still out of scope for v1.

EBR is a technique for emulating a mutable pointer on a fully immutable network, implemented using ant-core's chunk_put and chunk_exists primitives. It was first described in the sonar-ants project (github.com/rid-dim/sonar-ants/blob/master/CONCEPT.md) and validated against the live Autonomi mainnet in June 2026.

#### Core mechanism

Content-addressed storage means the only information a precomputable address can carry is presence vs absence — one bit. AntTorrent exploits this:

seed S (32 bytes, domain-specific)

marker_content(group, i) = HKDF-SHA256(S, info = group_index || i_as_bytes)  // 32 bytes

marker_addr(group, i)    = BLAKE3(marker_content(group, i))                  // XorName
- Setting bit i: client.chunk_put(marker_content(group, i)) — uploads the 32-byte preimage
- Reading bit i: client.chunk_exists(marker_addr(group, i)) — true = 1, false = 0
- Write protection: third parties know only the address (a hash), not the preimage — they cannot set bits. Only the seed holder can write.
- Z-channel property: bits only go 0→1, never back. An observed 1 is permanent and certain.

#### Constant-weight encoding

Rather than raw bitmap encoding, AntTorrent uses constant-weight (combinadic) encoding: a group of 512 marker addresses, of which exactly 64 are uploaded per write. This gives approximately 274 bits of capacity — enough for a 256-bit Autonomi address plus a checksum — and has several critical properties:
- Always exactly 64 uploads per group write. 64 = ant-core's Merkle batch threshold → every group write is one EVM transaction.
- Integrity detection: if fewer than 64 ones are found when reading, the write is incomplete or under churn — retry rather than mis-decode silently.
- Spurious 1s are impossible (seeds are private for owner registers, and for open registers the cost of spurious writes deters casual attackers).

#### Commit markers and atomicity

Each group has a separate commit marker (a 65th derived address). The owner uploads all 64 data markers first, then the commit marker. Readers only decode groups with a confirmed commit marker, ensuring atomicity — no partial reads.

#### Register chain and continuation

A register definition contains 100 groups plus 100 commit markers (published once as an immutable chunk). Group exhaustion: G99 is reserved to point to the next register definition, allowing indefinite continuation.

### 8.3 EBR register types in AntTorrent — POST-POC ONLY

| Register type | Seed derivation | Write access | Reader semantics | Attack surface |
|---|---|---|---|---|
| Community tip register | HKDF(domain='anttorrent:community-tip:v1', ikm=HARDCODED_APP_SECRET_32_BYTES). Same constant in all AntTorrent binaries. | Any AntTorrent user (open register — seed computable from domain string) | Frontier-only: highest committed group is the current chain tip address. | Groups can be burned (flooded with >64 ones) by anyone. Mitigation: register migrates via app update when exhausted. The constant is in the binary — not user-derivable from a human-readable string, slightly raising the cost of targeted attack. |
| Per-infohash open register | HKDF(domain='anttorrent:infohash-register:v1', ikm=infohash_bytes). Computable by anyone with the infohash. | Any AntTorrent user (fully open) | All-entries: collect all valid committed groups. Each entry is a signed certificate address from a different user who pinned this torrent. | Groups can be burned or flooded. Mitigation: fallback to chain index. Verify each certificate's signature and content before use. |
| App update register | Hardcoded opaque constant, known only to AntTorrent maintainers. NOT derivable from any public string. | AntTorrent maintainers only (private-seed register) | Frontier-only: highest committed group is the current release manifest address. | Targeted burn attack would prevent updates. Mitigation: obscured seed, conventional HTTPS fallback update endpoint, minisign signature on all release manifests — seed compromise alone cannot deliver malicious updates. |

### 8.4 ebr_ops.rs Tauri command specification — POST-POC ONLY

| Command | Parameters | Returns | Notes |
|---|---|---|---|
| write_ebr_tip | tip_address: String | Result<(), String> | Writes a new group to the community tip EBR register. Called after every successful pin. Exactly 64 marker chunk_puts + 1 commit marker. Uses Merkle batch — 1 EVM tx. Non-blocking on the UI; failure logged. |
| read_ebr_tip | (none) | Result<Option<String>, String> | Reads frontier of community tip register. In steady state: 1 existence probe (is next commit marker set?). On cache miss: 512 parallel probes. Returns chain tip address or None if register empty. |
| write_infohash_register | infohash: String, cert_address: String | Result<(), String> | Writes one group to the per-infohash open register with value = signed certificate address. Called after signing completes (post-upload). 65 marker chunks included in post-upload batch. |
| read_infohash_register | infohash: String | Result<Vec<RegisterEntry>, String> | Reads all committed groups from per-infohash open register. Returns Vec of { cert_address, valid: bool }. Probes all 512 addresses per group in parallel. Results cached permanently (monotonic). |
| put_beacon | infohash: String, version: u8 | Result<(), String> | Uploads beacon chunk (infohash_bytes + 'ANTTORRENT_PIN_v1') via chunk_put. Included in main upload Merkle batch. |
| check_beacon | infohash: String, version: u8 | Result<BeaconStatus, String> | Calls chunk_exists on beacon address. BeaconStatus: 'not_pinned' \| 'available'. Fast single-probe. |
| read_update_register | (none) | Result<Option<ReleaseManifest>, String> | Reads frontier of app update register. Returns latest release manifest if newer than current version. Manifest must be minisign-verified before acting on it — reject if signature invalid. |

### 8.5 Security analysis and attack mitigations

#### Attack 1 — Community tip register flooding (medium risk)

Any user can write to the community tip register (it is an open register). A malicious actor can burn groups by uploading >64 markers to a group, making it permanently invalid. The 65:1 cost asymmetry (1 chunk to burn, 65 to write a valid group) means sustained attacks are economically feasible.
- Mitigation A: the register migrates. When the community tip register is exhausted or heavily attacked, AntTorrent ships an app update pointing to a fresh register definition. The old chain history remains permanently readable on Autonomi; only the tip pointer moves.
- Mitigation B: the COMMUNITY_TIP_REGISTER_SEED is not publicly derivable from a human-readable string. An attacker must extract it from the binary, raising the effort cost slightly.
- Mitigation C: false-tip entries (valid 64-chunk groups pointing to garbage) are self-correcting — clients verify that the decoded address is a real, fetchable pin certificate. Invalid certificates are skipped when traversing the chain.

#### Attack 2 — Per-infohash register: false content addresses (HIGH risk — must mitigate)

The per-infohash open register seed is derivable by anyone from the infohash. A malicious actor can write a valid group pointing to a malicious or incorrect Autonomi address. A user who retrieves from that address without verification could receive wrong or harmful content.

> ⛔ Claude Code — important: Content verification against the infohash is the PRIMARY defence against this attack and is mandatory. See Section 4.3 for the full content verification specification. Never mark an Autonomi retrieval as successful without verification. This single requirement eliminates the highest-risk attack vector.

- Secondary mitigation: each register entry is a signed certificate address, not a raw content address. Clients fetch the certificate, verify the signature, then fetch the content and verify against the infohash. A certificate with an invalid signature is discarded. A certificate with a valid signature but mismatched content implicates a specific wallet address.
- Tertiary mitigation: wallet reputation tracking in useDiscoveryStore. Certificates from wallet addresses with a history of invalid/mismatched entries are shown with a 'Untrusted source' warning badge. After N consecutive failures from an address, entries from that address are filtered by default (user can override).

#### Attack 3 — Per-infohash register flooding (low-medium risk)

An attacker can burn per-infohash register groups for popular torrents (Ubuntu ISOs, popular software), preventing legitimate entries from being written. Cost: ~65 chunks per group burned.
- Mitigation: the infohash beacon (Section 4.3) and chain index (Section 8.6) remain available as fallbacks when the per-infohash register is exhausted. The register is a fast-path convenience; its unavailability degrades speed, not correctness.
- Accept: no protocol-level fix for this attack. The economic cost bounds it (~$0.01–0.10 per register exhausted at current chunk prices). Document as a known limitation.

#### Attack 4 — Malicious private-register owner: false chain index entries (low risk)

A legitimate user with a history of valid pins could begin inserting false certificates into the community chain — claiming popular torrents are pinned at non-existent or malicious addresses. Because they have a reputation history, automated filtering would rate them highly initially.
- Mitigation: signed certificates and wallet reputation tracking catch this over time. The bad certificates remain permanently in the chain but clients can be updated to filter the offending address after detection.
- Mitigation: content verification catches attempts to point to malicious content. The permanent nature of the false certificates is the main residual harm — reputational for the protocol, not safety-critical for users who verify content.

#### Chain healing — merge certificates

When a pinner detects multiple chain tips via x0x gossip, they perform a healing step before writing their own certificate. This keeps the chain unified over time and ensures future traversers only need to follow one chain.
- Poll x0x gossip for 2-3 seconds at pin time to collect all currently announced tips.
- If only one tip is found: use it as prev normally.
- If multiple tips are found: for each tip, fetch the tip certificate and read its pinned_at timestamp and prev pointer.
- Traverse each branch back up to 50 levels to ensure all recent certificates are in local cache and no branch is missing pins.
- Write a merge certificate: a certificate where prev is an array referencing ALL known tips. Upload it as a chunk_put. This permanently unifies the branches.
- Write the actual pin certificate with prev = merge_certificate_address.
- Broadcast the new tip (pin certificate address) via x0x gossip.

Chain selection heuristic: when multiple tips are known and no merge has happened yet, clients select the tip with the most recent pinned_at timestamp as the canonical chain to extend. This is a hint only — all branches are captured in the local cache regardless of which is selected as canonical.

#### Natural bad actor resistance

False chains fail structurally without requiring active moderation:
- Content verification rejects false pins — any certificate pointing to wrong or malicious content is detected at retrieval time and the certificate flagged.
- No rational user extends a false chain — extending it costs real ANT tokens, and pins on it are unverifiable, so the chain attracts no organic growth.
- The most complete chain wins adoption naturally — pinners who want their content found will choose the chain where discovery works, which is the legitimate chain.
- Merge certificates absorb false forks — even if a bad actor creates a fork, the next legitimate pinner's merge certificate incorporates it, and its false certificates are simply skipped during traversal (content verification fails, they are not added to local cache).

#### Attack 5 — App update register (critical infrastructure — must protect)

A successful attack on the app update register could deliver a malicious AntTorrent update. The register seed is private (known only to maintainers), but compromise is possible.
- Mitigation A: seed and signing key are SEPARATE. The EBR register seed controls the pointer only. Release manifests are additionally signed with an offline minisign key stored air-gapped. Seed compromise alone cannot deliver a malicious update — the client rejects any manifest without a valid minisign signature.
- Mitigation B: HTTPS fallback. If the Autonomi update register is unreachable or exhausted, the app falls back to a conventional HTTPS update endpoint. The Autonomi path is preferred but not the only path.
- Mitigation C: multi-party signing. The offline minisign key requires M-of-N signatures from AntTorrent maintainers before a release manifest is signed. Implement this before shipping the update register.

> ⚠ Open question: The app update register is not in scope for v1. Implement it only after Phase 9b is stable and the EBR implementation has been tested on mainnet. Do not ship the update register in production until minisign verification and HTTPS fallback are both implemented and tested.

### 8.6 The append-chain index

> ⛔ **Replaced (v1.2) — read §8.0.** There is one chain per publisher, headed by that publisher's pointer, not a community chain. "Chain tip management" becomes: persist the set of known publisher pointers; on startup, read each and walk new certificates back to cached ones; on publish, update your own pointer, then gossip. "Chain fork handling" no longer applies — a single-writer feed cannot fork, short of an owner racing two final states, which AntTorrent never writes. The local cache is still the union of everything discovered.

The append-chain is a linked list of signed pin certificates stored permanently on Autonomi. Every certificate contains a prev pointer to the previous certificate, forming a traversable history of all pins made by any AntTorrent user. The chain tip is tracked via the community EBR tip register (Section 8.3).

#### Chain tip management

- useAutonomiStore.chainTip stores the locally known tip address, persisted to disk.
- On startup: read cached chain tip from disk. Subscribe to x0x gossip topic anttorrent.pins to receive any newer tips from peers. Call traverse_chain from the known tip to sync new certificates into local cache.
- On pin: publish the new certificate_address to x0x gossip topic anttorrent.pins. Update local chainTip. No EBR write in POC.
- x0x gossip (Section 8.7) provides real-time tip updates as a complementary layer. If x0xd is unavailable, EBR is sufficient.
- DHT BEP 44 tip: last-resort bootstrap. After each pin, write the certificate_address to BEP 44 DHT via put_dht_tip(). Re-announced every 45 minutes. Used by new installs with no x0x peers and no local cache. **⚠ Contingent (v1.1) — this describes settled design, but §9.5 has never confirmed the capability exists. Do not implement, and do not treat the DHT path as available, until §9.5 is resolved.**

#### Chain fork handling

Two users pinning simultaneously may both write a new group to the community tip register with the same prev pointer, creating a fork. Both forks are permanently stored on Autonomi. AntTorrent handles forks by accepting all valid certificates from both branches into the local cache. The locally known chainTip follows whichever tip was received first (EBR read or x0x gossip). Fork detection is not required — the local cache is a union of all discovered certificates, regardless of which chain branch they came from.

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
| verify_content | local_path: String, infohash: String, sample_only: bool | Result<VerifyResult, String> | Verifies downloaded content against infohash piece hashes. If sample_only: checks first, last, and 10% random pieces. If not: full verification. Returns { verified: bool, pieces_checked: u32, pieces_total: u32 }. |
| get_dht_tip | (none) | Result<Option<String>, String> | Last-resort: fetches chain tip from BEP 44 DHT. Used only on fresh install with no EBR cache and no x0x peers. |
| put_dht_tip | tip_address: String | Result<(), String> | Writes chain tip to BEP 44 DHT. Called after pin as secondary announcement. Re-announced every 45 minutes. |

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

Two mechanisms from the wider Autonomi ecosystem solve adjacent problems well. Neither is needed for the POC; both are recorded here so they are not rediscovered from scratch later.

**AntTP — HTTP gateway for streaming and preview.** [`github.com/traktion/AntTP`](https://github.com/traktion/AntTP) is a Rust/Actix HTTP server that serves Autonomi archives as `/{archive_address}/{file_name}` with directory listings, HTTP Range (206) and HEAD support. AntTorrent does **not** need it for core retrieval — the Tauri backend calls `ant-core` directly and has no browser in the retrieval path. Where it becomes interesting is **preview before download**: Range support means a pinned video could be streamed or scrubbed without first fetching the whole object, which is a genuinely compelling feature for a torrent audience evaluating a pin. If adopted later, two constraints apply: run it as a service sidecar on localhost (default port 18888), and pin a release that targets the 2.0 libraries — AntTP's pointer, PNR (pointer name resolution) and bookmark features are 1.0-era and must not be used, and releases through February 2026 targeted 1.0. Media served this way should be remuxed to H.264+AAC MP4 with `-movflags +faststart`, or range-based seeking will not work.

**On-chain calldata index (the "chainmark" pattern).** Documented normatively in `etchit-android/docs/chainmark-format-v1.md`. The insight is that AntTorrent is *already* paying on Arbitrum One, so the chain is already present as a permanent, wallet-scoped, append-only log. Entries are `(content_address, title, timestamp, action)` tuples, AES-GCM encrypted off-chain and written as transaction calldata; readers replay them chronologically. The encryption key is derived from a wallet signature over a fixed message, so any device holding the same wallet re-derives the same key with one signature and no key transfer. Each transaction is sent to a fresh, deterministic, provably-unowned recipient derived as `SHA-256("…/recipient" || nonce)[12:32]`, with the same nonce embedded in the calldata — readers recompute it and **structurally reject** a mismatch before attempting any AEAD operation, filtering junk with no key access at all. That rejection pattern is worth borrowing regardless of whether the index itself is adopted.

For AntTorrent this solves **"my pins, on my other device"** with implementation risk close to zero — no combinadic encoding, no frontier search, no commit markers, no fork resolution. It does **not** replace the community index: the format is strictly per-wallet and clients must not merge across wallets. It also costs one L2 transaction per entry and leaks a transaction-graph fingerprint even though contents are encrypted. The natural fit is as a **durable personal layer** alongside the existing stack — on-chain index for the user's own pin history, x0x for real-time sharing, beacons for fast existence checks, and the certificate chain for the community index.

## 9. Outstanding Questions

These must be resolved before or during the build phase indicated. Do not make assumptions.

### 9.1 Before Phase 2 (architecture)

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
> **Binary name resolved (v1.0):** the binary published in `ant-client` releases and acquired in Phase 2a is **`ant`** (verified: `ant --version` → `ant 0.2.9`). Current docs.autonomi.com additionally refer to a local daemon as `antd`; treat that as a docs-side naming question, not a blocker — AntTorrent bundles and starts `ant`.

> ⚠ Open question: antnode resource requirements: Confirm actual RAM per node instance, disk per node instance, and bandwidth impact at current network version. Used to calibrate the resource warning in AddNodeDialog.

> ⚠ Open question: Wallet disconnect while nodes running: Confirm that nodes continue earning to their original rewards address if the WalletConnect session expires. The wallet address is passed at node start — confirm it is stored by the ant daemon and does not require a live wallet session.

### 9.4 Before Phase 9a — POST-POC (EBR layer deferred)

> ℹ **Moot (v1.2, 2026-11-01).** Phase 9a is superseded (§8.0), so the four questions below no longer need answers. Kept for the record; do not act on them. The pointer-era questions are in §8.0 and §4.2.

> ⚠ Open question: EBR spike test required: before implementing ebr_ops.rs, run a spike on **mainnet** confirming (there is no free test network — the Autonomi alpha network was retired, and the spike's chunks are 32 bytes each so the cost is trivial): (a) 512 parallel chunk_exists probes complete in under 3s; (b) chunk_put of a 32-byte raw chunk works and is idempotent (re-upload returns AlreadyStored, no payment); (c) Merkle batch threshold is exactly 64 chunks in current ant-core version; (d) BLAKE3 addressing matches ant-core's compute_address function. If probe latency exceeds 5s on mainnet, reduce group size from n=512 to a smaller value and recompute encoding parameters before proceeding.

> ⚠ Open question: HARDCODED_APP_SECRET: generate the 32-byte community tip register seed constant before Phase 9a begins. Use a CSPRNG (e.g. OpenSSL rand -hex 32). Record it in the project's private key store alongside the minisign keypair. Once the first user has pinned against the derived register address, this constant cannot be changed without migrating the community index.

> ⚠ Open question: Combinadic encoding implementation: the constant-weight encoding (n=512, k=64) requires bignum arithmetic for unranking. The sonar-ants project (github.com/rid-dim/sonar-ants, crates/ebr/src/weight.rs) has a reference Rust implementation. Confirm its licence is compatible before copying. If not compatible, reimplement from the algorithm description in CONCEPT.md §2.2.

> ⚠ Open question: Open register conflict rule: two users writing to the same per-infohash register group simultaneously produce >64 ones — protocol-invalid. Both should advance to the next free group and retry. Implement and test this conflict resolution in ebr_ops.rs write_infohash_register before Phase 9a is considered complete.

### 9.5 Before Phase 9b (x0x + chain traversal)

> ⚠ Open question: x0x sidecar availability: confirm pre-built x0x binaries exist for all target platforms via github.com/saorsa-labs/x0x/releases. x0x is now complementary (not load-bearing) — if binaries are unavailable for a platform, ship EBR-only discovery for that platform in v1 and add x0x in a subsequent update.

> ℹ **Resolved by design (v1.2):** per-publisher feeds are single-writer and cannot fork (§8.0), so the question below no longer arises. Original text: ~~Chain fork handling: confirm the union-of-all-branches approach is acceptable before implementing traverse_chain. The recommended approach — accept all valid certificates from all forks, follow whichever tip arrived first — means the local cache may contain certificates from both sides of a fork. This is correct behaviour, not a bug.~~

> ⚠ **Open question (sharpened v1.1): DHT BEP 44 write API — expect the answer to be "no".** BEP 44 is a last-resort fallback, not a primary mechanism. Confirm whether qBittorrent exposes DHT mutable put via its Web API. A read of the v2 Web API surface does not turn up any DHT put endpoint — qBittorrent's Web API is oriented around torrents, transfers, preferences and sync, and does not expose raw DHT operations — but this has not been verified exhaustively against the pinned 5.2.2 release, so it stays an open question rather than a correction. **Resolve by checking the 5.2.2 API docs directly before Phase 9b.** If it is absent, as expected: delete `put_dht_tip` and `get_dht_tip` from §5.3, §8.8 and §2.6 rather than carrying them as perpetually-unimplemented commands, and drop the DHT row from the §8.1 discovery table. The EBR register and x0x gossip provide sufficient tip propagation without DHT; the only loss is the fresh-install-with-no-peers bootstrap case, which §8.10 already handles with an explicit empty state.

> ℹ **v1.2:** the EBR half of the question below is moot (no per-infohash registers). The half that remains — does qBittorrent expose the v2 hash separately from the v1 infohash for hybrid torrents — still matters for the beacon and the certificate's `infohash_version`, and joins the hybrid-torrent beacon assumption in `docs/PROGRESS.md`.
>
> ⚠ Open question: v2 infohash support in EBR: the per-infohash register seed uses the raw infohash bytes as IKM. For v1 torrents this is 20 bytes; for v2/hybrid it is 32 bytes. Both produce valid HKDF inputs. Confirm that qBittorrent API exposes the v2 content hash separately from the v1 infohash for hybrid torrents, and ensure ebr_ops.rs handles both correctly with the right version flag.

### 9.6 UX decisions (can be deferred to Phase 8)

> ⚠ Open question: Auto-pin option: Should there be a setting to automatically pin all completed downloads to Autonomi without per-torrent confirmation? If so, what cost guardrails apply (maximum spend per auto-pin)?

> ⚠ Open question: Sharing Autonomi addresses: Beyond copy-to-clipboard, should there be a shareable link format? The Autonomi ecosystem may define a canonical address URI scheme — confirm and implement if so.

> ⚠ Open question: Existing qBittorrent users: If a user already has qBittorrent installed, AntTorrent's bundled qBittorrent creates a separate instance with its own download history. Should AntTorrent offer to import an existing qBittorrent profile on first launch? (v1.1: distinct from the *adoption* bug in §6, which is a correctness issue and must be fixed regardless of how this UX question is answered.)

> ⚠ Open question: Augmented magnet links: AntTorrent should output augmented magnet links including an x.as parameter carrying the Autonomi content address (e.g. magnet:?xt=urn:btih:HASH&x.as=AUTONOMI_ADDRESS). This is a low-effort addition to the Autonomi detail tab. Confirm whether to include in v1 or defer.

### 9.7 Licensing — raised Phase 3, one half resolved

> ℹ **Resolved — AntTorrent ships under GPL-3.0, and that is accepted.** The base repository chosen in §5.0a, **VueTorrent, is GPL-3.0** (verified against the inherited `LICENSE`; it is GPL, not AGPL). AntTorrent is therefore a derivative work: distributing binaries means distributing the whole combined work under GPL-3.0 and making corresponding source available. This was an implicit consequence of the §5.0a base-repo decision that the spec never stated. The project owner has accepted it — there is no intent to charge for AntTorrent or restrict its use — so this is **settled, not a blocker**. Do not re-raise it, and do not propose a permissive relicence: it is not available.
>
> Obligations that still apply and must not be dropped: retain VueTorrent's copyright notices and the `LICENSE` file, state the licence in release artifacts, and publish corresponding source for any distributed build. Note the in-app "VueTorrent" wordmark is a *branding* question, not a licence one — GPL does not require keeping it, but the copyright notices must stay.

> ⚠ **Open question — `ant-ui` ships NO licence file, and the owner's stance does not resolve this one.** The entire Rust backend in `src-tauri/` came from `WithAutonomi/ant-ui`, whose tree has no `LICENSE` or `COPYING` at root (confirmed against the pre-merge branch). Absent an explicit grant, default copyright reserves all rights: willingness to be open-source does not confer redistribution rights over **someone else's** code, and AntTorrent cannot license out what it was never licensed to use.
>
> Two distinct risks: (a) there may be no right to redistribute `src-tauri/` at all; (b) even with a grant, the terms must be **GPL-3.0 compatible** — MIT and Apache-2.0 are, **GPL-2.0-only is not**, and a GPL-2-only backend combined with a GPL-3 frontend cannot be distributed at all.
>
> **Resolve with WithAutonomi before the first distributed build** — not before the next phase. It costs an email now and a re-architecture later. Check `Cargo.toml` metadata and the repository's own README/releases first; the absence of a root licence file may simply be an oversight upstream.

## 10. Glossary

| Term | Definition |
|---|---|
| ant | The Autonomi daemon binary from ant-client. Manages node processes and exposes a REST API. Runs as a Tauri sidecar in AntTorrent. Source: github.com/WithAutonomi/ant-client |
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
| Beacon blob | A 37–49 byte raw chunk uploaded to Autonomi, keyed by infohash + marker string. Enables fast binary existence checks (1 chunk probe). Does not carry a content address — find that in the cache of known publisher feeds or via gossip (§8.0). |
| BEP 44 | BitTorrent Enhancement Proposal 44: a DHT extension for storing arbitrary key-value data. Used by AntTorrent as a last-resort bootstrap mechanism for the chain tip when EBR and x0x are both unavailable on a fresh install. |
| Chain tip | (v1.2) The head of one publisher's feed: the certificate their publisher pointer currently targets. |
| Combinadic / constant-weight encoding | The encoding used by EBR to store a value (e.g. an Autonomi address) as a selection of exactly k=64 marker addresses from a group of n=512. Ensures every write requires exactly 64 chunk uploads, hitting the Merkle batch threshold for one-transaction payment. Integrity is self-checking: readers expect exactly 64 ones. |
| Community tip register | **Dropped in v1.2 (§8.0)** — a shared-key pointer would be hijackable. Original definition: the EBR register shared across all AntTorrent clients, seeded from HARDCODED_APP_SECRET_32_BYTES. Tracks the current chain tip address. Open-write (any AntTorrent user can advance the tip). Migrates on exhaustion via app update. |
| Content address | A unique, permanent identifier for data stored on Autonomi, derived from the content itself. Never changes. Used to retrieve files. |
| Content verification | The mandatory process of verifying content retrieved from Autonomi against the known BitTorrent infohash before presenting it to the user. Primary defence against false content address attacks on the per-infohash EBR register. |
| Hybrid manifest | (v1.2) AntTorrent's publish format (§4.1): an ADR-0006 `.ant` manifest stored as one raw chunk, listing each file ≥ 128 MiB as its own public file plus one deterministic tar bundle of the rest. Its chunk address is the torrent's published address. |
| dir_upload_public | **Not available in ant-core 2.0 — see the hybrid manifest (§4.1).** ant-core API call that uploads an entire directory tree to Autonomi, returning a single content address that resolves to the full structure. |
| EBR (Existence-Bit Register) | **Superseded in v1.2 by native pointers (§8.0); not built.** A technique for emulating a persistent mutable pointer on Autonomi 2.0's fully immutable network. Uses content-addressed chunk presence/absence as individual bits, with constant-weight encoding and commit markers for atomicity. Described in sonar-ants CONCEPT.md (github.com/rid-dim/sonar-ants). |
| HARDCODED_APP_SECRET_32_BYTES | A fixed 32-byte constant baked into all AntTorrent binaries, used as the IKM for the community tip EBR register seed derivation. Must be identical in all builds. Generated once at project inception. Not secret, but not human-guessable. |
| Infohash | The canonical identifier for a torrent's content in the BitTorrent protocol. v1: SHA-1 of the info dictionary (20 bytes / 40 hex chars). v2: Merkle root of file data (32 bytes / 64 hex chars). Used as the anchor for beacon blobs and per-infohash EBR registers. |
| Merkle payment | Gas-efficient ant-core payment mode for large uploads: one EVM transaction covers all storage chunks via a Merkle proof. Threshold: 64+ chunks. EBR group writes (exactly 64 markers + 1 commit) always hit this threshold. |
| Open register | An EBR register whose seed is publicly derivable, allowing any party to write. Used for the community tip register and per-infohash registers. All valid committed groups are collected (not just the frontier). Spam-resistant via economic cost (each group write costs 65 chunks). |
| Per-infohash EBR register | **Dropped in v1.2 (§8.0).** An open EBR register with seed derivable from the infohash. Any user who pins a torrent writes a group entry pointing to their signed certificate address. Enables direct address lookup without chain traversal. |
| Pin certificate | (v1.2: unsigned — no `signer_address` or `signature`; it is authenticated by the publisher pointer that heads its feed, and carries a `publisher` field, §4.2/§8.0.) A signed JSON metadata chunk created for every pin and uploaded as a separate standalone chunk AFTER the content upload completes — never bundled into the content directory. Contains infohash, name, size, autonomi_address, prev pointer, timestamp, signer_address, and EIP-191 signature. Forms the links of the append-chain index. There is exactly one certificate per pin. |
| Pointer | (v1.2) Autonomi's native mutable record (ADR-0016): a signed, owner-keyed reference to a chunk or another pointer, at an address derived from the owner key. Every state is paid; reads are free; a transfer is a permanent final state. |
| Publisher pointer | (v1.2) The one pointer each publishing user owns, targeting their latest pin certificate; the head and authenticator of their feed. Its key is derived from a wallet signature, never the wallet key itself (§8.0). |
| Pinia | The Vue 3 state management library. All shared application state lives in Pinia stores. |
| qbittorrent (the sidecar) | The bundled qBittorrent binary, always named `qbittorrent-<target-triple>` in `src-tauri/binaries/` regardless of platform or upstream release filename. Runs as a background process and exposes the qBittorrent Web API at localhost:18080 by default (resolved dynamically — see §6 Phase 2). On Windows this is the GUI build run windowless via `General\StartMinimized=true`; there is no upstream `qbittorrent-nox` for Windows, and earlier revisions of this document used that name incorrectly throughout (see §2.4). |
| Rewards address | The Ethereum wallet address specified when starting an Autonomi node. The network pays ANT token rewards to this address. |
| Sidecar | Tauri's mechanism for bundling and auto-managing external binaries inside the app installer. AntTorrent uses three: qbittorrent, ant daemon, x0xd. Base names are platform-neutral because `externalBin` resolves `binaries/<name>-<target-triple>` from a single entry across all platforms. |
| Signed certificate | **Obsolete in v1.2** — certificates are no longer wallet-signed (§4.2). Original definition: a pin certificate whose signature field contains a valid EIP-191 personal_sign signature from the signer's wallet. Enables attribution, reputation tracking, and detection of false entries in the community index. |
| Signer reputation | (v1.2: keyed by publisher pointer, not wallet address.) Per-wallet-address tracking of valid vs invalid pin certificates in useDiscoveryStore. Certificates from addresses with repeated invalid entries are shown with a warning badge and eventually filtered by default. |
| Split payment flow | ant-ui's payment architecture: the Rust backend encrypts and collects quotes; the frontend passes payment to the user's wallet via WalletConnect for signing. Private keys never enter the app. |
| Tauri | Rust-based framework for building native desktop apps with a web frontend. Produces small, fast, cross-platform installers. |
| VueTorrent | A full-featured qBittorrent WebUI built in Vue 3 + TypeScript (github.com/VueTorrent/VueTorrent). AntTorrent integrates this as the base torrent client interface inside the Tauri shell. |
| WalletConnect | Open protocol for connecting mobile/hardware wallets to desktop apps via QR code. |
| x0x | A post-quantum encrypted gossip pub/sub network for peer-to-peer messaging, built on QUIC with NAT traversal (github.com/saorsa-labs/x0x, MIT/Apache-2.0). Used by AntTorrent as a real-time complement to publisher feeds for pin announcements — optional, not load-bearing. |
| x0xd | The x0x daemon process (from github.com/saorsa-labs/x0x). Runs as an optional Tauri sidecar in AntTorrent. Binds to a dynamically assigned port written to an api.port file in the platform data directory on first start. Exposes a local REST/SSE API used by x0x_ops.rs. |

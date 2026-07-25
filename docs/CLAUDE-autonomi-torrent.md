# Autonomi Reference — Torrent Client with Autonomi Pinning

Trimmed from the full `Autonomi_Apps_Reference` notes, scoped to this project: a
BitTorrent client (VueTorrent/qBittorrent-based) that additionally pins torrent
content to the Autonomi network for permanent storage/retrieval. Dropped:
Android/iOS mobile app development, and general video-streaming detail not
tied to serving pinned files back over HTTP. If this project grows a mobile
companion app, pull the Mobile section back in from the full reference.

Last checked against source repos: 25 July 2026.

---

## ⚠️ Critical: Autonomi 2.0 vs Autonomi 1.0

**Autonomi underwent a complete architectural redesign.** Any documentation, tutorial,
blog post, or prior knowledge referencing the following is describing the **old,
now-defunct v1 network** and should be treated as unreliable:

- Scratchpad
- Pointer
- GraphEntry
- Any "mutable data type" on Autonomi

**Autonomi 2.0 (the current, live network) is purely immutable and content-addressed.**
Every upload produces a fixed address derived from the content itself. There is
**no native mutable primitive** on the current network. If a source describes
updating or overwriting data at a fixed address, it is describing v1.

Always check the date and version context of any Autonomi documentation before
relying on it. When in doubt, verify against https://docs.autonomi.com/developers
(current docs) rather than older cached knowledge.

**Concrete timeline and date heuristic:**

- Autonomi 2.0 went live around **April 2026** as a **wholesale switch** — MaidSafe explicitly
  stated there was **no seamless data migration** from 1.0. All 1.0 data, deployed apps, and
  published addresses are stranded on the old network.
- 2.0 rebuilt cryptography end-to-end as post-quantum (ML-DSA-65 signatures, ML-KEM-768 key
  exchange). In 1.0, the signed mutable types (pointers, graph entries, scratchpads) were not
  post-quantum — one reason they did not carry forward.
- **Date heuristic**: any Autonomi ecosystem artifact — app announcement, tool release, forum
  address, tutorial — dated **before ~April 2026 is 1.0-era by default** and must be re-validated
  against 2.0 before being relied on. This applies to *releases of otherwise-current tools*: a
  tool may be actively maintained yet its latest published release still target 1.0 libraries.
  Check what the release links against, not just whether the repo is alive.
- Corollary for app strategy: the reset means there is **no incumbent content or index on 2.0**.
  Being first to publish a content category on 2.0 is a first-mover position, and community
  discovery/registry layers are more valuable, not less.

---

## Key repositories

| Repo | What it is | Relevance |
|---|---|---|
| **github.com/WithAutonomi/ant-ui** | Official Autonomi desktop GUI — Tauri 2 + Nuxt 3 + Vue 3 | Best starting point for any Autonomi desktop app. Has working WalletConnect integration, file upload, node management, split payment flow. |
| **github.com/WithAutonomi/ant-client** | CLI tool + `ant` daemon source. Also the source for release binaries. | Use released binaries as Tauri sidecars; don't build from source unless necessary. |
| **github.com/VueTorrent/VueTorrent** | Full-featured qBittorrent WebUI, Vue 3 + TypeScript + Nuxt 3 | Excellent base for any BitTorrent-related frontend — far more mature than building from scratch. |
| **github.com/qbittorrent/qBittorrent** | The BitTorrent client itself | `qbittorrent-nox` (headless) exists for Linux/macOS only — **no Windows headless build**. See Windows tips below. |
| **github.com/saorsa-labs/x0x** | Post-quantum encrypted gossip pub/sub network, built on QUIC with NAT traversal | Useful for real-time coordination between app instances without central infrastructure — presence, pub/sub, replicated KV store, groups. |
| **github.com/Madcowe/we-are-bored** | Small proof-of-concept demonstrating ephemeral social interaction via x0x | Good reference implementation for x0x gossip patterns (publish/subscribe/sync). |
| **github.com/rid-dim/sonar-ants** (CONCEPT.md) | Existence-Bit Register (EBR) — a technique for emulating mutable pointers on Autonomi's immutable network | Genuinely clever and validated in principle, but adds significant implementation complexity. See EBR section below. |
| **docs.autonomi.com/developers** | Official current docs | Primary source of truth — always prefer this over memory or older sources. |
| **github.com/traktion/AntTP** | HTTP server/proxy for Autonomi (Rust/Actix, formerly sn_httpd). Serves archives as `/{archive_address}/{file_name}` with directory listings, HTTP Range (206) and HEAD support, proxy mode, REST upload API. Default port 18888. Distributed via GitHub releases, `cargo install anttp --locked`, and Docker (`traktion/anttp`). | The practical layer for serving pinned content back over HTTP. The 2.0-compatible version uses **chunks/files only** — its pointer, PNR (pointer name resolution), and bookmark features are 1.0-era and must not be used on 2.0. Pin a release version and verify it targets the 2.0 libraries (releases through Feb 2026 targeted 1.0). |

---

## Payment and cost model

- Autonomi storage is **pay-once, download-free** — you pay when you upload; retrieval afterwards costs nothing.
- Payment uses **Arbitrum One** (EVM), with ANT as the payment token.
- Small uploads use **single payment per chunk**; uploads of **64+ chunks automatically use Merkle batch payment** — one EVM transaction covers the whole batch regardless of chunk count. This threshold matters for cost-estimation logic when pinning larger torrents.
- Storage pricing is **dynamic**, driven by network supply/demand — no fixed price list. Don't hardcode cost assumptions; always fetch a live quote.
- The **split payment flow** (used in ant-ui) keeps private keys out of the app entirely: the backend collects quotes, the frontend sends the payment transaction to the user's wallet via WalletConnect for signing, and private keys never enter the application. This is the right pattern to replicate for pinning payments.
- **Unattended/batch upload payments**: WalletConnect signing per payment batch is impractical
  for long unattended jobs (large channel/collection syncs, batch-pinning a queue of torrents).
  Validated pattern: WalletConnect as the default flow, plus an **optional local payment key** —
  an EVM private key stored encrypted in the OS keychain, deliberately funded with only a small
  spend-budget balance, enabled explicitly in settings with a hot-wallet warning. Used only for
  unattended runs.
- **Unverified cost behaviour** (archive re-upload dedup) is tracked in
  *Open questions* at the end of this file — directly relevant to how a pinned torrent's
  files should be laid out when re-syncing after a partial download completes.

---

## Self-encryption vs raw chunks — validated finding (important)

This was empirically tested and confirmed on **Autonomi mainnet, June 2026**:

- **`ant file upload` / `dir_upload_public`** apply **self-encryption**. The resulting network address is **not** a simple hash of the raw file content — it's derived from the self-encryption transform. You cannot compute this address locally without running the same self-encryption process.
- **`ant chunk put`** uploads a **raw chunk**, bypassing self-encryption entirely. For raw chunks: **`network_address = BLAKE3(raw_content_bytes)`** — this **is** deterministic and locally computable. Confirmed by direct test: uploading a known payload and comparing the locally-computed BLAKE3 hash against the actual returned network address — they matched exactly.
- **Retrieval is asymmetric too**: raw chunks uploaded via `chunk put` must be retrieved via **`ant chunk get`**, not `ant file download` (which expects a DataMap address and will error on a raw chunk address).
- **Practical implication**: any app design relying on "compute the address locally, then just check existence" (a fast existence-check / beacon pattern — e.g. "has this infohash already been pinned?") **must use raw `chunk put`**, not the standard file upload path. This is a foundational technique for any pinning-existence check this project needs.

---

## The EBR (Existence-Bit Register) concept

A clever technique from the sonar-ants project for emulating a **mutable pointer** on an otherwise fully immutable network:

- Exploits the fact that content-addressed storage can only communicate one bit of information locally — **whether something exists at a derivable address or not**.
- A "register" is built from many such addresses; writing/reading specific combinations of present/absent chunks encodes a value (e.g. an address pointing to the latest version of something).
- Uses **constant-weight (combinadic) encoding** — always writing exactly a fixed number of chunks per update — so writes land exactly on the 64-chunk Merkle batch threshold, keeping updates to one EVM transaction.
- Genuinely useful for: persistent discovery pointers, "latest version" registers (e.g. tracking the current pin-set for an actively-seeded torrent), app self-update mechanisms distributed via Autonomi itself.
- **Real complexity cost**: combinadic encoding with bignum arithmetic, atomicity via commit markers, frontier search, conflict resolution when multiple writers collide, and a meaningfully larger attack surface (register flooding is possible since many register types are open-write).
- **Recommendation validated across two independent reviews**: defer EBR for any proof-of-concept. A simpler stack (existence-only beacons for fast checks, + gossip via x0x, + linked-list/chain traversal for full history) covers the same user-facing functionality with dramatically less risk. Add EBR later once real usage volume justifies the performance gain.

---

## Discovery / mutable-pointer alternatives (post-EBR-deferral pattern)

Useful general pattern for any app needing "find the latest version of X" without EBR —
e.g. "what's the current pin state for this torrent" or "which peers have pinned this infohash":

1. **Existence beacon** — a tiny raw chunk at a deterministic address (e.g. `BLAKE3(infohash + marker_string)`), used purely as a yes/no existence check. Fast, cheap, no address/content revealed.
2. **Gossip layer (x0x)** — real-time propagation of "here's the current pointer" between online peers. Fast but ephemeral — only works if peers are online.
3. **Append-only chain traversal** — permanent linked-list of records on Autonomi (each record points to the previous one). Slower to traverse from scratch, but permanent and complete regardless of who's online.
4. Together these three cover fast-path, real-time, and durable-fallback cases without needing a true mutable pointer.
5. **Chain healing**: when multiple "tips" of a chain are discovered simultaneously (a fork), any node can write a "merge" record referencing all known tips, unifying the chain going forward. Natural incentives mean bad-actor forks fail to attract adoption since nobody extends chains with unverifiable/invalid content.
6. **On-chain (EVM calldata) index** — a fourth option: **you are already paying on Arbitrum One**, so the chain is already present as a mutable, permanent, wallet-scoped append log. Validated in the wild by a project called etchit ("chain/it"), whose wire spec is worth reading before designing anything similar:
   - Entries are `(content_address, title, timestamp, action)` tuples, AES-GCM encrypted
     off-chain and written as **transaction calldata**. Readers replay chronologically.
     For this project, `content_address` would naturally be an infohash-derived pin address.
   - The encryption key is **derived from a wallet signature over a fixed message** — so
     any device holding the same wallet re-derives the same key with one signature and no
     key transfer. Note this key only decrypts the index; it cannot sign or move funds.
   - Each tx is sent to a **fresh, deterministic, provably-unowned recipient** derived from a
     per-entry nonce, embedded in the calldata blob. Readers verify the recipient against a
     recomputation of that nonce and **structurally reject** a mismatch before any AEAD attempt —
     i.e. junk is filtered with no wallet-key access at all. Worth stealing this pattern for
     a "my pinned torrents, on my other device" index.
   - Index is strictly **per-wallet**; clients must not merge across wallets.
   - **Cost/benefit vs EBR**: one L2 transaction per entry — more expensive per write than
     an EBR update, and it leaks a transaction-graph fingerprint even though contents are
     encrypted. But implementation risk is close to zero: no combinadic encoding, no
     frontier search, no commit markers, no fork resolution.
   - Fits the existing stack cleanly: on-chain index as the **durable personal** layer,
     x0x as the **real-time shared** layer, existence beacons as the **fast check**.

---

## Content verification — a general security principle

**Directly applicable to this project.** For any app that retrieves content from Autonomi
based on a third-party pointer/index/register: **always verify retrieved content against an
independent, trusted identifier** before presenting it as valid. For a torrent client, that
identifier is the **infohash** — never trust a discovered Autonomi address blindly; anyone can
write a false pointer at negligible cost, and verification against the infohash is what makes
such an attack harmless rather than costly.

---

## Windows-specific development tips

- **qBittorrent has no headless build for Windows.** `qbittorrent-nox` only exists for Linux/macOS. On Windows, use the standard `qbittorrent.exe` GUI binary with `--profile=<path>` and a pre-written config forcing `StartMinimized=true`, `[LegalNotice] Accepted=true`, etc. This is a workaround, not equivalent to true headless operation — expect a tray icon and some GUI scaffolding.
- **qBittorrent's Windows installer is NSIS-based.** Silent, unattended extraction works via `/S /D=<path>` (unquoted, last argument) — confirmed working with `qbittorrent_5.2.2_x64_setup.exe`.
- **qBittorrent WebUI requires real auth to bind a port** — a bare username isn't sufficient; you need `WebUI\Enabled=true` and a genuine PBKDF2-SHA512 password hash written into the config, or the WebUI silently refuses to start. Don't disable auth as a shortcut (`LocalHostAuth=false`) — generate a real random credential (e.g. UUID4, hashed) instead; disabling auth entirely is a security regression, not a simplification.
- **Tauri cannot cross-compile.** A build performed on Windows produces only a Windows installer; Linux/macOS builds require a machine (or CI) running that OS.
- **VueTorrent is Nuxt 3, not plain Vue 3.** Running it inside Tauri requires explicitly setting `nitro: { preset: 'static' }` in `nuxt.config.ts` (the `ssr: false` setting alone is insufficient) and correctly pointing Tauri's `distDir` at Nuxt's `.output/public` build output rather than the default `dist`.
- **Tauri sidecar binaries need platform-triple naming** (e.g. `mybinary-x86_64-pc-windows-msvc.exe`) placed in `src-tauri/binaries/`, declared in `tauri.conf.json`'s `externalBin`.
- **PID-file based orphan detection/adoption** is the standard robust pattern for sidecar process lifecycle management — write a PID file on spawn, check for a live process at that PID on next launch before deciding whether to adopt or respawn, delete the PID file on clean shutdown.

---

## BitTorrent-specific notes

- **Infohash is the canonical identifier for torrent content** — not the `.torrent` file itself (which varies by tracker list, piece size, creation metadata, etc., across different `.torrent` files for the same content).
- v1 infohash = SHA-1, 20 bytes. v2 (hybrid) infohash = 32 bytes, derived from a Merkle tree of file data directly (more robust to piece-size variation than v1).
- Any beacon/discovery mechanism anchored to a torrent should use the infohash, not the raw `.torrent` file bytes.

---

## Serving pinned content back (validated patterns)

- **Architecture**: Autonomi storage → AntTP (localhost) → HTTP 200/206 → any HTTP client
  (browser, media player, or qBittorrent-style download). Range + HEAD support in AntTP was
  specifically fixed/added for this (range-boundary fix and HEAD content-length landed in
  early-2026 releases).
- **Serve human-readable paths by uploading a public archive** (directory upload): AntTP then
  serves `/{archive}/{path/to/file}` like a normal web server — one address per published
  snapshot, which is also the natural "immutable version" unit for a pinned torrent's file set.
- **Fallback if AntTP is unavailable/unported**: an app that controls its own file layout needs
  only a narrow slice of AntTP — GET/HEAD/Range over known files. A minimal localhost range
  server built on the same Autonomi SDK used for uploads is a viable plan B. Design the frontend
  to consume a stream base URL via a single call (e.g. `get_stream_base_url`) so AntTP and an
  embedded server are drop-in interchangeable.

---

## General working-with-Claude-Code tips

- **CLAUDE.md** (in project root) is read automatically every session — the right place for durable architectural facts, confirmed empirical findings (config paths, API quirks), and explicit "rejected approach" notes so a shortcut isn't silently reintroduced later.
- **`claude --continue` / `claude -c`** resumes the most recent session for the current project directory with full context restored — no need to re-explain anything after a multi-day break. File edits already made are on disk regardless of session state.
- **Mixed model strategy**: default to a faster/cheaper model for routine implementation work; reserve the most capable available model for foundational reasoning tasks (validating a risky architectural assumption, reviewing complex concurrency/lifecycle logic) rather than for bulk leg-work.
- **Break large phases into sub-phases** (e.g. 2a/2b/2c/2d) with clear, testable success criteria per sub-phase — keeps individual Claude Code sessions focused and bounded, and creates natural checkpoints for review before proceeding.
- **Validate risky architectural assumptions empirically, as early as possible** — before writing dependent code, not after. (The self-encryption/raw-chunk addressing question above is a direct example of this paying off.)
- **Sidecar taxonomy**: distinguish *service sidecars* (long-running, started at app launch,
  health-checked, crash-restarted with backoff, killed on quit — e.g. `qbittorrent-nox`, `anttp`,
  `x0xd`) from *job sidecars* (short-lived, spawned per task with argv arrays — never
  string-concatenated shell commands — with stdout/stderr streamed as progress events and the
  process reaped — e.g. one-off pin/verify jobs). Different lifecycle code; don't force one
  pattern onto both.
- **"Phase 0 risk burn-down" as a standard opening phase**: before any application code, run a
  scratch-workspace session that empirically tests every load-bearing assumption (tool X works
  on current network, schema Y is as believed, cost behaviour Z holds), producing a
  `PHASE0-FINDINGS.md` that later phases key off. Spec sections should explicitly reference
  which findings they depend on. (Generalisation of "validate risky assumptions early".)
- **Version snapshots + signed prev-chain for updatable content on an immutable network**
  (lighter-weight than EBR): each published version is one archive address; a manifest inside
  it carries a monotonic version number, a `prev` field pointing to the previous version's
  address (backward chain), and an EIP-191 signature by the publisher's wallet key. Viewers
  pin the signer on first sight and flag any "update" signed by a different key. Directly
  applicable to a torrent whose pinned file set changes over time (e.g. a growing season pack).
- **The Autonomi alpha network is the free end-to-end test environment** — use it for all
  upload/pinning/cost testing before spending real ANT on mainnet.

---

## Open questions — test before relying on these

The standing Phase 0 checklist. Every item here is load-bearing for a design decision
made somewhere above, and none has been verified. Add to this list rather than leaving
open questions scattered through individual sections.

- **Archive re-upload dedup (cost).** Whether re-uploading a directory/archive that
  contains previously-uploaded files pays only for genuinely new chunks (dedup at quote
  time) or for everything. This determines whether "monolithic snapshot archive per
  version" or "metadata-only archive + per-file uploads" is the right layout for a torrent
  whose files are pinned incrementally as they complete. Design metadata generation to
  support both layouts until tested. *(Blocks: pin-sync layout for partially-seeded torrents.)*

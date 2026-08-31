# AntTorrent — progress notes

Running status only. `docs/SPECIFICATION.md` remains the source of truth;
where the two disagree, the spec wins and this file is stale.

**Last updated:** 2026-08-31 · branch `re-parent-vuetorrent` · **pushed to
`origin`** (`DavidMc0/AntTorrent`)

## Where we are

**Phases 1, 1.5, 2a, 2b, 2c, §5.0a re-parenting, Phase 3 and Phase 4 are all
complete and verified. Next: Phase 5 (Autonomi UI layer).**

The tree is **VueTorrent v2.9.0** (Vite + Vue 3 + Vuetify 3) with ant-ui's
`src-tauri/` on top, re-parented **in place** — Phase 1–2c history, `origin`
and the branch structure all survive, and the `vuetorrent` remote stays
configured for deliberate upstream merges. The UI is upstream VueTorrent
(252 files under `src/`); only 11 files there are ours, and most are not UI.

Verified green: `vue-tsc` · `npm run build` → `vuetorrent/public` ·
`npm test` **12 files / 59 tests** · `cargo check` · §5.0a step 7 on all nine
identity-asserting criteria · Phase 3 live in the running app.

**Phase 3 acceptance is fully closed.** Alongside the live transfer data and
real-time progress, **adding a magnet link by clicking through the UI was
done by hand in the 2026-08-24 session and worked** — it went unrecorded at
the time, and both this file and §6 of the spec wrongly listed it as the one
unexercised item. It is not outstanding.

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

## What was done in the 2026-08-31 session

Documentation and environment only — no code changed.

1. **Settled both Phase 4 judgement calls** (persistence, service location) —
   recorded below and in CLAUDE.md.
2. **Stopped the ant daemon** to release the build lock; node2 kept running.
3. **Explained the 27 Aug node restart**: an unprompted daemon-driven
   `antnode` upgrade, 0.17.1 → 0.17.2. Documented the workarounds.
4. **Corrected the Phase 3 record** in this file and in §6 of the spec —
   adding a magnet through the UI was in fact done by hand and worked.
5. **Re-synced CLAUDE.md**, which still said "Next: Phase 3" and claimed
   `stores/sidecars.ts` had not been carried over.
6. **Checked qBittorrent releases**: latest is `release-5.2.3` (2026-07-06),
   one patch ahead of our pinned 5.2.2. Deliberately not bumped — see below.
7. **Reviewed `Autonomi_Apps_Reference_v5.md`** (W@tch — the first shipped app
   combining Autonomi and x0x). Binding items are in CLAUDE.md; three that
   touch settled rules are parked below for a decision.
8. **Amended the testing policy** (§9.2): local devnet is now the Phase 6
   development loop, mainnet stays the acceptance environment.
9. **Built Phase 4** — see below.

## Phase 4 brief as issued (historical — see the delivery section below)

Phase 4 was the Autonomi Pinia store and a **stub** service. No real uploads, no
wallet, no Rust changes expected. Suggested opening prompt:

> Read CLAUDE.md and docs/PROGRESS.md, then start Phase 4 as briefed in
> §6 of docs/SPECIFICATION.md. Build `useAutonomiStore.ts` as a Pinia store
> mapping torrent hashes to
> `{ status: 'unpinned' | 'uploading' | 'pinned' | 'interrupted', address?, cost?, uploadedAt? }`,
> auto-representing every completed torrent from the existing torrents store as
> `unpinned` if unseen, persisted so pin status survives restarts. Add
> `src/autonomi/autonomiService.ts` with stubs only — `uploadPath()` returning
> a fake address after 2s, `getQuote()` returning 0.05 after 500ms — to be
> replaced in Phase 6. Persist via VueTorrent's `pinia-persistence-plugin` to
> `backendStorage` + `localStorage`, as `src/stores/vuetorrent.ts` does — not
> the Tauri store plugin. Follow VueTorrent's existing store conventions
> (setup-style Pinia, registered in `src/stores/index.ts`). Don't build UI:
> that's Phase 5.

Both judgement calls are now **settled by the owner (2026-08-31)** — treat
them as fact:

- **Persistence: VueTorrent's `pinia-persistence-plugin`, to both
  `backendStorage` and `localStorage`**, mirroring `src/stores/vuetorrent.ts`.
  Not the Tauri store plugin: it is not installed (no `tauri-plugin-store` in
  `src-tauri/Cargo.toml`, no `@tauri-apps/plugin-store` in `package.json`, no
  `store:*` entry in `src-tauri/capabilities/default.json`), and adopting it
  would pull Rust changes, an npm dependency and a capability grant into a
  phase the brief says needs none. `backendStorage` also has the better
  semantics: pin status belongs to the torrent, so it should follow the
  qBittorrent instance rather than the desktop install.
- **`autonomiService.ts` goes in `src/autonomi/`**, not `src/services/`.
  Phase 6 turns every stub in it into an `invoke()` call, and `src/autonomi/`
  is the declared Tauri-bridge boundary; `src/services/` stays qBittorrent
  territory. The store stays at `src/stores/useAutonomiStore.ts` per
  VueTorrent convention, registered in both blocks of `src/stores/index.ts`.
- **`legacy/ant-ui/` is reference only.** Read from it; never import it.

## Phase 4 — COMPLETE (2026-08-31)

Three files, frontend only, no Rust changes, no network calls.

- **`src/stores/useAutonomiStore.ts`** — setup-style Pinia store mapping
  torrent hashes to `{ status, address?, cost?, uploadedAt? }` where status is
  `unpinned | uploading | pinned | interrupted`. Completed torrents
  (`progress >= 1`) are auto-represented as `unpinned` on first sight via a
  watcher on the torrents store. Actions `markUploading` / `markPinned` /
  `markInterrupted` / `syncFromTorrents`; getters `getPin`, `isPinned`,
  `pinnedCount`. Persisted to `localStorage` + `backendStorage` under key
  `autonomiPins`.
- **`src/autonomi/autonomiService.ts`** — stubs only. `uploadPath()` returns a
  64-hex address after 2 s; `getQuote()` returns `0.05` after 500 ms. Phase 6
  replaces the bodies with `invoke()` calls and keeps the signatures.
- **`src/stores/index.ts`** — registered in both the import and export blocks.

**Verified:** `vue-tsc` clean · `npm test` 12 files / 59 tests · `npm run
build` → `vuetorrent/public`. **Not verified at runtime** — there is no UI
until Phase 5, so there is nothing to observe in the app.

### Three decisions baked into the store, with reasons

1. **Restart reconciliation is keyed on a non-persisted `sessionUploads` set,
   not a run-once flag.** The first implementation used a flag consumed on the
   first sync and **was wrong** — the watcher runs `immediate: true` at store
   creation while persistence rehydrates *asynchronously* (`backendStorage` is
   an HTTP round-trip), so the one-shot always burned on an empty store and
   never saw the rehydrated entries. A torrent stranded mid-upload would have
   read `uploading` for ever. The current form asks "did *this* session start
   this upload?", which is ordering-independent. **Do not simplify it back.**
2. **Entries are never removed** when a torrent leaves qBittorrent. An
   Autonomi upload is permanent; discarding the record would lose the only
   pointer to content the user has already paid for.
3. **`uploadedAt` is revived through a custom `deserialize`.** JSON has no
   Date and the plugin defaults to bare `JSON.parse`, so without it Phase 5
   would receive a string and any date formatting would break.

### Beyond the brief, drop it if unwanted

`src/stores/useAutonomiStore.spec.ts` (5 tests). The brief did not ask for
tests and the repo has no store-test precedent — but this is what caught
defect 1 above, and it guards the invariant. Kept deliberately; safe to delete.

## Next session — Phase 5 (Autonomi UI layer)

Briefed in §6 of the spec. All six elements use the Phase 4 store and stubs:
the Autonomi column on the transfers table (rightmost, `AutonomiBadge.vue`),
sidebar Pinned / Not-pinned filters, `WalletButton` (ported from ant-ui, mock
state is fine this phase), `PinConfirmDialog.vue` calling
`autonomiService.uploadPath()`, `AutonomiDetailTab` for pinned torrents, and
the pinned count in the status bar.

**Design the safety wall in from the start — do not retrofit it.** See the
W@tch section in CLAUDE.md: "Upload" always means private and "Publish" always
means public with the UI never substituting one for the other; public
publishing is a separate door, never a toggle and never a bulk action;
per-item rights attestation rather than a global checkbox; a typed-confirmation
ceremony on first publish. This matters more for a torrent client than for the
media player it was learned from.

## W@tch review (2026-08-31) — open items for the owner

`Autonomi_Apps_Reference_v5.md` was reviewed against this project. The binding
facts are in CLAUDE.md. Three items touch decisions the spec marks **settled**,
so they are raised here rather than changed unilaterally:

1. **Channels vs our discovery stack (§8).** W@tch ships "signed head record on
   a replicated x0x topic" — `{seq, manifest_address, sig}` in a CRDT KV store
   on a topic derived from a public identity key, subscribers ignoring anything
   not signed by that key. Two of our assumptions weaken: gossip is **less
   ephemeral** than §8 assumes (a late joiner gets the head from *any* online
   subscriber, so the publisher need not be online), and signing the head
   **transitively signs the content**. Residual gap: x0x has **no
   store-and-forward** — if every peer is offline the pointer is unreachable,
   which is exactly what our append-chain covers. Decision: does Phase 9b adopt
   the Channels shape, or keep the chain as designed?
2. **The pin certificate (CLAUDE.md, "do not deviate").** Our rule is one
   standalone certificate chunk per pin, uploaded after the content. If a signed
   head covers content transitively, part of that machinery may be redundant.
   It is **not** a straight swap — our certificate is permanent and per-pin,
   an x0x head is neither — so the rule stands until you say otherwise.
3. **Public vs private pinning.** Public upload leaks the root data map in
   plaintext, so pinned torrent content becomes trawlable by node operators.
   Arguably intended for a torrent client, but it should be an explicit,
   stated decision.

Not relevant to us, for the record: the embedded range server, chunk LRU /
prefetch tuning, the Android `HOME` shim, and the hot-wallet signing path
(our split WalletConnect flow is the better default, and W@tch lists external
signing as still open on their side).

**Also flagged:** the reference doc's Windows section still claims "VueTorrent
is Nuxt 3, not plain Vue 3". That is wrong and contradicts §5.0a. Worth
correcting in the source document, since it sits in the Claude project context
and will mislead future sessions.

## Standing constraints (will bite if assumed otherwise)

- Frontend builds to **`vuetorrent/public/`**, not `dist/`. Dev server **3000**, not 1420.
- **Sidecar startup lives in Rust's `setup()`**, not the frontend — do not move it back.
- **Develop Phase 6 on a local devnet, accept on mainnet.** The old "mainnet
  only, no free environment" rule was amended 2026-08-31 (§9.2); the devnet
  plumbing already exists in this tree.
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
**node2** (registry id `2`), data dir `%APPDATA%/ant/nodes/node-2`, rewards
address `<rewards address>`, `evm_network: arbitrum-one`. Originally started
2026-08-24. **Do not record its PID here** — see below.

**It auto-upgraded and restarted on 2026-08-27.** The node was not restarted
by the owner. The `ant` daemon upgraded it **0.17.1 → 0.17.2** in place,
rewriting `nodes/node-2/ant-node`, restarting the process under a new PID
(19800 → 8484) and updating `node_registry.json`'s `version`. `upgrade_channel`
is `null`, so null does **not** mean "no upgrades". The shared
`%APPDATA%/ant/bin/` still contains only the 0.17.1 binary — the new one went
straight into the node directory, so that folder is not a reliable version
signal either.

**Working around it, since it will happen again:**
- Identify the node by `service_name` / `data_dir`, never by PID.
- Read live state from `%APPDATA%/ant/node_registry.json` (version, rewards
  address, binary path) and `%APPDATA%/ant/daemon.pid` + `daemon.port`, or run
  `ant node status`. Do not trust a PID or version written in these notes.
- Treat any uptime-derived measurement as invalid. This does **not** threaten
  §7.10's **option B** (on-chain balance delta): the Arbitrum One total is
  cumulative and survives restarts. It does rule out anything that assumes
  continuous uptime.
- Our `ant-cli` / `ant-core` pins do **not** pin `antnode`. Node version drift
  is expected and outside our control.

**Why the node matters:** §7.10's metrics-port option is **eliminated** —
ant-node ships with its metrics server compiled out, so `--metrics-port` is a
silent no-op (the registry still carries a vestigial
`ANT_METRICS_PORT: 13001`). The remaining choice is **B** (on-chain balance
delta, aggregate only) vs **C** (the node's local `paid_list.mdb`, per-node but
undocumented). **Overdue:** the address has now been live a week — check the
Arbitrum One balance to confirm B end-to-end, and spike `paid_list.mdb`. Gates
Phase 7, not Phase 4.

**Build lock — the daemon is currently STOPPED.** The daemon runs from
`src-tauri/target/debug/ant.exe`, so while it is up that file is locked and
since `tauri-build` 2.6.3 builds fail outright with `PermissionDenied … Access
is denied`. It was stopped on 2026-08-31 (`ant node daemon stop`, was PID
25964) and the lock is confirmed released; **node2 kept running throughout**,
as designed (`kill_on_drop(false)`). Relaunch with `ant node daemon start` or
just by starting the app — the next daemon adopts node2 from the registry.
Note there is also a separately installed `antd.exe` under
`C:/Program Files/Autonomi/antd/`; it is **not** the supervisor —
`daemon.pid` pointed at our sidecar.

## Loose ends, none blocking

- `deep-link` still registers the `autonomi://` scheme — collides with ant-ui if both are installed. Needs a decision.
- Version skew: `0.8.2` in `tauri.conf.json` vs `2.9.0` in `package.json`.
- `.env.development` still points the Vite dev proxy at qBittorrent port 8080. Harmless now that the adapter bypasses the proxy, but misleading.
- `main` is still upstream ant-ui's `a3061f1`; all work is on `re-parent-vuetorrent`.
- **qBittorrent 5.2.3 is out** (2026-07-06); we are pinned to `release-5.2.2`
  in `scripts/download-sidecar-qbittorrent.ps1`. **Deliberately not bumped
  yet.** It is a patch release on the same minor, so the Web API contract is
  unchanged and the risk is low — but every Phase 2c/3 measurement the
  architecture rests on (no CORS at all, `OPTIONS` → 501, foreign-`Origin`
  401, 204 login, PBKDF2 credential format) was taken against 5.2.2, and a
  bump invalidates them until re-measured. Bump at a deliberate moment —
  before Phase 6 mainnet testing, or before the first distributed build — and
  re-run those probes as part of it, not as a drive-by during a UI phase.

## Blocking decisions (spec BUILD STATUS table)

Four remain, none gating Phase 4. Most likely to bite: **the earnings data
source** (§7.10, now narrowed to B vs C) and whether the beacon shares the
content upload's payment batch (§4.4). Also unvalidated: the **payment path at
ant-core 0.5.0** — quoting/Merkle/batching only get real coverage in Phase 6,
on mainnet with real ANT.

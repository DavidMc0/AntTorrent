# AntTorrent — progress notes

Running status only. `docs/SPECIFICATION.md` remains the source of truth;
where the two disagree, the spec wins and this file is stale.

**Last updated:** 2026-12-29 (docs aligned with the locked decisions) ·
branch `main` · Phase 6 work in progress · spec **v1.4**

## Start here next session

**2026-12-29: the next stage is planned, and the owner locked its decisions.**
Read [`docs/plan/next-stage-plan.md`](plan/next-stage-plan.md) and spec §6.0
D1–D12. Only the docs changed; the changes below are not built yet. Where an
older entry on this page disagrees, this one wins.
- **Milestones:** a client-only preview with publishing hidden, then publish
  and recover, then beta. The PR order is in the plan, section 6.
- **Format, before the first mainnet publish:** metadata and `format` / `paths`
  versions inside the manifest (A4), and a single small file stored standalone
  (B3+).
- **Daemon:** not started at launch, only on first use. On exit it is stopped
  only if this session started it and no nodes need it.
- **Lookup:** on request only, never for private torrents.
- **Interface:** "permanent copy" as the name, "Publish" as the verb, and the
  compact table as the default view.
- **Payment safety first:** the six gaps in the plan's section 2 must be fixed
  before mainnet. A Tauri-free Rust core comes before the format work.
  - **2026-12-29, PR 4 (`fix/payment-safety-hotfix`)** covers gaps 1, 2, 3 and
    5: Continue payment, no reload during an unfinished publish, reset keeps
    publish records, and no expiry once payment starts. Not yet run on a devnet
    or with a real wallet.
  - **Left for PR 7:** gaps 4 and 6 (durable records, and finishing a paid
    publish after a restart), and settling a payment the wallet never reported.
  - **Also open:** if ant-core rejects a paid publish outright while storing,
    its payment material is lost, as before.
- **2026-12-29, PR 5 (`feat/compact-table-plain-statuses`)** builds D6: the
  compact table is the default, its headers sort, and states have plain labels.
  Saved view preferences adopt this once. ~~The sidebar's state filter still
  lists qBittorrent's own states.~~ (Grouped by PR 6.) Not yet run against a
  real qBittorrent.
- **2026-12-29, PR 6 (`feat/chrome-cleanup-publish-copy-a11y`)** declutters the
  interface and rewrites the publish dialog. Not yet run in the desktop app.
  - Statistics and the speed graph are off by default; saved preferences adopt
    this once. Log out, the WebUI tab and Backend URL are browser-only.
  - The wallet button shows only while a wallet is connected. Connecting is
    offered in the publish dialog and beside an unfinished payment. The
    Permanent copies page does not exist yet; the button should show there too.
  - `npm run screenshots -- --axe <file.json>` checks every screen with axe.
  - **`vue-tsc` checks nothing:** the installed 2.0.19 crashes on TypeScript 5.9
    and hides it, so `npm run build` passes with type errors. Found, not fixed.
- **Two facts found while planning:**
  - "Add stopped" does nothing today. The Add dialog sends `paused`, and
    qBittorrent 5.2.2 reads only `stopped`.
  - qBittorrent's file index skips padding files. Files are matched by that
    index plus the file count and every size, not by path and size.
- ~~**Ask Autonomi about the ant-ui licence now** (§9.7); the preview waits on
  it.~~ **Resolved 2026-12-29 (owner):** no permission is needed, as long as
  ant-ui is properly attributed. The credits are in `README.md` and
  `THIRD_PARTY_NOTICES.md`. The preview no longer waits on this.
- ⚠ **Still open:** whether to keep reserving the `.anttorrent` folder name.
  The owner decides before mainnet.

**2026-12-10: on ant-core 0.17.0 / ant-cli 0.5.0, devnet suite re-run** (entry
below).

**2026-12-12: no raw chunks (spec §6.0 R0, owner decision).** Autonomi
confirmed that raw chunks are being deprecated. The manifest,
beacons and certificates become public files, about 4 chunks each instead of 1.
A beacon's address is still computed locally, by self-encrypting its known bytes.

**2026-12-12: R0 and R1 built; devnet suite green** on 10 nodes (small,
folder, medium, mixed, large, hybrid). Details in spec §6.0 "As built". In short:
- **No raw chunks:** the `raw-chunks` feature is gone. The manifest and the
  beacons are public files, 4 chunks each.
- **Metadata:** every publish carries the torrent's tracker-less metadata in
  its bundle, checked against the infohash. (Superseded 2026-12-29: it moves
  into the manifest.)
- **Suite checks:** the metadata comes back from retrieval and stays out of
  the files, `check_beacon` finds every beacon from its infohash and does not
  find a random one, and nothing is due on re-prepare.
- **Paths:** `anttorrent-paths-v1` now also reserves the bundle's
  `.anttorrent` directory. It stays v1, because nothing has been published on
  mainnet. (2026-12-29: whether to keep the reservation is an open question.)
- **Not run:** `merkle` and `multibatch` need the 25-node devnet.
- ~~**Next:** mainnet acceptance, then Phase 6.5.~~ (Superseded 2026-12-29 by
  the plan's PR order.)

**Owner's goal (2026-12-10): get the repo ready to be public**, then show it to
the author of [Pikatto](https://github.com/Dry-Leaf/pikatto), a web catalogue of
torrents stored on Autonomi that also uses `.ant` manifests with infohashes.
Pikatto expects one address that streams a single v1 file, which our bundled
publishes are not.

**2026-12-12, owner decision: don't wait on agreeing formats.** While AntTorrent
is in testing its formats can still change, so R0/R1 go ahead on our own design.
Agreed formats are still worth having, and worth raising with Pikatto and any
other Autonomi torrent app as the conversations continue:
- **The manifest format** (`.ant` contents, where the `.torrent` metadata sits):
  if it matches, each app can list and open the other's publishes.
- **The magnet extension** (`x.as=<manifest address>`): if it matches, one
  share link works in any torrent client and in every Autonomi torrent app.

Changing either after mainnet publishes exist would orphan those publishes, so
agree them before mainnet if possible.

**Set up on 2026-12-11 in a new private GitHub repo**, with rewritten history
(GitHub no-reply address, no `.claude/settings.json`). Commit IDs from before
then no longer match. `main` is AntTorrent; ant-ui's code is `upstream/main`.
VueTorrent's README, branding, templates and workflows are replaced.

**The repo is public (2026-12-11)**, with secret scanning, push protection,
Dependabot alerts and private vulnerability reporting on. Spec §6.0 gained
**R8a** the same day: ~~the Add dialog checks Autonomi before downloading~~
(superseded 2026-12-29: only when the user asks, never for private torrents).

**Before the first downloadable build**, not before going public:
- ~~Get Autonomi's one-line confirmation of ant-ui's licence (§9.7).~~ Resolved
  2026-12-29 (owner): no permission needed, attribution required.
- ~~The Windows program is still called `ant-gui.exe`, the same name as the
  official app's.~~ Renamed to `anttorrent.exe` on 2026-12-29.

**2026-11-16: the Merkle under-replication finding is explained**, and
`multibatch` has run (entries below).
- **Cause:** a Merkle store can place a chunk's 4 copies on peers outside
  its 7 nearest, and on a devnet nothing ever moves them, because
  ant-devnet's nodes never replicate.
- **Mainnet:** live nodes replicate, so it should self-heal there. It does
  not block Merkle publishes on mainnet, but **check holders at the first
  real Merkle publish on mainnet** (below).
- ~~**Next step:** R1 (metadata in every publish), then mainnet acceptance.~~
  (Superseded 2026-12-29 by the plan's PR order.)

**The roadmap was revised on 2026-11-10 (spec v1.3, §6.0). Read §6.0
first.** No code changed. (2026-12-29: the plan's PR order replaces this
ordering.) The 2026-11-07 list below still holds, with one
step inserted and a new phase after it:

- **New step between 2 and 3: put the torrent's metadata in every publish**
  (§6.0 R1). It changes published addresses, so it must land before the
  first mainnet publish. Re-run the devnet suite after it.
- **After mainnet acceptance comes Phase 6.5**, not Phase 7: publish UX
  (instant estimate, background prepare, real progress, quit guard), then
  retrieval and share links.

**The owner confirmed all of §6.0 (R1–R11) on 2026-11-10**, including the
four that needed a decision:
1. **R1** — metadata in the publish (a format change).
2. **R7** — qBittorrent's recheck replaces the custom content verifier.
3. **R9** — Phase 7 scope: keep the `daemon_request` proxy; earnings
   aggregate only. This closes spec §7.7 and §7.10.
4. **R10** — x0x gossip moves out of Phase 9b into an optional Phase 9c.

**The spec was shortened the same day** (about 226 KB to 161 KB). The
records of §5.0a and Phases 1–5, and every superseded design, moved verbatim
to `docs/archive/SPECIFICATION-archive.md`. Their resolved blocks still
bind. Where older notes below cite "the resolved block in §6", look there.

## 2026-12-11 — public-repo checklist

- **Own settings folder.** AntTorrent now uses `%APPDATA%\AntTorrent`, not the
  official app's `%APPDATA%\autonomi\ant-gui`.
  - If the saved qBittorrent password is missing, a new one is written to both
    `config.toml` and the ini, and other qBittorrent settings are kept.
  - There is no migration code, because nothing had been released. The dev
    PC's profile was copied across by hand; the old folder was left alone.
  - Debug builds accept `ANTTORRENT_CONFIG_DIR` for a second, empty profile.
  - **Verified in the running app:** an empty folder starts and logs in, and
    the copied profile, which had lost its password, logs in again.
- **`autonomi://` links are no longer taken over.** Each start registered
  AntTorrent as their handler, though nothing here used them. The deep-link
  plugin is removed; our share links are `magnet:` (§6.0 R6).
- **Own logo:** `public/icon.svg` is the source. Regenerate the app icons with
  `npx tauri icon public/icon.svg`.
- **Own version number:** 0.1.0 in `package.json`, `Cargo.toml` and
  `tauri.conf.json` (they were VueTorrent's 2.9.0 and ant-ui's 0.8.2). Keep the
  three the same.
- **Version check and updater** now point at `DavidMc0/AntTorrent`. With no
  release, Settings says so.
- **Own WalletConnect project ID** (`wallet-config.ts`), registered by the
  owner. The connect window and its QR code load with it in the running app;
  no phone has been paired through it yet.
- **Dev server is local only** (`vite.config.ts`). It listened on every network
  interface, which served the project to the local network.
- **npm packages updated:** Vite 5 → 6, Vitest 1 → 4, axios 1.22, uuid 11,
  faker 10. No critical advisories remain.
  - **Held back on purpose:** viem, wagmi and Reown AppKit are unchanged, as
    they handle payments. Re-run the devnet suite when bumping them.
  - **Still flagged:** mainly packages inside AppKit, lint and type-check
    tools, and `vue-i18n` (fixed only in v11, a major bump).
- **The production build was broken and now works.** The old build crashed on
  startup with a blank window; `npm run build` passing did not show it.
  `vite-plugin-top-level-await` is removed, as WebView2 needs no such
  translation. The fix came with the updates; the exact cause was not traced.
  - **Verified in the app, dev server and production build:** login, torrent
    list, wallet QR code and settings.
  - Not yet run: a packaged installer.
  - Known and harmless so far: one `reading 'plugins'` console error. The old
    version logs it too.
- **Secret scan:** gitleaks 8.30.1 over all of `main`'s history, its merge
  commits and the current files. Every hit was a false positive: public
  contract addresses and an updater public key.
- **Checks:** `cargo test --lib` 27/27 (3 new), `npm test` 68/68,
  `npm run build` clean. The devnet suite was not re-run, as the publish path
  did not change.

## 2026-12-10 — download scripts fixed; ant-core 0.17.0 / ant-cli 0.5.0

- **Why:** Autonomi's GitHub organisation is suspended, so
  `download-sidecar.ps1` and `.sh` got a 404. Binaries are now on
  `downloads.autonomi.com`, source on `gitlab.com/autonomi`.
- **Scripts:** both use the new host and check a SHA-256 before extracting.
  The pinned version's hashes are in `scripts/ant-cli.sha256`; an `ANT_TAG`
  override uses that release's own `SHA256SUMS.txt`. Tested on Windows (the
  `.sh` in Git Bash): pinned, override, and a wrong hash, which both refuse.
  The `.sh` has not been run on Linux or macOS.
- **Bump:** ant-core 0.15.0 → 0.17.0 and ant-cli 0.3.13 → 0.5.0. ant-node
  0.24.0, ant-protocol 6.0.0 and evmlib 0.10.0 are unchanged. No Rust source
  changes, but ant-core now needs `features = ["raw-chunks"]`.
- **Lockfile:** `url` 2.5.9, `form_urlencoded` 1.2.3, `quinn-udp` 0.5.16 and
  0.6.3, for RUSTSEC-2026-0592 and -0538. The crate bump does not bring these.
- **Checks:** `cargo check` clean, `cargo test --lib` 24/24, `vue-tsc` clean,
  `npm test` 68/68.
- **Devnet, 10 nodes:** small, hybrid, folder, medium, mixed and large all
  byte-identical, nothing due, every cost the same as on 0.15.
- **Devnet, 25 nodes:** `merkle` paid 1.5234 (as before) and was
  byte-identical, but **"nothing due" failed on 3 of 122 chunks**, and it took
  1705 s (1253 s in an earlier run).
  - **Cause confirmed:** 3 chunks have their 4 copies outside the 7 nearest
    nodes (ranks 7–13): the 2026-11-16 mechanism. The other chunks are all
    well placed.
  - **Easier survey:** node folders are named by peer ID and hold each chunk
    as a file named by its address, so listing
    `%LOCALAPPDATA%\anttorrent-devnet\*\nodes\*\chunks` before `stop` gives
    every holder without the CLI.
  - `multibatch` was not re-run.
- **Found: AntTorrent and the official Autonomi app share
  `%APPDATA%\autonomi\ant-gui`. Fixed 2026-12-11.**
  - **Symptom:** "qbittorrent started but its WebUI did not become
    responsive", though qBittorrent is listening on 18080.
  - **Cause:** `qbit_webui_password` is missing from `config.toml`, while the
    ini still holds its hash, so our login can never succeed. The official app
    (0.9.9 on the dev PC) writes the same file; saving it from a struct
    without our fields drops them. Inferred, not caught in the act.
  - **Fix needed:** our own config folder, with a migration of the existing
    profile, and a new password whenever the config has none.
- **Licence (§9.7):** ant-ui gained MIT / Apache-2.0 files on 2026-08-07. That
  is after our fork point, and its README still says GPL-3.0; all three are
  GPL-3.0 compatible. ~~Get a one-line confirmation from Autonomi.~~ (Resolved
  2026-12-29: not needed, but attribution is.)
- `updater_channel.rs` pointed at ant-ui's GitHub releases. Fixed 2026-12-11.

## 2026-11-16 — `multibatch` run, and the Merkle finding pinned down (no code changed)

**`multibatch` on the 25-node devnet** (debug build, through the app):
- **Payment:** 1.2 GB, 291 chunks, two Merkle sub-batches (256 and 35)
  plus the beacon: 3 payments, 3.7734 test ANT.
- **Storing:** 291/291 stored in 3547 s (debug build). One PUT was
  declined with "node is not within its local closest peers", and the
  store moved on to the next peer.
- **Round trip:** byte-identical.
- **Re-prepare: "nothing due" failed:** 290/292 already stored, 2 due as
  wave-batch payments, the same symptom as 2026-11-07.

**What the 2 chunks showed** (`ant chunk get --all-peers --peer-count 25`,
nearest first):
- **`88becb5b…` (content):** held on the 7th–10th nearest peers; its 4
  nearest held nothing.
- **`0ea11d3d…`:** the file's 324-byte public DataMap chunk, held on the
  13th–16th nearest peers.
- **Two more chunks were borderline:** `0dae8d6b…` and `1f7317e5…` sat on
  their 4 nearest. Each was counted with 3 holders in one quote round and
  4 in the next, because one holder was slow to answer.

**Mechanism (supersedes "devnet artefact" below as the whole story):**
- **Where Merkle stores go.** A Merkle store picks its targets with a
  fresh DHT lookup per chunk: `put_target_peers` → `find_closest_peers`,
  `PUT_TARGET_WIDTH`. Wave-batch stores instead go to the peers that
  answered its quote request.
- **What goes wrong.** With about 64 stores in flight on a slow debug
  build, a lookup can return a neighbourhood that has not narrowed down
  yet. The peers it returns are in storage-admission range (nodes accept
  chunks well beyond the nearest 7), so all 4 PUTs succeed. The store
  reports success and retrieval works, but `already_stored`, which needs 4
  holders among the 7 nearest responders, fails.
- **Why it never self-repairs on a devnet.** Its nodes never replicate
  (below).
- **On mainnet it should self-repair.** A holder's fresh-replication offer
  goes to its own close group for the key, which is the chunk's true
  nearest peers, and the neighbour sync repeats every 10–20 minutes.
- **Possible upstream point (not raised):** ant-core's Merkle store path
  does not check that its target lookup converged. Worth mentioning to
  Autonomi if the mainnet check below shows chunks off their close group.

**Mainnet check at the first real Merkle publish:** survey several chunks
with `ant chunk get --all-peers --peer-count 9`. Expect 7 or more holders,
including the nearest ranks. If holders sit at ranks 5–9 and stay there
after an hour, raise the point above.

### Earlier the same day — first pass (devnet replication)

- **Cause: ant-devnet nodes never replicate.**
  - `ant-node` 0.24.0's `devnet.rs` builds each node's `AntProtocol`
    without a replication engine and never calls
    `set_fresh_write_sender`. A production node does both (`node.rs`
    around line 170). 0.23.1's devnet is the same.
  - So on a devnet a chunk stays on exactly the 4 peers the client stored
    it on, the bare `CLOSE_GROUP_MAJORITY` quorum.
- **Why the re-prepare check then fails.**
  - Re-prepare's existence check, `quote_policy::already_stored`, needs
    4 holders among the **7 closest responders**.
  - With zero margin, a single holder that doesn't answer the quote
    request, or one copy placed outside the nearest 7, tips the chunk to
    "needs upload".
  - The chunk still downloads from the remaining holders. That is exactly
    the 2026-11-07 symptom: byte-identical retrieval, 2 chunks due, and
    the same 2 chunks still due 30 minutes later, with no replication to
    repair them.
- **Measured on a 25-node devnet, `ant` 0.3.13 and ant-core 0.15.**
  - Five uploads; none reproduced the shortfall:
    - three 490 MB Merkle uploads through the CLI (121 chunks each);
    - one wave-batch upload through the CLI (40 MB, 15 chunks);
    - one suite `merkle` case through the app (paid 1.5234, 1253 s,
      byte-identical, nothing due: 122/122).
  - `ant chunk get --all-peers --peer-count 25` on every chunk: each was
    held by exactly its 4 nearest peers.
  - That was unchanged after 8, 44 and 68 minutes for Merkle chunks, and
    after 21 minutes for wave-batch chunks.
  - The node logs, with `ANT_ENABLE_LOGGING=true` (the env var takes
    `true`, not `1`), show no replication activity at all.
- **Ruled out.**
  - **The switch to `finalize_upload_merkle_multi_resumable`:** it and the
    non-resumable call both store through the same
    `upload_merkle_from_spill`.
  - **A rule change from 0.14:** `already_stored`,
    `chunk_put_to_close_group` and `put_target_peers` are byte-identical
    in 0.14.0 and 0.15.0.
  - **The clean 2026-11-01 run on 0.14** was luck. Its devnet didn't
    replicate either.
- **Mainnet is different.** Live nodes do replicate. The Autonomirror
  holder checks on 2026-11-07 and 2026-11-16 found mainnet chunks on 7–9 of
  9 peers asked, so the check has margin there.
- **Worst case on mainnet: cost, not loss.** If a chunk were briefly short,
  re-publishing the same content would pay again for that chunk; the
  publish itself stays retrievable.
- **Remaining check, cheap: at the first real Merkle publish on mainnet**,
  survey a sample of its chunks with `ant chunk get --all-peers
  --peer-count 9`. Expect 7 or more holders. ant-node's fresh-offer path
  verifies Merkle proofs ("merkle candidate closeness"), but no mainnet
  Merkle publish of ours has been surveyed yet.
- **Tooling:** the survey and upload scripts were throwaways in the session
  scratchpad. The method is the `ant` CLI with `--devnet-manifest
  %APPDATA%\ant\devnet-manifest.json --allow-loopback --evm-network local`
  and `SECRET_KEY` from the manifest, then `chunk get --all-peers` per
  chunk.

## 2026-11-10 — plan review (docs only)

The owner asked for a review of progress and an adjusted plan. Findings,
each checked in the code:

- **Retrieval has no UI and was scheduled last.** `retrieve_publish` is
  called only by the devnet suite.
- **A dead magnet cannot be retrieved as designed.** The manifest carries
  the infohash (`torrent_reference` in `publish_ops.rs`) but no metadata,
  and the retriever needs the file list and piece hashes.
- **The Publish dialog blocks on the prepare.** `PinDetails.ts` starts the
  quote only once a wallet is connected, and the dialog releases it on
  close.
- **`publish-progress` has no listener.** `publish_ops.rs` emits it;
  nothing in `src/` subscribes.
- **Nothing guards quitting** during a paid or stalled publish.
- **`pinnedCount` counts removed torrents**, so the sidebar's
  `Published (n)` can exceed the rows shown, and those records have no UI.
- **Earnings as a balance delta would be wrong:** the rewards address is
  the wallet that also pays for publishes.

The changes are in spec §6.0 (R1–R11). Reviewed and left alone: the
safety-wall ceremony, the cheaper-mode rule, resumable storing, and the
backend boundaries.

**Suggested, not done:** the older entries in this file could move to an
archive in the same way the spec's did.

## Where Phase 6 stood on 2026-11-07

**Where Phase 6 stands (2026-11-07).** Every devnet item is done except
multi-batch Merkle. Done this session, all verified on devnet (details in
the 2026-11-07 entries below):
- **Stack:** bumped to ant-core 0.15.0 / ant-cli 0.3.13 / ant-node 0.24.0.
- **Dual beacons:** hybrid torrents now get two beacons (spec §4.3).
- **qBittorrent:** on the libtorrent 2.0 build (same 5.2.2).
- **Resumable storing:** storing after payment is resumable.
- **Item 4 done:** a real torrent was published through the Publish dialog.

**Next, in order:**
1. ~~**Investigate the Merkle under-replication finding**~~ **Done
   2026-11-16: a devnet artefact** (see the 2026-11-16 entry).
2. ~~**Run `multibatch`**~~ **Done 2026-11-16:** two Merkle batches paid,
   all 291 chunks stored and retrieved byte-identical. "Nothing due" failed
   on 2 chunks, both explained (see the 2026-11-16 entry).
3. **Mainnet acceptance** (item 1) with the owner's phone wallet, which is
   funded. It also needs a little ETH on Arbitrum for gas. Publish a small
   single file and a small folder, then a hybrid torrent so both beacons
   are checked.

**This session's work is uncommitted** unless the owner asked for a commit
— check `git status`.

## 2026-11-07 — Phase 6 work (code)

- **Bump:** ant-core 0.15.0, ant-cli 0.3.13 and ant-node 0.24.0
  (ant-devnet reinstalled); evmlib stays 0.10.0.
  - **No code changes were needed;** `cargo check` gives zero warnings.
  - The upstream file-finalize code did not change from 0.14 to 0.15.
- **Dual beacons** (`beacon_bytes` → one per infohash, v1 then v2):
  - Wire fields are now `beacon_addresses: string[]` and
    `beacons_stored: number`.
  - Beacons stay out of `total_chunks`, so figures remain comparable
    with earlier runs.
- **qBittorrent:** the sidecar is now the `_lt20_` installer of 5.2.2.
  - **Verified live:** `app/buildInfo` reports libtorrent 2.0.13.0, Qt
    6.10.3, and login still returns 204.
  - **Phase 2c probes:** the qBittorrent version is unchanged, so the Web
    API probes still stand.
- **Resumable storing (item 2).**
  - **Backend:** `confirm_publish` uses ant-core's resumable finalize
    (wave-batch and Merkle). It retries a partial store twice (10 s, then
    30 s). If chunks are still missing, it returns
    `{state: "stalled"}` and parks the remaining paid work (resume
    handles, paid manifest and beacon chunks) in
    `PublishState::stalled`. The new `resume_publish` command finishes
    it with no new quote or payment. `cancel_publish` also drops a
    stalled publish. Stalled publishes are never garbage-collected; they
    are lost on quit, because the handles are not serialisable.
  - **Frontend:** `PublishStalledError` in `autonomiService.ts`.
    `useAutonomiStore.canResume` / `resume` keep a session-only map,
    deliberately not persisted.
  - **UI:** the badge reads "Paid — finish publishing", and the detail
    tab has a "Finish publishing (already paid)" button. Neither needs
    the dialog or a payment.
  - **Shared helper:** the new `composables/PublishRunner.ts` produces
    the toasts for the dialog, badge and detail tab.
  - **Test hook:** `ANTTORRENT_FAULT_STALL_ONCE=1` (debug builds only)
    forces the first publish of a session to stall before its manifest.
  - **Suite:** the devnet suite resumes stalled publishes and reports
    `resumed`.
- **Checks:**
  - `cargo test --lib` 24/24; `cargo check` with zero warnings.
  - `vue-tsc` clean; `npm test` 13 files / 68 tests (3 new: stall then
    resume, a failed resume dropping the offer, a plain failure not
    resumable).
- **Devnet suite on 0.15, 10 nodes.** Every case was byte-identical
  through `retrieve_publish`, with nothing due on re-prepare:

  | Case | Beacons | Chunks | Paid (test ANT) | Note |
  |---|---|---|---|---|
  | small | 1 | 5 | 0.0703 | **injected stall, then resumed: paid once** |
  | hybrid (new) | 2 | 5 | 0.0820 | +0.0117 = exactly one extra beacon |
  | folder | 1 | 5 | 0.0703 | |
  | medium | 1 | 11 | 0.1406 | |
  | mixed | 1 | 42 | 0.5039 | |
  | large | 1 | 81 | 0.9609 | |

  Every figure matches the 2026-11-01 run on 0.14.
- **25 nodes:**
  - `large`: 0.9609, byte-identical, nothing due.
  - `merkle`: 1.5234 (the same as 2026-11-01), byte-identical — **but
    nothing due FAILED** (next bullet).
  - `multibatch`: stopped before paying, at the owner's request to
    finish early.
- **Finding — Merkle publish leaves 2 of 121 content chunks below the
  "already stored" threshold. OPEN, must be investigated before any
  Merkle publish on mainnet.**
  - **Re-prepare right after the publish:** 120/122 stored, 2 wave
    payments due.
  - **Fresh prepare 30 minutes later** (new infohash): 119/122 stored —
    the new manifest plus the same 2 content chunks.
  - **Yet retrieval is byte-identical.** So those chunks exist on at least
    one node, but on fewer than the quote's existence check counts as
    stored.
  - **Not seen on 2026-11-01** (0.14, non-resumable Merkle finalize, same
    case, nothing due). Suspects:
    - the switch to `finalize_upload_merkle_multi_resumable` reporting
      `Complete` with chunks short of quorum;
    - ant-node 0.24 / ant-protocol 6 behaviour;
    - devnet replication.
  - **Next step:** find which 2 chunks and how many close-group peers
    hold each. Then run the same case through the non-resumable call on
    0.15 to separate the suspects.
- **Item 4 — publish through the real dialog: PASSED on devnet.**
  - **Setup:** qBittorrent's own torrent creator (`/torrentcreator/addTask`,
    `format=hybrid`, seeding from source) made a 3-file hybrid torrent.
    qBittorrent reported both infohashes and 100% progress.
  - **Driven:** the UI was clicked through over WebView2 DevTools: the
    row's "Publish to Autonomi" chip, the quote `0.08 ANT`, Publish
    disabled until attested, then attest and Publish.
  - **Result:** pin `pinned` at a cost of 0.0820 (two beacons), success
    toast, row badge "Published", `retrieve_publish` byte-identical for
    all 3 files, no page errors.
  - **Driver:** the script was a throwaway in the session scratchpad.
    Worth committing a cleaned-up version as `scripts/devnet-ui-publish.mjs`.

## 2026-11-07 — owner answers and new findings (docs only)

- **Beacon for hybrid torrents: write both beacons** (v1 and v2).
  - **The owner delegated this choice:** nothing is published yet, so
    there is no compatibility constraint.
  - **Why both:** a downloader with no seeds has only what is in its
    magnet or index entry. Today that is usually the v1 `btih`; in future
    it will increasingly be v2. Writing both covers either.
  - **Cost:** one extra raw chunk per hybrid publish.
  - **Other torrents:** pure v1 and pure v2 torrents write their one
    beacon, as now.
  - **To change:** `beacon_bytes` in `publish_ops.rs` currently picks v1
    only. Implement before the first mainnet publish, then re-run the
    devnet suite.
- **Our qBittorrent is the libtorrent 1.2 build**
  (`qbittorrent_5.2.2_x64_setup.exe`, not the `_lt20_` one).
  - **Effect:** libtorrent 1.2 has no BitTorrent v2 support, so hybrids
    load as v1 only (`infohash_v2` empty), and pure-v2 torrents do not
    load.
  - **Fix:** switch to an lt20 build (qBittorrent 5.3.0 makes it the
    default). This is a qBittorrent bump, so re-run the Phase 2c probes.
- **node2 was removed by the owner** (not left running deliberately). Its
  54 GB data dir remains in `%APPDATA%\ant\nodes\node-2`. Re-enable only if
  Phase 7's earnings-source spike needs it. `paid_list.mdb` can be read
  offline from that dir, and the on-chain balance needs no running node.
- **Wallet:** the owner has a funded phone wallet for mainnet acceptance.
- **Platforms (owner, 2026-11-07): finish everything on Windows first.**
  Linux comes next, then macOS. Test machines: WSL2 on the dev PC for
  Linux, and the owner's Mac Mini M1 for macOS. An Apple Developer account
  will come "in due course". The multi-platform path, assessed 2026-11-07:
  - **CI:** port ant-ui's `release.yml` matrix (it ships all three OSes).
  - **Linux qBittorrent:** use `userdocs/qbittorrent-nox-static`, which
    has pinned static builds with libtorrent 2.0.
  - **macOS qBittorrent:** build qbittorrent-nox from source in CI. There
    is no reliable prebuilt.
  - **Unix PID check:** `sidecar::is_pid_running` checks liveness only on
    Unix. Add an image-name check via `sysinfo`.
  - **Phase 2c probes:** re-run them on each OS.
  - **Signing:** macOS needs signing and notarization. Windows can ship
    unsigned, with SmartScreen warnings.
- **Upstream moved on 2026-11-05:** ant-cli 0.3.13, ant-core 0.15.0,
  ant-protocol 6.0.0 and ant-node 0.24.0, with RustSec fixes. Bump before
  mainnet acceptance. Also: qBittorrent 5.2.4 / 5.3.0, and x0x is at
  v0.48.1 (we pin 0.27.0).

## 2026-11-01 — Autonomi review and discovery decision

Reviewed what Autonomi shipped since our 2026-09-27 pin. (The decisions
below were docs-only; the code work that followed is recorded under
"What is left in Phase 6".)

**We are four releases behind, and the protocol moved twice.** Current is
**ant-core 0.14.0** (2026-10-22) with **ant-cli 0.3.12** (2026-10-23);
ant-protocol went 3.x → **5.x** and the matching ant-node 0.20 → **0.23.1**.
Mainnet nodes self-upgrade, so mainnet acceptance on 0.10 would test a stack
nobody runs. **The bump is now step 1 of what's left in Phase 6** (below).
Releases in between, from the ant-client CHANGELOG:
- 0.3.9 / core 0.11 — **native pointers** (ADR-0016 in `ant-node`), with an
  external-payer path (`pointer_sign_*`, `prepare_pointer_payment`,
  `pointer_put_paid`). Browser WebRTC bootstrap list.
- 0.3.10 / core 0.12 — pointer quorum fixes; licence texts and third-party
  notices ship in the release archives (useful for §9.7).
- 0.3.11 / core 0.13 — pointer transfer (ADR-0018); **file manifests and
  `ant://` links** (ADR-0006); upload history.
- 0.3.12 / core 0.14 — per-file SHA-256 on uploads and manifests;
  reads spread across the close group; rustls security fix.

**WebRTC changes nothing in our architecture.** It is the browser client (WASM
over WebRTC Direct, `ant-browser-sdk`); our native client in Tauri is the
better fit, and a WASM client in the webview would cross the Tauri-bridge
boundary. Two optional ideas for later: a browser download page for shared
`ant://` links, and a WebRTC port option for our nodes in Phase 7.

### Decision 1 — per-publisher pointers replace EBR (owner, 2026-11-01): RECORDED

Each publisher owns one pointer heading their own certificate chain; the EBR
layer, community tip, community chain and merge certificates are gone. Spec
**§8.0** holds the design and governs older §8 text; Phase 9a is superseded,
Phase 9b's brief is amended. Downsides checked against ADR-0016/0018 and
accepted, all recorded in §8.0: no permanent global entry point for a fresh
install with no gossip peers (the POC was already in this position); no
direct infohash → address lookup (an open-write pointer is hijackable, so
the per-infohash register has no safe replacement); one paid pointer state
per publish (vs 65 chunks per EBR write); key loss or compromise is
permanent; the primitive is a month old.

Two follow-on questions:
1. ~~**Keep or drop the per-pin wallet `personal_sign`?**~~ **DROPPED
   (owner, 2026-11-01)**, overriding the signing step of CLAUDE.md's
   "do not deviate" certificate rule. Certificates lose `signer_address` /
   `signature` and gain `publisher`. A publish now asks the wallet only to pay.
   Recorded in spec §4.2 and CLAUDE.md.
2. **Do target wallets sign deterministically?** Investigated 2026-11-01,
   findings in spec §8.0:
   - Confirmed deterministic from source: Ledger, Trezor and Trust Wallet,
     plus everything built on viem / ethers v6 (`noble-curves` defaults).
   - Confirmed deterministic by test (snaha/swarm-id): MetaMask and Coinbase
     Wallet in EOA mode.
   - Not deterministic, and caught by the signer-address check:
     smart-contract and passkey wallets.
   - Probably not deterministic: MPC wallets.

   Nothing guarantees determinism stays true across wallet updates.
   Mitigation **adopted 2026-11-01** — see Decision 3 below.

This also closes W@tch item 1 below (adopt the signed-head shape, but with the
head on Autonomi, which fixes x0x's no-store-and-forward gap), and reshapes
item 2 into open question 1 above.

### Decision 2 — hybrid manifest instead of tar-only (owner, 2026-11-01): RECORDED

Spec §4.1 holds the design.
- **The format.** Each publish is an ADR-0006 `.ant` manifest stored as one
  raw chunk; that chunk's address is the torrent's address. Files ≥ 128 MiB
  are published individually; all smaller files go into one deterministic tar
  bundle, using the existing packer.
- **Why not pure per-file.** A pure per-file manifest was rejected on cost:
  every file costs at least ~4 chunks, which multiplies the cost of
  many-small-file torrents (e.g. ~1,400 ANT vs ~1 ANT for 5,000 tiny files).
- **Hybrid cost against tar-only:** +1 chunk, plus ≤ 5 chunks per
  stand-alone file. That is ≤ ~16% worst case on a file just over the
  threshold, and ~1% on a typical season pack. The chunk model was checked
  against the 2026-09-27 devnet counts (20 MiB → 10 chunks, 300 MiB → 80).
- **The cost holds only if each upload pays the cheaper mode** (wave-batch
  vs Merkle), because ant-core's `Auto` Merkle rounds up to a power of two.
  That is now a rule, which also closes Phase 6 item 5.
- **Bad filenames are not a showstopper.** A deterministic sanitiser
  (`anttorrent-paths-v1`) renames entries to pass ADR-0006's portable path
  rules. The retriever re-applies it to the torrent's file list, so no rename
  table is stored.
- **Accepted caveats:** ADR-0006 is still Proposed and upstream defers
  on-network manifests (we store ours ourselves); selective downloads verify
  only the v1 pieces wholly inside the chosen files.

### Decision 3 — publisher-key safeguards (owner, 2026-11-01): RECORDED

All five safeguards in spec §8.0 are adopted and mandatory in Phase 9b:
- sign twice at enrolment and compare (normalising `v`);
- require the signature to recover to the connected wallet's address;
- otherwise use a random seed with a mandatory backup;
- offer the backup to everyone;
- record the pointer address.

## Where we are

**Phases 1, 1.5, 2a, 2b, 2c, §5.0a re-parenting and Phases 3, 4 and 5 are all
complete and verified. Phase 6 (live Autonomi backend) is in progress.**

The tree is **VueTorrent v2.9.0** (Vite + Vue 3 + Vuetify 3) with ant-ui's
`src-tauri/` on top, re-parented **in place** — Phase 1–2c history, `origin`
and the branch structure all survive, and the `vuetorrent` remote stays
configured for deliberate upstream merges. The UI is upstream VueTorrent
(252 files under `src/`); only 11 files there are ours, and most are not UI.

Verified green: `vue-tsc` · `npm run build` → `vuetorrent/public` ·
`npm test` **12 files / 61 tests** · `cargo check` (last run Phase 3; no Rust
changed since) · §5.0a step 7 on all nine identity-asserting criteria · Phase 3
live in the running app · Phase 5 driven end-to-end in a browser (see below).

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

## Phase 5 — COMPLETE (2026-09-27)

Frontend only, stub data, no Rust changes.

**Owner decision: AntTorrent only publishes.** Early in the session the owner
chose "both doors" (private Upload + separate public Publish) on my
recommendation, then rightly questioned it: the purpose of storing a torrent
on Autonomi is that *others* can download it when no one seeds, and a private
upload cannot serve anyone else until its data map is published — at which
point it is public anyway. The private path was removed before commit.
Recorded as a resolved block under §3.5 of the spec and in CLAUDE.md. This
closes W@tch item 3 below and the "does a private upload write a beacon?"
question it had raised.

### What was built

| Brief item | Where | Notes |
|---|---|---|
| (1) Autonomi column | `components/Autonomi/AutonomiBadge.vue`, wired into `TableView.vue` (rightmost column, teal header) **and** `ListTorrent.vue` / `GridTorrent.vue` | List is VueTorrent's default view, so a table-only column would be invisible to most users. States: blank while downloading · `Publish to Autonomi` · `Publishing…` · teal `Published` · `Interrupted — retry` · `—` for error/missing-files |
| (2) Sidebar filters | `Navbar/SideWidgets/AutonomiFilter.vue`; state in `useAutonomiStore`; one clause in `stores/torrents.ts` | `Published (n)` / `Not published (n)`. Shows in the app-bar active-filters chip like the built-in filters |
| (3) WalletButton | `components/Autonomi/WalletButton.vue`, far right of `TopContainer.vue`; mock `stores/wallet.ts` | Shows `0x1234…5678 12.50 ANT` when "connected". Phase 6 swaps the store internals |
| (4) Confirm dialog | `Dialogs/PublishConfirmDialog.vue`, with `Autonomi/PinSummary.vue` + `composables/PinDetails.ts` | Name, file/folder, size, file count, quote to 2 dp, insufficient-balance block, wallet-connect prompt that resumes the flow; the safety-wall ceremony (below) |
| (5) AutonomiDetailTab | `TorrentDetail/AutonomiDetailTab.vue`, tab added in `pages/TorrentDetail.vue` | Status, permanent address + copy, publish date; Publish / Retry button when not yet published |
| (6) Published count | `Navbar.vue` sidebar footer | VueTorrent has no status bar; the footer under the torrent count is its equivalent |

Plus: right-click `Publish to Autonomi…` on a single completed, unpublished
torrent; teal `autonomi` theme colour; all strings in
`src/locales/autonomi.en.json`.

**The ceremony** (safety wall): a per-item rights attestation, unticked every
time the dialog opens; a typed `PUBLISH` on the user's first publish
(`hasPublished`, persisted); no Autonomi action for a multi-selection; the
dialog states plainly that content becomes public, that node operators can
find it, and that Autonomi has no takedown.

### Deviations from the brief, with reasons

1. **The confirm dialog is `PublishConfirmDialog.vue`**, not
   `PinConfirmDialog.vue`, and the UI says "Publish" / "Published" rather than
   "Pin" / "Pinned" — the safety wall's word discipline. Store status names
   stay as the spec has them.
2. **The detail tab shows for every completed torrent, not only published
   ones**, so there is a second, non-badge place to publish or retry from. A
   deep link to the tab of a torrent without one falls back to Overview.
3. **Component paths follow VueTorrent's folders** (`components/Autonomi/`,
   `components/Dialogs/`, `components/TorrentDetail/`) rather than §5.3's flat
   `src/components/X.vue`. §5.3 also says follow VueTorrent's conventions; the
   folders are that convention.
4. **Status copy counts torrents, not "file(s)"**: `pinnedCount` counts
   torrents, and a torrent can be thousands of files.
5. **The publish runs in the store** (`useAutonomiStore.publish()`), not the
   dialog, so it survives the dialog closing. The dialog closes on confirm and
   a toast reports the outcome.
6. **No cost is recorded on success.** `markPinned`'s `cost` means *paid*; the
   stub only has a quote, and writing an estimate as if it were paid would be
   wrong. Phase 6 must return the paid cost from the publish call.
7. **"Interrupted — retry", not "resume"** — §3.7/§9.2 still has resumption
   as an open question.
8. **Approval copy says "your wallet may ask you to confirm more than once"**,
   which is true under either answer to §4.4's open question.
9. **"Available on Autonomi" (filter and badge) not built** — it needs the
   discovery store's beacon cache, which does not exist until Phase 9.
10. **`autonomiService.uploadPath()` was renamed `publishPath()`** — the name
    now says what it does. Phase 4's note that Phase 6 "keeps the signatures"
    applies to `publishPath` and `getQuote`.

### How it was verified

`vue-tsc` clean · `npm test` 12 files / 61 tests (2 new store tests: a publish
running through to `pinned` and recording the first publish, and the list
filter through the real torrents store) · `npm run build`.

**Driven in a real browser:** Vite in `-m demo` mode (VueTorrent's
`MockProvider`, no qBittorrent) under headless Edge via `playwright-core`,
with polling paused and four mock torrents forced to 100% (the mock never
produces exactly 1, and its torrent objects are frozen). Confirmed: badges
appear only on completed torrents; the badge opens the full Publish dialog;
Publish stays disabled with no wallet, then shows `Estimating cost…` →
`0.05 ANT`, stays disabled through quote-only and attestation-only, enables
only on `PUBLISH`; confirm → `Publishing…` → `Published` + toast + footer
count; a second publish (via right-click) has no typed field but still needs
the attestation; the right-click entry is absent for a published torrent and
for a multi-selection; the sidebar filter narrows the list; the table's last
header is `Autonomi`; the detail tab shows the address, or the Publish
button when unpublished; pins, `hasPublished` and the wallet survive a
reload. No page errors.

**Not verified:** inside the Tauri shell against the real qBittorrent sidecar.
Nothing here touches the transport, but the first `tauri dev` run should
click through one publish by hand. The dev server also logs a
`TypeError: isFunction is not a function` from Vite's pre-bundled Vuetify
chunk (`VDefaultsProvider`); it comes from `node_modules/.vite/deps`, not
`src/`, the app renders normally, and the production build is unaffected.
Not investigated further.

## Phase 6 — IN PROGRESS (started 2026-09-27)

**Built and compiling; prepare/quote verified against mainnet; payment and
storage not yet exercised.** Nothing in this phase has spent ANT.

### Owner decisions taken this session

1. **ant-core 0.10.0, not 0.5.1.** The brief's "bump to 0.5.1" was stale:
   ant-core stopped being git-tagged after 0.5.1 and is published to crates.io,
   where it had reached **0.10.0** (2026-09-24, paired with daemon
   `ant-cli-v0.3.8`). On 0.5.x an external-signer Merkle upload was capped at
   256 chunks (≈1 GiB) and a Merkle finalize could return `Ok` with failed
   chunks — i.e. report a paid, unretrievable publish as success. Bumped crate,
   `evmlib` (0.9 → 0.10) and daemon together.
2. **Folders are published as a deterministic tar.** ant-core 0.10 has no
   directory upload (`dir_upload_public` is a 1.0 API). Recorded in §4.1.

### What was built

**Rust** (`src-tauri/`):
- `Cargo.toml`: `ant-core = "=0.10.0"` (crates.io), `evmlib = "0.10"`, plus
  `tar`, `bytes`. `scripts/download-sidecar.*` pinned to `ant-cli-v0.3.8`;
  the binary in `binaries/` was re-downloaded and reports `ant 0.3.8`.
- `autonomi_ops.rs`: adapted to 0.10's multi-batch external Merkle API
  (`SerializedMerkleBatch`, `finalize_upload_merkle_multi`); **0-peer connects
  now report `Failed`** via `network_health()` (the ⛔ W@tch item); bootstrap
  seeds parsed with ant-core's own parser — the 0.3.8 release changed the
  file's format and broke the old hand-rolled one on first launch.
- **New `publish_ops.rs`**: `prepare_publish` (tar if folder → public
  prepare → beacon quote → parked), `confirm_publish` (finalize content, then
  and only then store the beacon), `cancel_publish` (releases + deletes the
  tar), `wallet_publish` (direct-key one-shot, currently unused by the UI).
  4 unit tests, including one pinning the beacon address to the chunk stored
  on mainnet in Phase 1.5.

**Frontend** (`src/`):
- `autonomi/autonomiService.ts`: stubs replaced by `preparePublish` →
  `completePublish` (pays via the ported `payment.ts`, then `confirm_publish`)
  → `cancelPublish`. Falls back to stubs outside Tauri, so the browser demo
  still works.
- `autonomi/connection.ts` + `stores/autonomiNetwork.ts`: start the client on
  launch (non-blocking), read a devnet manifest if one exists, surface status.
- `autonomi/wallet.ts` + `stores/wallet.ts`: WalletConnect via Reown AppKit on
  mainnet; on a devnet the manifest's Anvil key signs locally **through the
  same external-signer code** as mainnet. Live ANT balance, refreshed every 30 s.
- Publish dialog: the quote is now a *prepared* publish (cost shown before
  paying; "up to" for Merkle), released if the dialog closes unpaid; shows
  "Connecting to Autonomi…" / the real failure reason.

### Bugs found in inherited code

- **`payment.ts` could never have paid.** It called `getDevnetAccount()`, which
  ant-ui got from a Nuxt auto-import that never came across: a guaranteed
  `ReferenceError` on the first line of every payment. Now an explicit hook.
- **Our `vue-tsc` gate did not catch it**, because `vue-tsc` only reached files
  something imports and nothing imported `payment.ts` yet. Plain `tsc` flags
  it. Treat "vue-tsc clean" as covering *imported* code only.
- **The WalletConnect metadata presented AntTorrent as "Autonomi — Autonomi
  Node Manager" on autonomi.com** — another organisation's identity on the
  user's phone. Now "AntTorrent". The WalletConnect **project ID is still
  ant-ui's** (see loose ends).

### How it was verified

`cargo test --lib` 10 passed · `cargo check` clean · `vue-tsc` clean ·
`npm test` 61 passed · `npm run build`.

**Live, against mainnet, paying nothing:** the real app under `tauri dev`
(driven over WebView2's DevTools port with `playwright-core`) connected with
the embedded 0.10 client (5 peers), then `prepare_publish` on a two-file test
folder returned: `is_folder: true`, 4 chunks (3 + public DataMap),
wave-batch, 4 quote payments, **≈0.29 ANT** (≈0.07 ANT per chunk — even tiny
publishes cost something), public address known up front, and **zero beacon
payments** because that beacon already exists from Phase 1.5. Preparing took
71 s. `cancel_publish` removed the parked upload and deleted the tar.

### Devnet publish test — PASSED (2026-09-27)

The full publish path — prepare, pay through `payment.ts` with the devnet key
standing in for the phone, store content, store beacon — ran on a local
devnet through the app's own `autonomiService`, then was verified
independently: download by public address and compare bytes, and re-prepare
the same content to prove every chunk *and the beacon* are stored (zero
payments due).

| Case | Mode | Chunks | Cost (test ANT) | Round-trip |
|---|---|---|---|---|
| 100 KB file | wave-batch, 1 tx (content + beacon) | 4 | 0.059 | byte-identical |
| Folder (2 files, nested) | wave-batch, 1 tx | 4 | 0.059 | tar extracts to identical files; re-pack gives the same address |
| 20 MB file (the ⛔ >12 MiB shrunk-map case) | wave-batch, 1 tx | 10 | 0.129 | byte-identical |
| 300 MB file | wave-batch (10-node devnet) | 80 | 0.949 | byte-identical |
| 300 MB file | **Merkle**, 2 tx (batch + beacon) | 80 | 1.512 — quote "up to 1.51" matched | byte-identical |

**Bug found and fixed — the Merkle payment could not work.** ant-ui's ported
`payForMerkleTree` approved the most expensive pool's *sum* (0.1875 ANT here),
but the PaymentVault charges `median16(prices) × 2^depth` (1.5 ANT at depth 7),
paid to 7 winners; the first per-node transfer (1.5 / 7) reverted with
`ERC20InsufficientAllowance`. Nothing was spent — the revert happened before
any transfer, and the flow released the prepared publish as designed. Fixed
with `merkleWorstCaseAtto` in `payment.ts` (mirrors evmlib's
`estimate_merkle_payment_cost`), used for both the approval and the dialog's
"up to" figure; `payment.spec.ts` pins it to the devnet numbers. The same bug
made the quoted Merkle cost **8× too low**.

**Other findings:**
- The shrunk-data-map concern (⛔ W@tch) does **not** bite on ant-core 0.10's
  public path: the 20 MB and 300 MB files were retrieved intact by their public
  address.
- Merkle needs **16 peers** for a candidate pool; below that ant-core silently
  falls back to wave-batch. The `small` devnet (10 nodes) therefore never
  exercises Merkle — use `-Preset default` (25 nodes) for that.
- `minimal` (5 nodes) cannot store at all: the close group is 7.
- Merkle was **dearer** than wave-batch for the same 80-chunk file here
  (1.5 vs 0.94 test ANT): with 80 chunks the tree rounds up to depth 7 (128
  leaves). ant-core picks the mode (`PaymentMode::Auto`); whether AntTorrent
  should override it to save users money is an owner question, not decided.
- Timings on the devnet: 300 MB took ~4 min to prepare and ~8 min to store.

**Also fixed in `scripts/devnet.ps1`:** a fixed `-BasePort 21000` (the random
base port can hit a Windows-reserved UDP range, which killed node 0 on one
start) and a dedicated `--data-dir` that `stop` deletes.

**Mistake on my part, recorded for the owner:** while clearing devnet
leftovers I deleted `%APPDATA%\ant\data` without listing it first. That is
ant-node's *default* root, used by ant-devnet but potentially by any
`ant-node` run without an explicit root. node2's data is separate
(`%APPDATA%\ant\nodes\node-2`) and was confirmed intact; whether the deleted
folder held anything predating today's devnet runs is unknown.

### What is left in Phase 6

0. ~~**Bump to ant-core 0.14.0 / ant-cli 0.3.12 / ant-node 0.23.1.**~~
   **DONE 2026-11-01.**
   - **Builds:** compiled with no code changes; one evmlib (0.10.0,
     unchanged); `cargo check` gives zero warnings; `cargo test --lib`
     10/10; `vue-tsc` clean; `npm test` 13 files / 65 tests.
   - **Runtime:** the running daemon reports `ant 0.3.12`.
   - **Changelog:** 0.3.9–0.3.12 has no changes to the native prepare,
     finalize, Merkle or quoting calls we use. `bootstrap_peers.toml` gained
     the browser's `webrtc` list; we read `quic`, which is unchanged.
   - **Devnet suite re-run green.** It ran through the running app's own
     `autonomiService` (so `payment.ts` pays with the devnet key, the same
     external-signer path as mainnet), driven over WebView2 DevTools. Each
     case downloads by address and compares bytes, then re-prepares to prove
     content and beacon are stored:

     | Case | Devnet | Mode | Chunks | Paid (test ANT) | Round trip | Nothing due |
     |---|---|---|---|---|---|---|
     | 100 KB file | 10 nodes | wave-batch | 4 | 0.0586 | identical | yes |
     | Folder (2 files, nested) | 10 nodes | wave-batch | 4 | 0.0586 (+0.0117 beacon re-run) | tar extracts identical | yes |
     | 20 MiB file | 10 nodes | wave-batch | 10 | 0.1289 | identical | yes |
     | 300 MiB file | 10 nodes | wave-batch | 80 | 0.9492 | identical | yes |
     | 300 MiB file | 25 nodes | Merkle, 2 tx | 80 | 1.5117 (quoted "up to 1.51") | identical | yes |

     Every figure matches the 0.10 run of 2026-09-27 exactly. Timings:
     300 MiB ≈ 11–12 min end to end.
   - **Re-publishing already-stored content under a new infohash** paid only
     for the new beacon (0.0117), confirming content deduplication.
   - The suite is committed as **`scripts/devnet-publish-suite.mjs`**
     (`playwright-core` 1.56.1 added as an exact dev dependency; it attaches
     to the app's WebView2 and downloads no browsers). Run steps are in its
     header.
0b. ~~**Implement the hybrid manifest publish format and the
   cheaper-payment-mode rule.**~~ **DONE 2026-11-01** (spec §4.1, "As
   built" and "Implemented" notes).
   - **What was built.** New `publish_layout.rs` (sanitiser, layout, chunk
     model, mode rule, memory budget, bundle; 13 unit tests). Rewritten
     `publish_ops.rs` (multi-part prepare/confirm, manifest chunk with
     public-file fallback, new `retrieve_publish`; `wallet_publish`
     removed). Frontend: `autonomiService.ts` takes qBittorrent's file list
     from `PinDetails.ts`, pays every Merkle batch then one combined
     wave-batch call, and counts wallet confirmations per 256 payments.
   - **Checks:** `cargo test --lib` 24/24, `cargo check` with zero warnings,
     `vue-tsc` clean, `npm test` 65/65.
   - **Change made while building, owner-approved.** "Pay the cheaper
     mode" runs inside a per-publish memory budget, because forced
     wave-batch holds every chunk in RAM until stored. The budget is 25% of
     available memory, clamped to 64–512 chunks.
   - **Devnet suite, all byte-identical through `retrieve_publish`, all
     nothing-due on re-prepare:**

     | Case | Devnet | Parts | Mode | Chunks | Paid (test ANT) |
     |---|---|---|---|---|---|
     | small (100 KiB) | 10 | bundle | wave-batch | 5 | 0.0703 |
     | folder (2 files) | 10 | bundle | wave-batch | 5 | 0.0703 |
     | medium (20 MiB) | 10 | bundle | wave-batch | 11 | 0.1406 |
     | mixed (130 MiB + 3 small incl. 2 bytes) | 10 and 25 | standalone + bundle | wave-batch | 42 | 0.5039 |
     | large (300 MiB) | 10 and 25 | standalone | wave-batch (rule) | 81 | 0.9609 |
     | merkle (490 MB) | 25 | standalone | Merkle, 2 tx | 122 | 1.5234 |

     - **The manifest's measured cost is exactly the +1 chunk the spec
       predicted** (5 vs 4, 11 vs 10, 81 vs 80).
     - **On 25 nodes the rule cut the 300 MiB publish from 1.512 to 0.961
       test ANT (−36%).** ant-core's `Auto` would have paid Merkle, rounded
       up to 128 leaves.
     - **The 490 MB case shows the other side of the rule:** 121 chunks
       bill 128 leaves (+6%), within tolerance, so Merkle is kept and no
       memory budget is used.
     - **Temp files:** no bundle or manifest files were left in the app
       cache.
   - **Not yet done:**
     - **Sanitiser names on real disk:** names that need sanitising (`:`,
       `?`, `CON.txt`) are covered by unit tests only, because Windows
       cannot hold those names on disk. They should also be exercised from
       a Linux-made torrent.
     - **`ant manifest download` interop:** we store the manifest as a raw
       chunk; the CLI needs `ant chunk get` first. Not yet checked.
     - **The UI path:** a publish clicked through the dialog with a real
       qBittorrent torrent (item 4) is still outstanding.
1. **Mainnet acceptance** with a real WalletConnect wallet on the owner's
   phone and a small ANT balance: publish a small single-file and a small
   folder torrent through the actual Publish dialog, confirm the beacon exists
   (`ant chunk get <beacon>`), and that `download_public(address)` returns the
   content. The WalletConnect/AppKit path itself has not run yet — devnet signs
   locally.
2. **Resumable finalize.** A `PartialUpload` currently surfaces as an error
   ("your payment may have been taken"), which is honest but leaves the paid
   chunks unrecovered. ant-core 0.10 has `finalize_upload_resumable` /
   `finalize_resume` to store the remainder against the same payment — adopt
   it before mainnet use by anyone but the owner. (2026-11-01: ant-client
   PR #186 shares native upload *payment recovery* with the browser client;
   check what 0.14 offers before writing our own.)
3. **Multi-batch Merkle (>256 chunks, ≳600 MB)** — the loop over batches is
   written but only single-batch has run.
4. **Publish through the UI** with a real completed torrent in qBittorrent —
   the devnet tests called the same service the dialog uses, not the dialog.
5. ~~Owner question: override ant-core's payment-mode choice when wave-batch is
   cheaper?~~ **RESOLVED 2026-11-01 — yes, always pay the cheaper mode**
   (spec §4.1 point 5); built as part of item 0b.

**Assumption to confirm:** a hybrid (v1+v2) torrent's beacon uses the **v1**
infohash, so v1-only clients can find it; pure-v2 torrents use v2. The spec
does not say which.

## W@tch review (2026-08-31) — open items for the owner

`Autonomi_Apps_Reference_v5.md` was reviewed against this project. The binding
facts are in CLAUDE.md. Three items touch decisions the spec marks **settled**,
so they are raised here rather than changed unilaterally:

1. ~~**Channels vs our discovery stack (§8).**~~ **RESOLVED 2026-11-01** —
   per-publisher pointers (spec §8.0): the signed-head shape, with the head
   permanently on Autonomi rather than only in gossip. Original note: W@tch ships "signed head record on
   a replicated x0x topic" — `{seq, manifest_address, sig}` in a CRDT KV store
   on a topic derived from a public identity key, subscribers ignoring anything
   not signed by that key. Two of our assumptions weaken: gossip is **less
   ephemeral** than §8 assumes (a late joiner gets the head from *any* online
   subscriber, so the publisher need not be online), and signing the head
   **transitively signs the content**. Residual gap: x0x has **no
   store-and-forward** — if every peer is offline the pointer is unreachable,
   which is exactly what our append-chain covers. Decision: does Phase 9b adopt
   the Channels shape, or keep the chain as designed?
2. ~~**The pin certificate (CLAUDE.md, "do not deviate").**~~ **RESOLVED
   2026-11-01** — the per-pin `personal_sign` is dropped (spec §4.2); the
   certificate itself stays, one standalone chunk per pin, after the content.
   Original note: Our rule is one
   standalone certificate chunk per pin, uploaded after the content. If a signed
   head covers content transitively, part of that machinery may be redundant.
   It is **not** a straight swap — our certificate is permanent and per-pin,
   an x0x head is neither — so the rule stands until you say otherwise.
3. ~~**Public vs private pinning.**~~ **RESOLVED 2026-09-27 — public only.**
   AntTorrent publishes; there is no private upload, because a private upload
   cannot serve other downloaders. See Phase 5 above and §3.5 of the spec.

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

**ant-ui: resolved 2026-12-29 (owner).** No permission is needed from Autonomi,
as long as ant-ui is properly attributed (`README.md`,
`THIRD_PARTY_NOTICES.md`). The earlier concern, kept for context:

~~**Still open:**~~ `ant-ui` (the whole of `src-tauri/`) ships **no licence file**.
That is a separate problem the GPL decision does not solve — you cannot
relicense someone else's code, and a GPL-2-only grant would be outright
incompatible. ~~Settle with WithAutonomi **before the first distributed build**.~~

## Live experiment — STOPPED (node2 removed by the owner before 2026-11-07; see that day's entry)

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
(2026-12-29: once plan PR 8 lands, starting the app no longer starts a daemon,
so use `ant node daemon start`.)
Note there is also a separately installed `antd.exe` under
`C:/Program Files/Autonomi/antd/`; it is **not** the supervisor —
`daemon.pid` pointed at our sidecar.

## Loose ends, none blocking

- ~~**The app could start disconnected from qBittorrent, reporting "rejected
  the stored credentials".**~~ **FIXED 2026-11-01.**
  - **Cause:** a startup race. Rust starts qBittorrent in `setup()`, in
    parallel with the webview loading. `sidecars.ts` logged in as soon as
    the page loaded, often before qBittorrent listened. The auth store
    swallowed the connection error, the store blamed the credentials, and
    nothing retried, so the app stayed disconnected for the session.
  - **Second race, same cause:** the port read could be stale if startup
    moved to a fallback port.
  - **Fix:** `QbitState` now records the startup outcome in a watch
    channel, and a new `wait_for_qbittorrent` command waits for it (at
    most 90 s, worst case about 20 s). `connect()` calls it before reading
    the port or logging in.
  - **Verified live:** cold start reaches `ready` on 18080 with no console
    errors, and a page reload reconnects in under 1 s.

- ~~**qBittorrent showed "Do you want to download 5.3.0?"**~~ **FIXED
  2026-11-01.** `POLICY_KEYS` had been writing `General\CheckForUpdates`,
  which qBittorrent never reads; the real key, from qBittorrent 5.2.2's own
  source, is `[Preferences] Advanced\updateCheck`. The bug went unnoticed
  because nothing newer than 5.2.2 existed until 5.3.0 shipped. Verified
  live: the key is written on launch, and qBittorrent's `MainWindowTitle`
  stays empty with 5.3.0 available. Spec §6's resolved block is corrected.
  (5.3.0 itself is a minor bump with Web API risk — not adopted; see the
  qBittorrent pin note below.)

- ~~**WalletConnect project ID is ant-ui's**~~ Replaced by AntTorrent's own,
  2026-12-11.
- **node2 was not running on 2026-09-27** (no `ant-node` process; the daemon
  was also down). Most likely a machine restart. Not restarted — it would
  re-take the build lock mid-phase. Restart it deliberately when wanted.

- ~~`deep-link` still registers the `autonomi://` scheme~~ Removed 2026-12-11.
- ~~Version skew between `tauri.conf.json` and `package.json`~~ Fixed 2026-12-11: both 0.1.0.
- `.env.development` still points the Vite dev proxy at qBittorrent port 8080. Harmless now that the adapter bypasses the proxy, but misleading.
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
content upload's payment batch (§4.4 — since resolved 2026-09-27). The
payment path has been exercised on devnet at ant-core 0.10; it is
unvalidated on mainnet and on 0.14. Two pointer-era questions were added
2026-11-01 (personal_sign, wallet determinism), both before Phase 9b.

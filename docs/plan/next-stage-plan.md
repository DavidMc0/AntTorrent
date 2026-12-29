# AntTorrent: final plan for the next stage

**Prepared:** 29 December 2026 (GMT), for David McNaught
**Repository:** [github.com/DavidMc0/AntTorrent](https://github.com/DavidMc0/AntTorrent), public, GPL-3.0, branch `main` only
**Baseline revision:** `f9322aa` (`f9322aaa004feb87ff96a5a91a063cae65ec561a`), 12 Dec 2026 13:21 GMT
**Status:** final plan after review by Claude Code (Opus 5.6, three rounds), Gemini, and a fourth Claude round on Gemini's review. Nothing has been built, and no repository was changed. Anything marked **[unverified]** was not confirmed from the code or an upstream source.

---

## 1. Goal and milestones

AntTorrent is a Windows desktop BitTorrent client (a VueTorrent fork inside Tauri, with qBittorrent and the Autonomi daemon bundled) that can also **publish** a completed torrent to Autonomi, so the files stay available after the last seeder leaves.

The product has two milestones:

1. **Client-only preview (formal milestone).** A clean, uncluttered, pleasant Windows torrent client with publishing hidden. It tests the installer, tray, magnet links and everyday experience with ordinary BitTorrent users before any money or wallet is involved. ~~**Ask Autonomi about the ant-ui licence now**, because the answer depends on someone else.~~ **Resolved (David, 29 Dec 2026):** no permission is needed from Autonomi, as long as ant-ui is properly attributed.
2. **Publish and recover, then beta.** A user can publish a completed torrent, seeing the cost first and paying from their own wallet, without risk of paying and losing the publish; copy a share link; and anyone with the **share link** can recover the torrent with zero seeders, verified by qBittorrent, and start seeding.

Today publishing works only on a local test network (devnet). There is no in-app download and no share link. Recovery needs the share link, because a beacon only signals that a publish may exist and carries no address.

### Locked decisions (29 Dec 2026, per Gemini's decision table, checked by Claude in round 4)

| # | Decision | Locked choice | Note |
|---|---|---|---|
| 1 | Manifest format | **A4**: metadata and `format`/`paths` versions inside the manifest | See section 4 |
| 2 | Single small file | **B3+**: if exactly one non-padding file is under 128 MiB (and at least 3 bytes), store it standalone | |
| 3 | `ant` daemon | **Start only on first use; on exit, stop it only if (a) it was not already running before AntTorrent launched and (b) no nodes were started that require it to be left running** (David, 29 Dec 2026) | Kept as the default. Claude verified that Gemini's implementation advice (store a `CommandChild`) cannot work, and objected to stopping unconditionally because the daemon is shared with the official Autonomi app. For the preview and beta the effect is the same: the daemon is not started at launch. Exit rule decided by David on 29 Dec 2026 (see section 9). |
| 4 | Autonomi lookup (R8a) | **On request only, never for private torrents** | Spec R8a must be updated |
| 5 | Public naming | **"Permanent copy"**, with **"Publish"** as the verb | |
| 6 | Default view | **Compact table** | |
| 7 | Client-only preview | **Formal milestone**; ~~ask about the ant-ui licence immediately~~ | Licence resolved by David on 29 Dec 2026: no permission needed, attribution required |

---

## 2. Where things stand at `f9322aa`

- **Publish:** works on devnet. Everything is stored as a public file. Hybrid manifest: files ≥ 128 MiB are standalone; smaller files go in one tar bundle at `.anttorrent-bundle.tar`. The tracker-less `.torrent` is inside the bundle. The manifest's address is the published address. Entry paths are built from **qBittorrent's** file names, so renaming a torrent or file changes the layout.
- **Retrieve:** `retrieve_publish` exists in Rust but is not wired to any UI. It downloads everything, does not check the metadata against an infohash, keeps sanitised names, and does not clean up on failure.
- **Payment:** the frontend pays through the user's WalletConnect wallet. No mainnet publish and no real WalletConnect payment yet.
- **Payment-safety gaps (must be fixed before mainnet).** PR 4 (29 Dec 2026) addresses 1, 2, 3 and 5. Gaps 4 and 6 wait for PR 7:
  1. If a later payment transaction fails, or a receipt wait times out, the code treats it as "nothing paid" and discards the prepared publish (`autonomiService.ts:229-239`, `payment.ts:117-149`).
  2. Saving Settings reloads the page (`Settings.vue:60-68`); so do importing settings (`ImportSettingsDialog.vue:40`) and first setting a backend URL (`Settings.vue:71`).
  3. "Reset settings" calls `localStorage.clear()` (`General.vue:68-72`), wiping the only record of paid publishes.
  4. Records live only in WebView local storage (`backendUrl` is empty).
  5. Prepared publishes expire after 30 minutes even if payment has started.
  6. Resume handles live in memory only (`publish_ops.rs:640-642`): after quitting, a stalled paid publish cannot be resumed for free.
- **"Add stopped" is ignored:** `AddTorrentDialog.vue:60` sends `paused`, but qBittorrent 5.2.2's add API reads only `stopped` (checked in qBittorrent `release-5.2.2` source, `torrentscontroller.cpp:1081`). Recovery must add torrents stopped, so this must be fixed.
- **Padding files:** qBittorrent builds its file list by skipping padding files (`torrentinfo.cpp:53-57`), so its `index` is the position in the list without padding files.
- **Daemon:** started on every launch with `std::process::Command` running `ant node daemon start`, a short-lived launcher that starts the real daemon detached. There is no `CommandChild`. `stop_daemon_internal()` (`lib.rs:421`) already stops it safely through ant-core. The daemon folder `%APPDATA%\ant` "is shared on purpose: both apps use one daemon" (`CLAUDE.md`). Nodes outlive the daemon but rely on it to restart them after a crash or upgrade.
- **CI:** frontend only, on Ubuntu. The binary is `ant-gui.exe`, the same name as the official app. The qBittorrent installer download has no checksum.
- **Desktop:** no tray; closing the window stops qBittorrent. No magnet/.torrent association found. A full-window drop overlay exists (`DnDZone.vue`) but may not work inside Tauri on Windows **[unverified]**. `user-select: none` is already applied app-wide (`App.vue:135`). Esc already returns from the detail page to the list, but the list jumps to the top (`Dashboard.vue:190`).
- **Tests:** Vitest, 31 Rust `#[test]` functions, and a devnet suite driving the app through WebView2.

---

## 3. Constraints

- Reviewers and agents are read-only unless David asks. Cloud agents work on branches and open pull requests for David to review, ideally from his phone.
- No secrets in CI or cloud agents: never wallet keys, seed phrase, WalletConnect secrets or the updater signing key. Automated network tests use throwaway devnet keys only.
- Windows first. Stay on stable SDK (ant-core 0.17.0 / ant-cli 0.5.0). Public files only. Publish only, always public, keeping the safety wall (one torrent at a time, rights attestation, typed confirmation on first publish).
- qBittorrent Web API calls originate in the Vue service layer; no torrent logic in Rust (`CLAUDE.md`).
- Clean and honest UI: no ads, offers, nags or upsell prompts. Legitimate content only.

---

## 4. Format: "AntTorrent publish v1" (locked: A4 + B3+)

Keep the hybrid manifest and ADR-0006 encoding, and change these before the first mainnet publish:

1. **Metadata and versions inside the manifest** as one extra top-level field:
   ```text
   { name, torrent, entries,
     anttorrent: { format: 1, paths: 1, metadata: <tracker-less .torrent bytes> } }
   ```
   Encoding rules: canonicalise with ant-core first; wrapper fields in the order `name`, `torrent`, `entries`, `anttorrent`, with the same "omit when absent" rules; no hash maps or `#[serde(flatten)]`; mark `metadata` with `serde_bytes`; make `rmp-serde` and `serde_bytes` direct dependencies. Commit a golden-bytes test, and check that the wrapper without the extra field equals `Manifest::encode()`. If the golden test ever fails after an SDK upgrade, decide deliberately; existing publishes stay readable at their old addresses.
   Reading: run ant-core's decoder first (size, depth and path limits), then decode the same bytes into the wrapper. **Never re-encode a fetched manifest.** Limit metadata size (for example 32 MiB) with a clear error.
2. **Entry paths come from the verified metadata**, not qBittorrent's names. Use qBittorrent only to locate files on disk. Apply `anttorrent-paths-v1` to metadata paths and strip the root folder by the metadata's own name.
3. **Bundle only when needed.** If exactly one non-padding file is under 128 MiB and at least 3 bytes, store it standalone. Otherwise small files go in `.anttorrent-bundle.tar`. `PlannedFile::standalone()` tests size alone today, so the decision must be made for the whole layout. Decide before mainnet whether to keep reserving the `.anttorrent` folder name.
4. **Hybrid layout and 128 MiB threshold stay.**
5. **Share link:** `magnet:?xt=urn:btih:<v1>[&xt=urn:btmh:1220<v2>]&dn=<name>&x.as=<manifest address>`, built only from infohash, name and address, never copied from qBittorrent's magnet (which can carry private tracker URLs). **[unverified]** `btmh` form against a real hybrid magnet. Add also accepts a bare 64-hex address and `ant://<address>`. No sharing for private torrents; read `private` from the verified `info` dictionary in Rust.

**Mapping metadata files to qBittorrent files (revised in round 4).** Do **not** match by path, because qBittorrent's `name` is the current path, including user renames and names libtorrent altered for Windows. Instead:
1. List the metadata's files in torrent order (v1 file list; for v2-only torrents, the file tree order **[unverified]**).
2. Remove padding files, using libtorrent's rule: the `attr` field contains `p`, or the path contains `_____padding_file_`. Do not rely on a `.pad` folder name alone.
3. The remaining position is qBittorrent's `index`.
4. Require the file count and every size to match; otherwise refuse. Use paths only to explain a mismatch in logs.

**Reader rules**
1. Fetch the manifest at `x.as`; decode with ant-core, then the wrapper. Refuse if not a manifest.
2. Read `anttorrent`. Missing: not an AntTorrent publish. Newer `format` or `paths`: "This publish uses a newer AntTorrent format".
3. Check the metadata's `info` hashes against the link's `xt`; for a bare address use the manifest's `torrent` field, show name, size and file count, and ask the user to confirm.
4. Check free disk space (about twice the small-file total plus standalone files).
5. **Placement, through the Vue layer:**
   - **Not in qBittorrent:** check that none of the target files already exist; if they do, stop and offer another folder. Add the torrent **stopped** (with the `stopped` parameter), original content layout, automatic management off, no separate incomplete folder, no rename.
   - **Already in qBittorrent** (for example stuck at 97%): do **not** use `setLocation`, which moves existing files. Record category, tags, limits and location; remove the torrent from qBittorrent **keeping its files**; add it again stopped, from the verified metadata, at a new folder. Tell the user first that upload totals and ratio for that torrent may be lost. Test on the PC.
6. Read qBittorrent's file list and map files as above.
7. Download into a temporary folder on the same drive, verify each entry's SHA-256, move each file to the path qBittorrent expects, never overwriting. Track every file this run created.
8. Recheck; if complete, start seeding.
9. On failure: if this run added the torrent, remove it; if it was already present, restore the original entry. Delete only files this run created, and say so.

---

## 5. UI/UX direction

**Goals:** best everyday torrent client first; clean and uncluttered; Autonomi quiet until relevant; plain language (hide chunks, data maps, manifests, bundles, beacons, pins, Merkle, quotes, infohashes, raw addresses); honest; accessible.

**Main findings from the screenshots:** rows show about 14 fields of equal weight; colours compete; the sidebar is dominated by statistics; Settings has "VUETORRENT"/WebUI leftovers and a log-out control; "Connect Wallet" is the most prominent control; "Publish to Autonomi" chips repeat on completed rows; the publish dialog is a wall of warnings; the published state shows a 64-character address instead of a share link; no `aria-label`s; some contrast failures (reviewer's measurements).

**Information architecture**
- Top bar: labelled **Add** · Resume · Pause · Remove · filter box · overflow menu.
- Sidebar: All, Downloading, Seeding, Completed, Paused, Needs attention; collapsed Categories/Tags; **Permanent copies**; slim speed and free-space line; Settings. Statistics hidden by default.
- Default list: compact table, columns **Name · Size · Progress (with status) · Down · Up · Time left · Seeds**, with clickable sort headers.
- Detail tabs: Overview · Files · Peers · Trackers · Permanent copy.
- Autonomi appears only in the detail tab, row menu, a status icon on rows with a copy, the Permanent copies page, and recovery from a share link.

**Flows**
- **First run:** one screen only: download folder, checkboxes for `magnet:`/`.torrent` associations and close-to-tray, and **Start using AntTorrent**. No wallet, no Autonomi pitch.
- **Add:** link or file → save folder and file selection → Add. **Add is clickable immediately.** If metadata has arrived (qBittorrent `torrents/fetchMetadata` for magnets, `torrents/parseMetadata` for files), show the file list in the dialog. If the user clicks Add first, add everything and say in one line that files can be changed later in the Files tab. Other options under "More options".
- **Navigation:** Esc and the close button return to the list, preserving scroll position, filters and page. Esc should go back rather than add a history entry.
- **Everyday actions:** open file; **Show in folder**; Remove separates "Remove from list" from "Delete files too", destructive option never pre-selected. Plain statuses (for example "Waiting for peers" instead of "Stalled").
- **Publish (staged):** estimate without wallet → background prepare with real progress → review and pay → progress → **Copy share link**.
- **Recover:** "This link includes a permanent copy. [Download the permanent copy]" → Downloading → Checking files → Complete, now seeding. If only a beacon is found: "A permanent copy may exist. Ask whoever shared this for its link."

**Publish dialog (proposed)**
> **Publish a permanent copy of "Sintel (2010) 4K"**
> People with the link can download it even when nobody is seeding.
> **About 12.4 ANT, paid once** · plus a small network fee · 6.2 GB · 3 files
> **Before you publish** • It will be public. • It can't be removed, by you, by us or by anyone. • Your payment is on a public ledger and can be linked to this content.
> ☐ I have the right to publish this, and I understand it can't be removed.
> *You'll need an Arbitrum wallet with ANT and a little ETH.* (only when no wallet is connected, directly above the button)
> [Cancel] [Continue to payment]

The first publish keeps the typed `PUBLISH` confirmation. Avoid promising "forever".

**Preview switch:** one build-time flag hides all publishing features (menu items, badges, detail tab, sidebar entry, wallet button, Autonomi start-up). Keep the app identifier, settings folder and updater settings stable from the preview onwards, so preview installs upgrade to the beta without losing torrents.

---

## 6. Ordered PR list

Tags: **(a)** cloud agent, reviewable from a phone; **(b)** written remotely, David tests on his Windows PC; **(c)** needs David's PC and wallet.

| # | PR | Tag | Milestone |
|---|---|---|---|
| 1 | Docs alignment with locked decisions | (a) | Preview |
| 2 | WP1a Windows CI, binary rename, NSIS, checksum | (a) | Preview |
| 3 | WP1b Screenshot harness with fixed mock data | (a) | Preview |
| 4 | WP2a Payment-safety hotfix | (b) | Publish |
| 5 | WP9a-1a Default compact table, sort headers, plain statuses | (a) | Preview |
| 6 | WP9a-1b Chrome cleanup, publish dialog copy, contrast and accessibility | (a) | Preview |
| 7 | WP2b Journal, durable records, quit warning, gas check | (b) | Publish |
| 8 | WP9a-2 Open file, Show in folder, safe removal, drop overlay fix, scroll restore, daemon not started at launch | (b) | Preview |
| 9 | WP3 Tauri-free Rust core and headless devnet test | (a) | Publish |
| 10 | WP6a Add dialog redesign, non-blocking Add, fix "add stopped" | (b) | Preview |
| 11 | WP9b Tray, associations, notifications, single-screen first run, start-up error screen | (b) | Preview |
| — | **Client-only preview** (~~licence confirmation~~ resolved 29 Dec 2026; signed or unsigned installer check by David) | (c) | Preview |
| 12 | WP4 Format v1 | (b) | Publish |
| 13 | WP5 Reader and recovery in Rust | (b) | Publish |
| 14 | WP6 Share link and recovery UI | (b) | Publish |
| 15–17 | WP7a estimate; WP7b background prepare and progress; WP7c basic My publishes and warnings | (b) | Publish |
| 18 | WP9c sidebar filters, resizable columns (may slip past beta) | (a)/(b) | Beta |
| PC | Early mainnet cost check; WP8 Merkle/multi-batch devnet; WP10 mainnet acceptance | (c) | Beta |
| Beta | WP11 docs, signed release, testers | (c) | Beta |
| Later | WP9d Settings redesign; SDK 0.18; Linux/macOS; node UI; feeds | | |

Rust PRs touching `publish_ops.rs` land one at a time. PRs 4 and 6 both touch `Settings.vue`, so land PR 4 first.

---

## 7. First six PRs in detail, with agent briefs

Every brief assumes: work on a new branch, open a pull request, change nothing else, use no secrets, and describe what was tested.

### PR 1 — Docs alignment — (a)

- **Scope:** update `CLAUDE.md`, `docs/SPECIFICATION.md`, `README.md` and `docs/PROGRESS.md` so they match the locked decisions: daemon not started at launch (and the "Do not fix that asymmetry" note revised to say the daemon is not started unless node management needs it); metadata inside the manifest (A4); single small file standalone (B3+); Autonomi lookup on request only, never for private torrents; "permanent copy" naming; compact table default; client-only preview milestone. Mark superseded statements rather than deleting history.
- **Acceptance:** no remaining instruction tells an agent to start the daemon at launch, store metadata in the bundle, or look up every added torrent automatically; docs-only change.
- **Brief:** "Update the AntTorrent documentation so it matches the owner's locked decisions of 29 Dec 2026, listed in section 1 of the final plan. Do not change code. Where a document states the old behaviour, keep the old text marked as superseded with the date, and state the new decision. Open a PR listing every changed passage."

### PR 2 — WP1a Windows CI, binary rename, NSIS, checksum — (a)

- **Scope:** add a `windows-latest` job to `.github/workflows/ci.yml`: Node from `.nvmrc`, Rust stable with cache, `npm ci`, sidecar downloads, `cargo test --lib`, `cargo clippy` (non-blocking), `npx tauri build --config '{"bundle":{"createUpdaterArtifacts":false}}'`, upload installer artefact. Rename crate/binary `ant-gui` → `anttorrent`, including the log filter (`lib.rs:787`) and build scripts, **but not `scripts/reset-state.ps1`/`.sh`**, which target the official Autonomi app. NSIS only. Require a SHA-256 check for the qBittorrent installer, with the expected hash from the qBittorrent project's published checksums, stated in the PR.
- **Acceptance:** CI green; Rust tests run on Windows; NSIS installer artefact produced; program is `anttorrent.exe`; `reset-state` scripts unchanged; no signing secrets referenced.
- **Brief:** "Add a Windows CI job that compiles and tests the Rust side and builds an unsigned NSIS installer as an artefact, with updater artefacts disabled. Rename the binary from ant-gui to anttorrent everywhere except scripts/reset-state.*, which deliberately refer to the official Autonomi app. Add a SHA-256 check for the downloaded qBittorrent installer using the hash published by qBittorrent, and state the source in the PR. Do not add any secrets."

### PR 3 — WP1b Screenshot harness with fixed mock data — (a)

- **Scope:** replace random faker data in demo mode with fixed, realistic torrent data; seed Autonomi states (not published, preparing, publishing at a percentage, published, stalled, failed, interrupted) in `useAutonomiStore`/local storage; CI job builds demo mode, forces light and dark themes, captures 1280×800 and 800×600, uploads artefacts, and shows images in the PR (for example via a screenshots branch). Optional axe report.
- **Acceptance:** repeated runs produce identical images; images viewable from the PR on a phone.
- **Brief:** "Make VueTorrent demo mode deterministic with fixed, realistic mock torrents, and add seeded Autonomi states. Add a CI job that captures screenshots of the dashboard, Add dialog, settings, detail tabs and publish dialog in light and dark themes at 1280x800 and 800x600, and make the images visible in the pull request itself, not only as a ZIP artefact."

### PR 4 — WP2a Payment-safety hotfix — (b)

- **Scope:** block all reloads inside Tauri while a publish is paying, storing or stalled (`Settings.vue:60-68`, `Settings.vue:71`, `ImportSettingsDialog.vue:40`); make "Reset settings" keep publish records; never call `cancel_publish` once a payment transaction was sent or its outcome is unknown; keep quote and payment results for the session; offer **Continue payment** (pay only unpaid batches, then confirm), or block a fresh publish of that torrent and say why; exempt in-payment publishes from the 30-minute expiry; unit tests for a failed second transaction and a receipt timeout.
- **Acceptance:** no reload during a paid publish; reset keeps records; partial payment failure keeps the publish and offers Continue payment or blocks paying again; PR description includes a table of payment states and what the user sees.
- **Brief:** "Fix the ways a paid Autonomi publish can be lost, as listed in section 2 of the final plan. Stop page reloads inside Tauri during a paid publish, keep publish records when settings are reset, never discard a prepared publish after a payment transaction was sent or may have been sent, add Continue payment for partly paid publishes, and exempt in-payment publishes from expiry. Add unit tests. Put a payment-state table in the PR description. Do not use real wallets or keys."

### PR 5 — WP9a-1a Default compact table, sort headers, plain statuses — (a)

- **Scope:** make the existing table view the default (list and grid remain available); default columns Name, Size, Progress with status, Down, Up, Time left, Seeds; clickable sort headers; map raw qBittorrent states to six or seven plain labels with the raw state in a tooltip; neutral colour for ratio 0 on new torrents; one-time migration for saved view preferences.
- **Acceptance:** before/after screenshots; sorting works by clicking headers; existing profiles migrate once; Vitest passes.
- **Brief:** "Make AntTorrent's compact table view the default, with the default columns listed in section 5 of the final plan, clickable sort headers, and plain status labels. Keep list and grid views available. Add a one-time migration so existing saved preferences adopt the new defaults. Include before-and-after screenshots in the PR."

### PR 6 — WP9a-1b Chrome cleanup, publish dialog copy, contrast and accessibility — (a)

- **Scope:** hide all-time stats, session stats and speed graph by default and move filters up; inside Tauri remove Log out, the WebUI tab and Backend URL; rename "VueTorrent" settings to "Appearance"; wallet button only when connected or on the Permanent copies page; remove repeated "Publish to Autonomi" chips from unpublished completed rows; rewrite publish dialog copy as in section 5, keeping every safety element and the typed first-publish confirmation, with the wallet note above the button; show small costs as "less than 0.01 ANT" and mention the network fee; accessible names for icon buttons; rows focusable with Enter; fix contrast; helpful empty state. Check that names, paths and addresses remain selectable (app-wide `user-select: none` already exists).
- **Acceptance:** before/after screenshots; keyboard navigation works; axe report shows no new serious issues; new strings in `autonomi.en.json`.
- **Brief:** "Declutter AntTorrent's interface as listed in section 5 of the final plan: hide statistics panels by default, remove web-admin leftovers inside Tauri, make Autonomi quiet until relevant, rewrite the publish dialog copy without removing safety elements, and fix accessibility names, keyboard access and contrast. Include before-and-after screenshots."

---

## 8. Milestones after the first six PRs

### Client-only preview

Needs PRs 1–3, 5, 6, 8, 10 and 11.

- **PR 8 (WP9a-2):** open file and Show in folder (opener plugin already permitted); safe removal dialog; make the existing drop overlay work in Tauri (set `dragDropEnabled: false` if that is the cause **[unverified]**, test on PC); restore scroll position when returning to the list; **stop starting the `ant` daemon at launch** (`lib.rs:857-864`).
- **PR 10 (WP6a):** two-step Add dialog with non-blocking Add and file selection; wrap `fetchMetadata`/`parseMetadata`; fix "add stopped" by sending `stopped`, with a test.
- **PR 11 (WP9b):** tray and close-to-tray choice; optional magnet/.torrent associations and handling links from a second launch; completion notifications; single-screen first run; optional Start with Windows (off); start-up error screen only if qBittorrent fails; Autonomi failures shown quietly.
- **Preview release:** ~~licence confirmation from Autonomi~~ (resolved 29 Dec 2026: attribution only); installer built and checked by David; upgrade and uninstall tested, including with a daemon left by an earlier build; simple test with two or three ordinary users: install, add a magnet, choose files, find the download, close to tray, without help.

### Publish and recover

- **PR 7 (WP2b):** on-disk journal (Tauri-free module) with payment states unpaid, requested, paid, unknown; settle unknown wave payments with `completedPayments(quoteHash)`; free finish after a reload; honest message after a restart; durable records; quit warning; ETH gas check.
- **PR 9 (WP3):** move publish/retrieve/journal logic into a Tauri-free crate; Linux CI headless devnet round trip if feasible **[unverified]**; `payment.ts` test against local Anvil including second-transaction failure.
- **PR 12 (WP4):** format v1 (section 4), metadata-derived paths, single-small-file rule, padding-aware mapping, private flag from `info`; tests including hybrid with padding, renamed file, BitComet-style padding.
- **PR 13 (WP5):** reader rules in Rust, writing to paths supplied by Vue and checking they stay inside the save folder.
- **PR 14 (WP6):** Copy share link; recognise share links, bare addresses and `ant://` in Add; recovery progress; qBittorrent calls in Vue; on-request lookup.
- **PRs 15–17 (WP7):** estimate without wallet; background prepare and real progress; basic My publishes (name, date, cost, status, Copy share link), private-torrent warning.

### Beta

- Early mainnet cost check (quote about 100 MB, 1 GB and 4 GB without paying).
- WP8: re-run `merkle` and `multibatch` on the 25-node devnet.
- WP10: WalletConnect pairing; publish small, folder, ≥ 128 MiB and renamed torrents; recover each on a second profile with zero seeders, including one already in qBittorrent; tamper test; re-publish charges only missing parts; reload and restart interruption checks; Merkle holder survey; installer upgrade/uninstall.
- WP11: signed release by David, docs refresh, tester guide, outside testers including mainstream BitTorrent users.

---

## 9. Risks and open questions

**Risks**
- Format lock-in at the first mainnet publish; padding and rename tests must pass first.
- Recovery into real qBittorrent profiles (padding, renames, existing data, settings) can only be proven on Windows.
- Cost: PROGRESS records about 0.07 ANT per chunk from one mainnet quote; check early.
- Payment edge cases on real WalletConnect are untested.
- A daemon left running by an earlier build may still block upgrades or uninstalls.
- Headless devnet in CI may not work; ~~licence confirmation outstanding~~ (resolved 29 Dec 2026); unsigned installers trigger SmartScreen; local drift on David's PC not checked.
- Scope: spare-time project; WP9c can slip past beta.

**Open questions for David**
1. **Daemon exit rule — RESOLVED (David, 29 Dec 2026, 16:23 GMT).** On AntTorrent exit, stop the `ant` daemon **only if both** (a) it was not already running before AntTorrent launched (that is, this AntTorrent session started it) **and** (b) no nodes were started that require it to be left running. Otherwise leave it running. Until node management exists, AntTorrent starts no daemon, so nothing changes for the preview or beta. If David runs nodes himself, something else (the official app or `ant node daemon start`) must start their daemon.
2. **Reserved `.anttorrent` folder name:** keep reserving it for future use, or release it? Decide before mainnet.

---

## Appendix A. Options considered (resolved)

- **Metadata location:** inside the bundle (today) — not metadata-first. Separate entry at `.anttorrent/v1/metadata.torrent` — metadata-first but about +4 chunks when small files exist. **Inside the manifest (A4)** — metadata-first, no extra item, explicit versions; chosen.
- **Layout:** one tar — poor selective access. Every file standalone — costly for many small files. **Hybrid at 128 MiB, plus single small file standalone (B3+)** — chosen.
- **Versioning:** none; in a path; **explicit `format` and `paths` fields** — chosen.
- **Share link:** magnet with `x.as` — chosen; bare address and `ant://` accepted as input; https landing page later.
- **File matching:** integer index alone — unsafe with padding files. Path + size — fails on renamed or altered names. **Index after removing padding files, plus count and size check** — chosen.

## Appendix B. Review history

- **v1** (29 Dec 2026): initial plan, based on `f9322aa`.
- **Claude Code rounds 1–3** (29 Dec 2026, Opus 5.6): critical review, UI/UX review with screenshots, critique of revisions, final sanity check.
- **v2** (29 Dec 2026): incorporated the three Claude rounds.
- **Gemini review** (29 Dec 2026): judged v2 sound; recommended decisions and UX tweaks; proposed path + size file matching.
- **Claude Code round 4** (29 Dec 2026, same session): reviewed Gemini's points; agreed with most, modified the daemon implementation and exit rule, and rejected path-first matching in favour of padding-aware index matching; found the ignored "add stopped" parameter and the `setLocation` move problem.
- **Final** (this document): integrates Gemini's review and round 4, with the decisions locked.
- **David's decision** (29 Dec 2026, 16:23 GMT): daemon exit rule resolved as recorded in section 9; the reserved `.anttorrent` folder name remains open.
- **David's decision** (29 Dec 2026): no permission is needed from Autonomi for ant-ui, as long as it is properly attributed. The licence question no longer blocks the preview.

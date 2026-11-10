# AntTorrent specification — archive

Text moved verbatim out of `docs/SPECIFICATION.md` at v1.3 (2026-11-10) to keep the specification short. Nothing here was edited. Section numbers are the ones the text had in the specification.

Two kinds of text are here, and they are read differently:

- **Records of completed phases** (§5.0a, Phases 1 to 5). Their `ℹ Resolved` and `⛔` blocks are **still binding facts**. They were moved, not withdrawn.
- **Superseded designs** (EBR, the community chain, wallet-signed certificates, the custom content verifier, BEP 44). **Do not implement these.** They are kept so the reasoning is not lost.

The specification governs wherever the two disagree.

---

## Header — revision notes for v1.2 and v1.1

**Previously 1.2 (2026-11-01)** — Discovery is re-based on Autonomi's native **pointers** (owner decision): one pointer per publisher heads that publisher's certificate chain, and the EBR layer, the community tip, the community chain and merge certificates are removed from the plan. See **§8.0**, which governs wherever older text in §8 disagrees. (The v1.2 label on the 2026-08-31 testing amendment in §9.2 predates this revision and belongs to it.) **Previously 1.1** — Reconciliation pass against the actual Phase 2a/2b codebase. Corrections, all evidenced in the repo: the `qbittorrent-nox` name is replaced by "the qBittorrent sidecar" throughout, with the bundled sidecar base name fixed at `qbittorrent` (no upstream nox build exists for Windows, and the base name must stay platform-neutral or `externalBin` breaks). §9.3's ant daemon node-endpoint question is **resolved** — the REST surface exists and is already implemented in ant-ui's `utils/daemon-api.ts`; §7.7's command table is rewritten to match it. A new **resolved** note records that the daemon exposes **no earnings data at all**, which makes the earnings source an open product decision (§7.10). §2.2 vs §5.3 contradiction over `node_ops.rs` resolved in favour of "port and extend" — ant-ui already ships a complete node implementation. §4.6's `/v1/files/cost` REST reference removed; cost estimation is SDK-side. §5.0a gains a product-identity/updater migration step. New open questions raised but deliberately **not** answered: beacon payment batching (§4.4), BEP 44 availability (§9.5), and the 18080 migration path plus the foreign-qBittorrent adoption bug it exposes (§6).

---

## Removed table rows (BEP 44, EBR, custom verifier)

| DHT tip bootstrap (last resort) | invoke('get_dht_tip') | discovery_ops.rs → qBittorrent BEP 44 DHT API | Secondary fallback only — used if no known publishers and no x0x peers on a fresh install. **⚠ May not be implementable at all — see §9.5.** |
---

## §4.2 — certificate fields removed in v1.2

| signer_address | string | The Ethereum wallet address (checksummed, EIP-55) of the user who created this pin. Used for reputation tracking and attack detection. Derived from the connected wallet — never self-reported by the client; the WalletConnect session provides it. |
| signature | string | Hex-encoded EIP-191 personal_sign signature over SHA-256(schema + infohash + autonomi_address + pinned_at), signed by the wallet at signer_address. Populated at certificate construction time (post-upload) via WalletConnect personal_sign, then the signed certificate is uploaded as a separate standalone chunk. See Section 4.2 signing flow. |
---

## §4.2 — original certificate signing flow (void since v1.2)

>
> Original flow, superseded:

Signed certificates enable reputation tracking and attack detection. Because the Autonomi address is unknown before upload, signing occurs in two steps:
1. Upload the main content (directory or file) and beacon blob via dir_upload_public. Record the returned content_address.
2. Populate autonomi_address with the returned address. Construct the message to sign: SHA-256(schema + infohash + autonomi_address + pinned_at).
3. Call WalletConnect personal_sign to sign the message. The user approves this on their phone alongside the payment approval — it can be presented as a single 'Confirm pin' action from the user's perspective.
4. Upload the signed certificate as a standalone small chunk (client.chunk_put). Store its address in useAutonomiStore alongside the content address.
5. The per-infohash EBR register entry and community tip EBR write reference the signed certificate address. There is exactly ONE certificate per pin — the signed post-upload chunk. Nothing is ever bundled into the content directory (v0.9: the residual two-certificate wording is removed; it contradicted the Certificate placement rule above).

> ✅ Claude Code — tip: The two-step signing flow adds one small extra chunk upload after the main upload completes. This is a few bytes and costs negligibly. It must not be bundled into the main Merkle batch because the Autonomi address is not known until after the batch completes. Treat it as a post-upload finalisation step — if it fails, retry silently; the pin is still successful, only the index entry is unsigned.


---

## §4.3 — original content-verification approach (replaced by §6.0 R7 in v1.3)

Verification approach by torrent type:
- v2 / hybrid torrents: verify the Merkle root of retrieved file data against the v2 content hash. Fast and exact.
- v1 torrents — small files (under 100MB): verify all piece hashes against the infohash info dictionary. Full verification before presenting to user.
- v1 torrents — large files (100MB+): verify first piece, last piece, and a random 10% sample of pieces. Mark as 'partially verified' and continue full verification in background. If background verification fails, show a warning and quarantine the content.

The infohash info dictionary (piece hashes) is available from the qBittorrent API for any torrent the user has loaded. AntTorrent always has this data available for torrents in its transfers list.

Implementation note (v0.9): v1 piece verification is more than a per-file hash compare. Pieces are SHA-1 hashes over the CONCATENATED byte stream of all files in torrent order, and pieces span file boundaries. The verifier must reassemble that stream using the file list, piece length, and piece hashes (qBittorrent API: torrents/files, torrents/properties, torrents/pieceHashes) before hashing. Budget for this when implementing verify_content and testing it in Phase 8.


---

## §4.4 — the v1.1 beacon-batching question (resolved 2026-09-27)

>
> ~~⚠ **Open question (v1.1) — the beacon may not actually share the content upload's payment batch.**~~ This section, and §3.5 step 8, both assume the beacon chunk rides along in the same Merkle batch as the content and therefore costs one EVM approval between them. That assumption has not been verified against ant-core and looks doubtful: `dir_upload_public` / `file_upload` take a path, and there is no documented call that commits a directory upload *and* an arbitrary raw `chunk_put` under a single payment. Phase 6's own brief hedges by saying "implement this as a direct `chunk_put`" — which is a second operation, and for uploads below the Merkle threshold plausibly a second transaction. **Confirm against ant-core before writing any pin-flow cost or approval copy.** If the beacon does settle separately, the worst case is four wallet confirmations per pin (content → beacon → certificate signature → certificate chunk), not the three §4.4 currently describes, and the UX copy in §3.5 and §4.6 must be written to that number. If ant-core does expose a way to combine them — an explicit batch or quote-merging API — record it here and keep the three-confirmation flow.
---

## §5.0a — repository re-parenting: procedure, step-7 criteria and evidence (complete, August 2026)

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


---

## §6 — Phases 1 to 5: briefs, resolved blocks and verification records (all complete)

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


---

## §6 — Phase 9a brief: EBR layer (superseded in v1.2)

### Phase 9a — EBR layer — SUPERSEDED (v1.2, 2026-11-01)

> ⛔ **Do not implement.** Autonomi now has native pointers, and §8.0 builds discovery on one pointer per publisher. The beacon commands this phase would have consolidated (`put_beacon`, `check_beacon`) go into discovery_ops.rs in Phase 9b. The community tip register and the per-infohash registers are dropped; the app update register, if ever built, would be a maintainer-owned pointer with an offline key (§8.5 Attack 5), not EBR. The original brief is kept below for reference only.

Goal (historical): Existence-Bit Register operations are live. Community tip register updates on every pin. Per-infohash open register enables direct address lookup. Beacon checks work.

Claude Code brief: "Implement ebr_ops.rs with all EBR commands defined in Section 8.3. The EBR primitive works as follows — read Section 8.2 in full before starting: (1) Each register has a seed derived via HKDF-SHA256. Community tip register seed: HKDF(domain='anttorrent:community-tip:v1', ikm=COMMUNITY_TIP_REGISTER_SEED). Per-infohash register seed: HKDF(domain='anttorrent:infohash-register:v1', ikm=infohash_bytes). (2) From each seed, derive 512 marker addresses per group: marker_addr(group, i) = BLAKE3(HKDF(seed, info=group_index_bytes || i_bytes)). Write a bit by uploading the marker content (the 32-byte HKDF output) via client.chunk_put. Read a bit via client.chunk_exists(marker_addr). (3) Constant-weight encoding: always upload exactly 64 markers per group (chosen by combinadic/unranking of the value). Commit by uploading a separate commit marker after all 64 data markers. Read: find the highest committed group (frontier search), probe all 512 addresses in parallel, decode the 64 present ones. (4) For the community tip register: value is the chain tip Autonomi address (256-bit XorName). After every successful pin, write a new group with the new tip address. (5) For per-infohash open registers: seed is derivable by anyone from the infohash. Value is the signed certificate Autonomi address. Any pinning user writes a new group entry. Readers collect all committed groups (all valid entries, not just the frontier). (6) Consolidate the beacon path into ebr_ops.rs: Phase 6 wrote the beacon via a direct chunk_put in autonomi_ops.rs; move that behind put_beacon, and wire check_beacon into the discovery flow. Test: pin a torrent, then call check_beacon — should return 'available'. Call read_infohash_register — should return the signed certificate address. Call fetch_certificate on that address — should return the signed, populated certificate."

> ⛔ Claude Code — important: The HARDCODED_APP_SECRET_32_BYTES for the community tip register seed must be a fixed, known constant built into the AntTorrent binary — NOT randomly generated per install. All AntTorrent clients worldwide must derive the same community register address. Choose 32 random bytes at project inception, encode as a hex constant in the codebase, and never change it. This constant is not secret — it is public by nature of being in the binary — but it is domain-specific so it cannot be confused with any other protocol's registers.


---

## Removed table rows (BEP 44, EBR, custom verifier)

| Per-infohash EBR register **(POST-POC — not in the POC build)** | Open EBR register, seed derivable from infohash, public-write | Permanent — each group's markers are immutable chunks | Medium — 512 parallel probes, ~1–3s. Cached after first read. | Direct address retrieval: returns signed certificate address without chain traversal. |
---

## §8.2 to §8.6 — EBR primitive, register types, `ebr_ops.rs`, security analysis, the community append-chain (superseded in v1.2)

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


---

## Removed table rows (BEP 44, EBR, custom verifier)

| verify_content | local_path: String, infohash: String, sample_only: bool | Result<VerifyResult, String> | Verifies downloaded content against infohash piece hashes. If sample_only: checks first, last, and 10% random pieces. If not: full verification. Returns { verified: bool, pieces_checked: u32, pieces_total: u32 }. |
| get_dht_tip | (none) | Result<Option<String>, String> | Last-resort: fetches chain tip from BEP 44 DHT. Used only on fresh install with no EBR cache and no x0x peers. |
| put_dht_tip | tip_address: String | Result<(), String> | Writes chain tip to BEP 44 DHT. Called after pin as secondary announcement. Re-announced every 45 minutes. |
---

## §9.4 — open questions for the EBR layer (moot since v1.2)

### 9.4 Before Phase 9a — POST-POC (EBR layer deferred)

> ℹ **Moot (v1.2, 2026-11-01).** Phase 9a is superseded (§8.0), so the four questions below no longer need answers. Kept for the record; do not act on them. The pointer-era questions are in §8.0 and §4.2.

> ⚠ Open question: EBR spike test required: before implementing ebr_ops.rs, run a spike on **mainnet** confirming (there is no free test network — the Autonomi alpha network was retired, and the spike's chunks are 32 bytes each so the cost is trivial): (a) 512 parallel chunk_exists probes complete in under 3s; (b) chunk_put of a 32-byte raw chunk works and is idempotent (re-upload returns AlreadyStored, no payment); (c) Merkle batch threshold is exactly 64 chunks in current ant-core version; (d) BLAKE3 addressing matches ant-core's compute_address function. If probe latency exceeds 5s on mainnet, reduce group size from n=512 to a smaller value and recompute encoding parameters before proceeding.

> ⚠ Open question: HARDCODED_APP_SECRET: generate the 32-byte community tip register seed constant before Phase 9a begins. Use a CSPRNG (e.g. OpenSSL rand -hex 32). Record it in the project's private key store alongside the minisign keypair. Once the first user has pinned against the derived register address, this constant cannot be changed without migrating the community index.

> ⚠ Open question: Combinadic encoding implementation: the constant-weight encoding (n=512, k=64) requires bignum arithmetic for unranking. The sonar-ants project (github.com/rid-dim/sonar-ants, crates/ebr/src/weight.rs) has a reference Rust implementation. Confirm its licence is compatible before copying. If not compatible, reimplement from the algorithm description in CONCEPT.md §2.2.

> ⚠ Open question: Open register conflict rule: two users writing to the same per-infohash register group simultaneously produce >64 ones — protocol-invalid. Both should advance to the next free group and retry. Implement and test this conflict resolution in ebr_ops.rs write_infohash_register before Phase 9a is considered complete.


---

## §9.5 — the BEP 44 question (closed by removal in v1.3)

>
> ⚠ **Open question (sharpened v1.1): DHT BEP 44 write API — expect the answer to be "no".** BEP 44 is a last-resort fallback, not a primary mechanism. Confirm whether qBittorrent exposes DHT mutable put via its Web API. A read of the v2 Web API surface does not turn up any DHT put endpoint — qBittorrent's Web API is oriented around torrents, transfers, preferences and sync, and does not expose raw DHT operations — but this has not been verified exhaustively against the pinned 5.2.2 release, so it stays an open question rather than a correction. **Resolve by checking the 5.2.2 API docs directly before Phase 9b.** If it is absent, as expected: delete `put_dht_tip` and `get_dht_tip` from §5.3, §8.8 and §2.6 rather than carrying them as perpetually-unimplemented commands, and drop the DHT row from the §8.1 discovery table. The EBR register and x0x gossip provide sufficient tip propagation without DHT; the only loss is the fresh-install-with-no-peers bootstrap case, which §8.10 already handles with an explicit empty state.
---

## §10 — glossary entries for removed mechanisms

| BEP 44 | BitTorrent Enhancement Proposal 44: a DHT extension for storing arbitrary key-value data. Used by AntTorrent as a last-resort bootstrap mechanism for the chain tip when EBR and x0x are both unavailable on a fresh install. |
| Combinadic / constant-weight encoding | The encoding used by EBR to store a value (e.g. an Autonomi address) as a selection of exactly k=64 marker addresses from a group of n=512. Ensures every write requires exactly 64 chunk uploads, hitting the Merkle batch threshold for one-transaction payment. Integrity is self-checking: readers expect exactly 64 ones. |
| Community tip register | **Dropped in v1.2 (§8.0)** — a shared-key pointer would be hijackable. Original definition: the EBR register shared across all AntTorrent clients, seeded from HARDCODED_APP_SECRET_32_BYTES. Tracks the current chain tip address. Open-write (any AntTorrent user can advance the tip). Migrates on exhaustion via app update. |
| dir_upload_public | **Not available in ant-core 2.0 — see the hybrid manifest (§4.1).** ant-core API call that uploads an entire directory tree to Autonomi, returning a single content address that resolves to the full structure. |
| EBR (Existence-Bit Register) | **Superseded in v1.2 by native pointers (§8.0); not built.** A technique for emulating a persistent mutable pointer on Autonomi 2.0's fully immutable network. Uses content-addressed chunk presence/absence as individual bits, with constant-weight encoding and commit markers for atomicity. Described in sonar-ants CONCEPT.md (github.com/rid-dim/sonar-ants). |
| HARDCODED_APP_SECRET_32_BYTES | A fixed 32-byte constant baked into all AntTorrent binaries, used as the IKM for the community tip EBR register seed derivation. Must be identical in all builds. Generated once at project inception. Not secret, but not human-guessable. |
| Open register | An EBR register whose seed is publicly derivable, allowing any party to write. Used for the community tip register and per-infohash registers. All valid committed groups are collected (not just the frontier). Spam-resistant via economic cost (each group write costs 65 chunks). |
| Per-infohash EBR register | **Dropped in v1.2 (§8.0).** An open EBR register with seed derivable from the infohash. Any user who pins a torrent writes a group entry pointing to their signed certificate address. Enables direct address lookup without chain traversal. |
| Signed certificate | **Obsolete in v1.2** — certificates are no longer wallet-signed (§4.2). Original definition: a pin certificate whose signature field contains a valid EIP-191 personal_sign signature from the signer's wallet. Enables attribution, reputation tracking, and detection of false entries in the community index. |
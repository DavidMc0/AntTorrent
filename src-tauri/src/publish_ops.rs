//! AntTorrent's Publish flow: store a completed torrent on Autonomi
//! **publicly** as a hybrid manifest, plus the infohash beacons (spec §4.1,
//! §4.3).
//!
//! AntTorrent only publishes — there is no private upload (owner decision
//! 2026-09-27, spec §3.5). Everything here is `Visibility::Public`.
//!
//! **The format** (owner decision 2026-11-01): every file of at least
//! `SPLIT_THRESHOLD` is published as its own public file; all smaller files
//! go into one deterministic tar bundle, together with the torrent's
//! tracker-less metadata (spec §6.0 R1); an ADR-0006 `.ant` manifest lists
//! them. **The manifest's address is the torrent's published address.** The
//! layout rules live in `publish_layout.rs`.
//!
//! **No raw chunks** (owner decision 2026-12-12, spec §6.0 R0): the manifest
//! and the beacons are small public files like any other part. A beacon's
//! address is computed locally by self-encrypting its known bytes, so anyone
//! can look one up from an infohash alone (`check_beacon`).
//!
//! External signer only (WalletConnect, or the devnet key through the same
//! code): `prepare_publish` encrypts and quotes every part and parks them; the
//! frontend pays on-chain; `confirm_publish` stores the entries, then the
//! manifest, then the beacons — each only after the one before has stored
//! (resumable against the same payment: see "Storing a paid publish"). A
//! beacon claims "this torrent is on Autonomi" and a manifest claims "these
//! files are on Autonomi": neither may exist for content that failed.

use crate::autonomi_ops::{
    parse_winner_hashes, serialize_merkle_batches, AutonomiState, RawPayment,
    SerializedMerkleBatch,
};
use crate::publish_layout::{
    available_memory, build_bundle, choose_payment_mode, estimated_chunks, plan_layout,
    wave_budget_chunks, PlannedFile, TorrentFile, BUNDLE_ENTRY, PATHS_VERSION,
};
use crate::torrent_metadata::{tracker_less, METADATA_DIR, METADATA_PATH};
use ant_core::data::{
    Client, ContentRef, ExternalPaymentInfo, FinalizeOutcome, FinalizeResume, Manifest, ManifestEntry,
    PaymentIntent, PaymentMode, PreparedUpload, TorrentReference, UploadEvent, Visibility,
};
use base64::Engine as _;
use bytes::Bytes;
use evmlib::common::{Amount, QuoteHash, TxHash};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::{mpsc, RwLock};

/// Fixed marker appended to the infohash to form the beacon (spec §4.3).
const BEACON_MARKER: &[u8] = b"ANTTORRENT_PIN_v1";

/// Pending publishes older than this are garbage-collected (and their temp
/// files removed), unless their payment has started. Matches
/// `autonomi_ops::PENDING_UPLOAD_TTL`.
const PENDING_PUBLISH_TTL: std::time::Duration = std::time::Duration::from_secs(30 * 60);

// ── State ──

/// What a part of a publish is: it decides the store order (entries, then
/// the manifest, then the beacons) and what the UI lists.
#[derive(Clone, Copy, PartialEq, Eq)]
enum PartKind {
    /// A stand-alone torrent file, or the bundle.
    Entry,
    Manifest,
    Beacon,
}

/// One public file upload within a publish.
struct Part {
    /// Entry path, "manifest", or "beacon v1" / "beacon v2".
    label: String,
    kind: PartKind,
    prepared: PreparedUpload,
}

pub struct PendingPublish {
    /// Entries in manifest order, then the manifest, then the beacons.
    parts: Vec<Part>,
    manifest_address: [u8; 32],
    /// Every beacon this torrent has (v1 then v2).
    beacon_addresses: Vec<[u8; 32]>,
    /// Beacons not on the network yet: the ones this publish will store.
    beacons_new: usize,
    /// The bundle and the manifest file; removed when the publish ends.
    temp_dir: PathBuf,
    created_at: std::time::Instant,
    /// Set by `begin_payment`: from then on a payment may exist for this
    /// publish, so it never expires and is not discarded on request.
    payment_started: bool,
}

#[derive(Default)]
pub struct PublishState {
    pending: RwLock<HashMap<String, PendingPublish>>,
    /// Paid publishes whose storing fell short; `resume_publish` continues
    /// them. Never garbage-collected: they hold a payment.
    stalled: RwLock<HashMap<String, StoreJob>>,
}

impl PublishState {
    /// Drop publishes prepared more than `PENDING_PUBLISH_TTL` before `now`,
    /// except those whose payment has started.
    async fn gc(&self, now: std::time::Instant) {
        self.pending.write().await.retain(|_, p| {
            // Measured forwards: `now - TTL` panics where the clock starts at
            // boot (Windows) and the machine has been up for less than the TTL.
            let keep = p.payment_started || now.saturating_duration_since(p.created_at) < PENDING_PUBLISH_TTL;
            if !keep {
                remove_temp(&p.temp_dir);
            }
            keep
        });
    }

    async fn begin_payment(&self, publish_id: &str) -> Result<(), String> {
        let mut pending = self.pending.write().await;
        let publish = pending.get_mut(publish_id).ok_or("This publish has expired — start again")?;
        publish.payment_started = true;
        Ok(())
    }

    /// Discard a prepared publish. Once payment has started, only a caller
    /// certain that `nothing_paid` may; a stalled one is always paid for.
    async fn discard(&self, publish_id: &str, nothing_paid: bool) -> Result<(), String> {
        if self.stalled.read().await.contains_key(publish_id) {
            return Err("This publish is paid for, so it was kept".into());
        }
        let mut pending = self.pending.write().await;
        if pending.get(publish_id).is_some_and(|p| p.payment_started && !nothing_paid) {
            return Err("This publish may be paid for, so it was kept".into());
        }
        if let Some(p) = pending.remove(publish_id) {
            remove_temp(&p.temp_dir);
        }
        Ok(())
    }
}

// ── Wire types ──

#[derive(Deserialize)]
pub struct PublishRequest {
    pub publish_id: String,
    /// qBittorrent's torrent name (the default root folder name).
    pub torrent_name: String,
    /// qBittorrent's `save_path`: every file's `name` is relative to it.
    pub save_path: String,
    /// The torrent's files, from qBittorrent's `/api/v2/torrents/files`.
    pub files: Vec<TorrentFile>,
    /// 40-hex v1 infohash, if the torrent has one.
    pub infohash_v1: Option<String>,
    /// 64-hex v2 infohash, if the torrent has one.
    pub infohash_v2: Option<String>,
    /// qBittorrent's `torrents/export` for this torrent, base64. Stripped to
    /// its tracker-less metadata and checked against the infohashes before
    /// anything is prepared (spec §6.0 R1).
    pub metadata: String,
}

#[derive(Serialize)]
pub struct EntrySummary {
    pub path: String,
    pub size: u64,
    /// "file" for a stand-alone file, "bundle" for the small-file tar.
    pub kind: &'static str,
    /// Files inside it: 1 for a stand-alone file.
    pub files: usize,
    /// "wave-batch" or "merkle", as prepared.
    pub payment_mode: &'static str,
    pub chunks: usize,
}

#[derive(Serialize)]
pub struct PublishQuote {
    pub publish_id: String,
    /// "merkle" if any part pays by Merkle tree, else "wave-batch".
    pub payment_mode: String,
    /// Every wave-batch payment — all wave-batch parts, the manifest and the
    /// beacons — paid together in one `payForQuotes` call.
    pub wave_payments: Vec<RawPayment>,
    /// Merkle batches of every Merkle part, in part order, one
    /// `payForMerkleTree` each. `confirm_publish` takes the winner hashes in
    /// this same order.
    pub merkle_batches: Vec<SerializedMerkleBatch>,
    /// Sum of all wave-batch amounts, atto. Merkle cost is settled on-chain.
    pub wave_total_atto: String,
    /// The torrent's published address: the manifest's. Known before paying.
    pub address: String,
    /// One per infohash the torrent has: v1, then v2.
    pub beacon_addresses: Vec<String>,
    /// Chunks of the entries and the manifest; the beacons are not counted.
    pub total_chunks: usize,
    pub already_stored: usize,
    /// Size of the tracker-less metadata in the bundle, bytes.
    pub metadata_bytes: usize,
    pub is_folder: bool,
    pub entries: Vec<EntrySummary>,
    pub paths_version: &'static str,
    /// Wave-batch chunks this publish could hold in memory (spec §4.1).
    pub wave_budget_chunks: usize,
    /// How many of them it uses.
    pub wave_budget_used: usize,
}

#[derive(Serialize)]
pub struct PublishResult {
    pub publish_id: String,
    /// The manifest's address.
    pub address: String,
    pub beacon_addresses: Vec<String>,
    /// Beacons this publish stored. Fewer than `beacon_addresses` when some
    /// already existed (someone published this torrent before).
    pub beacons_stored: usize,
    pub chunks_stored: usize,
    pub total_chunks: usize,
}

// ── Beacon ──

/// Beacon bytes, one per infohash the torrent has — v1 first, then v2: raw
/// infohash ‖ `ANTTORRENT_PIN_v1` (spec §4.3).
///
/// A hybrid torrent gets **both** (decided 2026-11-07): a downloader with no
/// seeds has only the hash in its magnet or index entry — usually v1 today,
/// increasingly v2 — so each must find the beacon on its own.
pub fn beacon_bytes(infohash_v1: Option<&str>, infohash_v2: Option<&str>) -> Result<Vec<Vec<u8>>, String> {
    let mut beacons = Vec::new();
    for (hex_str, len) in [(non_empty(infohash_v1), 20), (non_empty(infohash_v2), 32)] {
        let Some(hex_str) = hex_str else { continue };
        let hash = hex::decode(hex_str).map_err(|e| format!("invalid infohash hex: {e}"))?;
        if hash.len() != len {
            return Err(format!("infohash is {} bytes, expected {len}", hash.len()));
        }
        beacons.push([hash.as_slice(), BEACON_MARKER].concat());
    }
    if beacons.is_empty() {
        return Err("torrent has no infohash".into());
    }
    Ok(beacons)
}

fn non_empty(s: Option<&str>) -> Option<&str> {
    s.map(str::trim).filter(|s| !s.is_empty())
}

/// The manifest's `torrent` field: both hashes when the torrent has both.
fn torrent_reference(infohash_v1: Option<&str>, infohash_v2: Option<&str>) -> Result<TorrentReference, String> {
    let mut reference = TorrentReference::default();
    for hex_str in [non_empty(infohash_v1), non_empty(infohash_v2)].into_iter().flatten() {
        let one = TorrentReference::parse_hex(hex_str).map_err(|e| format!("invalid infohash: {e}"))?;
        reference = reference.merge(one).map_err(|e| format!("invalid infohash: {e}"))?;
    }
    Ok(reference)
}

/// A beacon's address: where its public data map lands, computed locally by
/// self-encrypting the beacon bytes — no upload, no network. Self-encryption
/// is deterministic, so every client computes the same address.
///
/// If a future self-encryption changes this, a lookup must try the old
/// derivation as well as the new one (spec §6.0 R0).
pub fn beacon_address(beacon: &[u8]) -> Result<[u8; 32], String> {
    let encrypted = ant_core::browser::encrypt_public_file(beacon).map_err(|e| format!("beacon address: {e}"))?;
    hex::decode(&encrypted.address)
        .ok()
        .and_then(|b| b.try_into().ok())
        .ok_or_else(|| format!("beacon address: bad address {}", encrypted.address))
}

// ── Files on disk ──

fn remove_temp(dir: &Path) {
    let _ = std::fs::remove_dir_all(dir);
}

/// Where each planned file is on disk, refusing anything that is not a
/// regular file of the size the torrent says, or that resolves outside the
/// save path (a symlink, or a `..` in a name).
fn locate_files<'a>(save_path: &Path, files: &'a [PlannedFile]) -> Result<Vec<(&'a PlannedFile, PathBuf)>, String> {
    let root = std::fs::canonicalize(save_path)
        .map_err(|e| format!("The torrent's save folder {} is not available: {e}", save_path.display()))?;
    files
        .iter()
        .map(|f| {
            let joined = f.torrent_path.split('/').fold(root.clone(), |p, c| p.join(c));
            let meta = std::fs::symlink_metadata(&joined)
                .map_err(|e| format!("\"{}\" is missing on disk: {e}", f.torrent_path))?;
            if meta.file_type().is_symlink() {
                return Err(format!("Refusing to publish a symlink: \"{}\"", f.torrent_path));
            }
            if !meta.is_file() {
                return Err(format!("\"{}\" is not a file on disk", f.torrent_path));
            }
            if meta.len() != f.size {
                return Err(format!(
                    "\"{}\" is {} bytes on disk but {} in the torrent — is it still downloading?",
                    f.torrent_path,
                    meta.len(),
                    f.size
                ));
            }
            let canonical = std::fs::canonicalize(&joined).map_err(|e| format!("{}: {e}", f.torrent_path))?;
            if !canonical.starts_with(&root) {
                return Err(format!("\"{}\" resolves outside the save folder", f.torrent_path));
            }
            Ok((f, canonical))
        })
        .collect()
}

async fn temp_dir_for(app: &AppHandle, publish_id: &str) -> Result<PathBuf, String> {
    // publish_id comes from the frontend: keep only safe characters.
    let safe_id: String = publish_id.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').collect();
    if safe_id.is_empty() {
        return Err("invalid publish id".into());
    }
    let dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("No cache directory: {e}"))?
        .join("publish")
        .join(safe_id);
    let _ = tokio::fs::remove_dir_all(&dir).await;
    tokio::fs::create_dir_all(&dir)
        .await
        .map_err(|e| format!("create {}: {e}", dir.display()))?;
    Ok(dir)
}

// ── Shared helpers ──

async fn require_write_ready(client: &Client) -> Result<(), String> {
    let health = client.network_health().await;
    if health.connected_peers == 0 || !health.write_ready {
        return Err(format!(
            "Not connected well enough to publish ({} peers, routing table {} of {} needed). Try again shortly.",
            health.connected_peers, health.routing_table_size, health.rebootstrap_threshold
        ));
    }
    Ok(())
}

fn raw_payments(intent: &PaymentIntent) -> Vec<RawPayment> {
    intent
        .payments
        .iter()
        .map(|(quote_hash, rewards_addr, amount)| {
            [
                format!("0x{}", hex::encode(quote_hash)),
                format!("{rewards_addr}"),
                amount.to_string(),
            ]
        })
        .collect()
}

/// Progress for one part of a publish. `part` / `parts` let the UI show
/// "file 2 of 3"; `done` / `total` restart for each part.
fn spawn_progress(app: AppHandle, publish_id: String, part: usize, parts: usize) -> mpsc::Sender<UploadEvent> {
    let (tx, mut rx) = mpsc::channel::<UploadEvent>(64);
    tokio::spawn(async move {
        while let Some(ev) = rx.recv().await {
            let (stage, done, total) = match ev {
                UploadEvent::Encrypting { chunks_done } => ("encrypting", chunks_done, None),
                UploadEvent::Encrypted { total_chunks } => ("quoting", 0, Some(total_chunks)),
                UploadEvent::ChunkQuoted { quoted, total } => ("quoting", quoted, Some(total)),
                UploadEvent::ChunkStored { stored, total } => ("storing", stored, Some(total)),
                _ => continue,
            };
            let _ = app.emit(
                "publish-progress",
                serde_json::json!({
                    "publish_id": publish_id, "part": part + 1, "parts": parts,
                    "stage": stage, "done": done, "total": total
                }),
            );
        }
    });
    tx
}

fn hex_addr(addr: &[u8; 32]) -> String {
    hex::encode(addr)
}

fn mode_name(info: &ExternalPaymentInfo) -> &'static str {
    match info {
        ExternalPaymentInfo::WaveBatch { .. } => "wave-batch",
        ExternalPaymentInfo::Merkle { .. } => "merkle",
    }
}

/// Encrypt and quote one public file with the mode `choose_payment_mode`
/// picks for its size, charging any wave-batch chunks to the publish's
/// memory budget.
#[allow(clippy::too_many_arguments)]
async fn prepare_part(
    app: &AppHandle,
    client: &Client,
    publish_id: &str,
    (part, parts): (usize, usize),
    label: String,
    kind: PartKind,
    path: &Path,
    size: u64,
    budget_left: &mut usize,
) -> Result<Part, String> {
    let (mode, uses): (PaymentMode, usize) = choose_payment_mode(estimated_chunks(size), *budget_left);
    *budget_left -= uses;
    let progress = spawn_progress(app.clone(), publish_id.to_string(), part, parts);
    let prepared = client
        .file_prepare_upload_with_mode(path, Visibility::Public, mode, Some(progress))
        .await
        .map_err(|e| format!("Failed to prepare \"{label}\": {e}"))?;
    if prepared.data_map_address.is_none() {
        return Err(format!("ant-core returned no public address for \"{label}\""));
    }
    Ok(Part { label, kind, prepared })
}

/// Encrypt and quote a small public file held in memory (a beacon).
/// Wave-batch: ant-core's in-memory path has no Merkle, and a beacon is 4 chunks.
async fn prepare_small(client: &Client, label: String, bytes: Vec<u8>) -> Result<Part, String> {
    let prepared = client
        .data_prepare_upload_with_visibility(Bytes::from(bytes), Visibility::Public)
        .await
        .map_err(|e| format!("Failed to prepare the {label}: {e}"))?;
    Ok(Part { label, kind: PartKind::Beacon, prepared })
}

// ── Commands ──

/// Lay the torrent out, then encrypt, quote and park every part, the
/// manifest and the beacons. Returns everything the frontend needs to pay.
/// Nothing is paid or stored yet.
#[tauri::command]
pub async fn prepare_publish(
    app: AppHandle,
    autonomi: tauri::State<'_, AutonomiState>,
    publish: tauri::State<'_, PublishState>,
    request: PublishRequest,
) -> Result<PublishQuote, String> {
    let (v1, v2) = (request.infohash_v1.as_deref(), request.infohash_v2.as_deref());
    let beacons = beacon_bytes(v1, v2)?;
    let beacon_addresses = beacons.iter().map(|b| beacon_address(b)).collect::<Result<Vec<_>, _>>()?;
    let torrent = torrent_reference(v1, v2)?;
    let exported = base64::engine::general_purpose::STANDARD
        .decode(request.metadata.trim())
        .map_err(|e| format!("The exported .torrent is not valid base64: {e}"))?;
    let metadata = tracker_less(&exported, v1, v2)?;
    let layout = plan_layout(&request.torrent_name, &request.files)?;

    let client_lock = autonomi.client.read().await;
    let client = client_lock.as_ref().ok_or("Not connected to Autonomi yet")?;
    require_write_ready(client).await?;
    publish.gc(std::time::Instant::now()).await;

    let temp_dir = temp_dir_for(&app, &request.publish_id).await?;
    // Sized once per publish from what the machine has free right now.
    let wave_budget = wave_budget_chunks(available_memory());
    let mut budget_left = wave_budget;
    let inputs = PrepareInputs { request: &request, layout: &layout, torrent, metadata: &metadata, beacons, beacon_addresses: &beacon_addresses };
    let (parts, manifest_address) = match prepare_all(&app, client, inputs, &temp_dir, &mut budget_left).await {
        Ok(p) => p,
        Err(e) => {
            remove_temp(&temp_dir);
            return Err(e);
        }
    };

    // Aggregate payments: every wave-batch intent into one list, every
    // Merkle batch in part order.
    let mut wave_payments = Vec::new();
    let mut wave_total = Amount::ZERO;
    let mut merkle_batches = Vec::new();
    let (mut total_chunks, mut already_stored, mut beacons_new) = (0, 0, 0);
    for part in &parts {
        // Beacons are not counted in `total_chunks` / `already_stored` (they
        // never were), so chunk figures stay comparable across devnet runs.
        if part.kind == PartKind::Beacon {
            let stored = part.prepared.data_map_address.is_some_and(|a| part.prepared.already_stored_addresses.contains(&a));
            beacons_new += usize::from(!stored);
        } else {
            total_chunks += part.prepared.total_chunks;
            already_stored += part.prepared.already_stored_addresses.len();
        }
        match &part.prepared.payment_info {
            ExternalPaymentInfo::WaveBatch { payment_intent, .. } => {
                wave_payments.extend(raw_payments(payment_intent));
                wave_total += payment_intent.total_amount;
            }
            ExternalPaymentInfo::Merkle { prepared_batches, .. } => {
                merkle_batches.extend(serialize_merkle_batches(prepared_batches));
            }
        }
    }

    // The bundle holds the small files plus the metadata (spec §6.0 R1).
    let bundled = layout.files.iter().filter(|f| !f.standalone()).count() + 1;
    let entries = parts
        .iter()
        .filter(|p| p.kind == PartKind::Entry)
        .map(|p| {
            let is_bundle = p.label == BUNDLE_ENTRY;
            EntrySummary {
                path: p.label.clone(),
                size: if is_bundle {
                    layout.files.iter().filter(|f| !f.standalone()).map(|f| f.size).sum::<u64>() + metadata.len() as u64
                } else {
                    layout.files.iter().find(|f| f.entry_path == p.label).map_or(0, |f| f.size)
                },
                kind: if is_bundle { "bundle" } else { "file" },
                files: if is_bundle { bundled } else { 1 },
                payment_mode: mode_name(&p.prepared.payment_info),
                chunks: p.prepared.total_chunks,
            }
        })
        .collect();

    let quote = PublishQuote {
        publish_id: request.publish_id.clone(),
        payment_mode: if merkle_batches.is_empty() { "wave-batch" } else { "merkle" }.into(),
        wave_payments,
        merkle_batches,
        wave_total_atto: wave_total.to_string(),
        address: hex_addr(&manifest_address),
        beacon_addresses: beacon_addresses.iter().map(hex_addr).collect(),
        total_chunks,
        already_stored,
        metadata_bytes: metadata.len(),
        is_folder: layout.files.len() > 1,
        entries,
        paths_version: PATHS_VERSION,
        wave_budget_chunks: wave_budget,
        wave_budget_used: wave_budget - budget_left,
    };

    publish.pending.write().await.insert(
        request.publish_id,
        PendingPublish {
            parts,
            manifest_address,
            beacon_addresses,
            beacons_new,
            temp_dir,
            created_at: std::time::Instant::now(),
            payment_started: false,
        },
    );
    Ok(quote)
}

/// What `prepare_all` lays out and quotes.
struct PrepareInputs<'a> {
    request: &'a PublishRequest,
    layout: &'a crate::publish_layout::Layout,
    torrent: TorrentReference,
    /// The tracker-less metadata, already checked against the infohashes.
    metadata: &'a [u8],
    beacons: Vec<Vec<u8>>,
    /// Computed locally from `beacons`; each prepared beacon must match.
    beacon_addresses: &'a [[u8; 32]],
}

/// The fallible middle of `prepare_publish`: everything that touches disk
/// and network, so the caller can clean up the temp dir on any failure.
/// Returns the parts in store order and the manifest's address.
async fn prepare_all(
    app: &AppHandle,
    client: &Client,
    inputs: PrepareInputs<'_>,
    temp_dir: &Path,
    budget_left: &mut usize,
) -> Result<(Vec<Part>, [u8; 32]), String> {
    let PrepareInputs { request, layout, torrent, metadata, beacons, beacon_addresses } = inputs;
    let located = locate_files(Path::new(&request.save_path), &layout.files)?;
    let (standalone, small): (Vec<_>, Vec<_>) = located.into_iter().partition(|(f, _)| f.standalone());

    // Parts in manifest order: stand-alone files by entry path, then the
    // bundle. Every publish has a bundle, since it always holds the metadata.
    let mut uploads: Vec<(String, PathBuf, u64)> = standalone
        .iter()
        .map(|(f, disk)| (f.entry_path.clone(), disk.clone(), f.size))
        .collect();
    uploads.sort_by(|a, b| a.0.cmp(&b.0));
    let bundle_path = temp_dir.join("bundle.tar");
    {
        let sources = small.iter().map(|(f, p)| ((*f).clone(), p.clone())).collect::<Vec<_>>();
        let (metadata, dest) = (metadata.to_vec(), bundle_path.clone());
        tokio::task::spawn_blocking(move || {
            let refs: Vec<(&PlannedFile, PathBuf)> = sources.iter().map(|(f, p)| (f, p.clone())).collect();
            build_bundle(&refs, &[(METADATA_PATH, metadata.as_slice())], &dest)
        })
        .await
        .map_err(|e| format!("bundle task failed: {e}"))??;
    }
    let bundle_size = std::fs::metadata(&bundle_path).map_err(|e| format!("bundle: {e}"))?.len();
    uploads.push((BUNDLE_ENTRY.to_string(), bundle_path, bundle_size));

    let parts_total = uploads.len() + 1 + beacons.len();
    let mut parts = Vec::with_capacity(parts_total);
    for (i, (label, path, size)) in uploads.iter().enumerate() {
        parts.push(prepare_part(app, client, &request.publish_id, (i, parts_total), label.clone(), PartKind::Entry, path, *size, budget_left).await?);
    }

    // The manifest: one Public entry per part, with the hashes ant-core
    // computed while encrypting.
    let mut manifest = Manifest::new(layout.name.clone());
    manifest.torrent = Some(torrent);
    for (part, (_, _, size)) in parts.iter().zip(&uploads) {
        manifest.entries.push(ManifestEntry {
            path: Some(part.label.clone()),
            size: Some(*size),
            sha256: Some(part.prepared.sha256),
            source: ContentRef::Public {
                address: part.prepared.data_map_address.ok_or("bug: no public address")?,
            },
        });
    }
    let bytes = manifest.encode().map_err(|e| format!("Could not build the manifest: {e}"))?;
    let path = temp_dir.join("manifest.ant");
    std::fs::write(&path, &bytes).map_err(|e| format!("manifest: {e}"))?;
    let manifest_part = prepare_part(
        app,
        client,
        &request.publish_id,
        (uploads.len(), parts_total),
        "manifest".into(),
        PartKind::Manifest,
        &path,
        bytes.len() as u64,
        budget_left,
    )
    .await?;
    let manifest_address = manifest_part.prepared.data_map_address.ok_or("bug: no public address")?;
    parts.push(manifest_part);

    for ((beacon, expected), name) in beacons.into_iter().zip(beacon_addresses).zip(beacon_labels(request)) {
        let part = prepare_small(client, name, beacon).await?;
        // The address anyone computes from the infohash must be where it lands.
        if part.prepared.data_map_address.as_ref() != Some(expected) {
            return Err(format!("bug: the {} would not land at its computed address", part.label));
        }
        parts.push(part);
    }

    Ok((parts, manifest_address))
}

/// Labels for `beacon_bytes`' output, in the same order.
fn beacon_labels(request: &PublishRequest) -> Vec<String> {
    [(request.infohash_v1.as_deref(), "beacon v1"), (request.infohash_v2.as_deref(), "beacon v2")]
        .into_iter()
        .filter(|(h, _)| non_empty(*h).is_some())
        .map(|(_, l)| l.to_string())
        .collect()
}

// ── Storing a paid publish ──
//
// Payment happens in the frontend; everything from here on stores what was
// paid for. A store that falls short (a part whose close group is briefly
// unreachable) is **not** a failure of the
// publish: the payment material is kept, retried a couple of times, and if
// still short the publish is parked as *stalled* so `resume_publish` can
// finish it later against the same payment — no re-quote, no second
// signature (ant-core's resumable finalize, #140).
//
// The resume handles live in memory only (ant-core's are not serialisable):
// quitting the app abandons a stalled publish, and a fresh publish of the
// same torrent then pays only for what is still missing.

/// Automatic resume attempts after the first try, before reporting a stall.
const AUTO_RESUME_ATTEMPTS: u32 = 2;
/// Wait before automatic resume attempt `n` (1-based): 10 s, then 30 s.
fn resume_backoff(attempt: u32) -> std::time::Duration {
    std::time::Duration::from_secs(if attempt <= 1 { 10 } else { 30 })
}

enum PartWork {
    Wave(PreparedUpload),
    Merkle(PreparedUpload, Vec<Option<[u8; 32]>>),
    /// Paid, partly stored: the rest stores against the same payment.
    Resume(FinalizeResume),
}

struct PartJob {
    index: usize,
    label: String,
    kind: PartKind,
    expected: Option<[u8; 32]>,
    work: PartWork,
}

/// Everything a paid publish still has to store, in order: the entries, then
/// the manifest, then the beacons. Parts are removed as they store.
pub struct StoreJob {
    parts: std::collections::VecDeque<PartJob>,
    parts_total: usize,
    tx_map: HashMap<QuoteHash, TxHash>,
    manifest_address: [u8; 32],
    beacon_addresses: Vec<[u8; 32]>,
    /// Beacons this publish stores (the rest were already on the network).
    beacons_new: usize,
    /// Chunks of the entries and the manifest; beacons are not counted.
    chunks_stored: usize,
    total_chunks: usize,
    temp_dir: PathBuf,
}

/// What `confirm_publish` and `resume_publish` return.
#[derive(Serialize)]
#[serde(tag = "state", rename_all = "snake_case")]
pub enum ConfirmOutcome {
    Complete(PublishResult),
    /// Paid, not fully stored; `resume_publish(publish_id)` continues it.
    Stalled { publish_id: String, message: String },
}

enum StoreError {
    /// Short of storage; the job keeps everything needed to retry.
    Stalled(String),
    /// Cannot continue (payment material lost or rejected).
    Fatal(String),
}

/// Test hook, debug builds only: with `ANTTORRENT_FAULT_STALL_ONCE=1` set, the
/// first publish of the session stalls after its entries are stored (before
/// the manifest), so the stall → resume path can be exercised on a devnet.
fn inject_stall_once() -> bool {
    #[cfg(debug_assertions)]
    {
        use std::sync::atomic::{AtomicBool, Ordering};
        static FIRED: AtomicBool = AtomicBool::new(false);
        std::env::var_os("ANTTORRENT_FAULT_STALL_ONCE").is_some() && !FIRED.swap(true, Ordering::SeqCst)
    }
    #[cfg(not(debug_assertions))]
    false
}

/// Drive a job as far as it will go. On `Stalled` the job holds exactly the
/// work that remains.
async fn run_store_job(app: &AppHandle, client: &Client, publish_id: &str, job: &mut StoreJob) -> Result<(), StoreError> {
    while let Some(part) = job.parts.pop_front() {
        if part.kind != PartKind::Entry && inject_stall_once() {
            job.parts.push_front(part);
            return Err(StoreError::Stalled("Injected stall (ANTTORRENT_FAULT_STALL_ONCE) — retry to finish.".into()));
        }
        let PartJob { index, label, kind, expected, work } = part;
        let progress = || Some(spawn_progress(app.clone(), publish_id.to_string(), index, job.parts_total));
        let fatal = |e: ant_core::data::Error| {
            StoreError::Fatal(format!("Publishing failed at \"{label}\" — your payment may have been taken. {e}"))
        };
        let mut outcome = match work {
            PartWork::Wave(p) => client.finalize_upload_resumable_with_progress(p, &job.tx_map, progress()).await,
            PartWork::Merkle(p, winners) => {
                client.finalize_upload_merkle_multi_resumable_with_progress(p, winners, progress()).await
            }
            PartWork::Resume(r) => client.finalize_resume_with_progress(r, progress()).await,
        }
        .map_err(fatal)?;

        let mut attempt = 0;
        let uploaded = loop {
            match outcome {
                FinalizeOutcome::Complete(r) => break r,
                FinalizeOutcome::Partial { result, resume } => {
                    if attempt == AUTO_RESUME_ATTEMPTS {
                        let done = match kind {
                            PartKind::Entry => "",
                            PartKind::Manifest => "Files published, but the manifest is not fully stored. ",
                            PartKind::Beacon => "Content published, but a beacon is not fully stored. ",
                        };
                        let message = format!(
                            "{done}\"{label}\": {} of {} chunks stored. Your payment is kept — retry to store the rest at no extra cost.",
                            result.chunks_stored, result.total_chunks
                        );
                        job.parts.push_front(PartJob { index, label, kind, expected, work: PartWork::Resume(resume) });
                        return Err(StoreError::Stalled(message));
                    }
                    attempt += 1;
                    tracing::warn!(
                        "publish {publish_id}: \"{label}\" stored {}/{}; resume attempt {attempt}",
                        result.chunks_stored,
                        result.total_chunks
                    );
                    tokio::time::sleep(resume_backoff(attempt)).await;
                    outcome = client.finalize_resume_with_progress(resume, progress()).await.map_err(fatal)?;
                }
            }
        };
        if uploaded.data_map_address != expected {
            return Err(StoreError::Fatal(format!("\"{label}\" stored at a different address than quoted")));
        }
        if kind != PartKind::Beacon {
            job.chunks_stored += uploaded.chunks_stored;
            job.total_chunks += uploaded.total_chunks;
        }
    }
    Ok(())
}

/// Run a job and turn the result into what the frontend sees: a completed
/// publish, a stalled one (parked for `resume_publish`), or an error.
async fn finish_store_job(
    app: &AppHandle,
    autonomi: &AutonomiState,
    publish: &PublishState,
    publish_id: String,
    mut job: StoreJob,
) -> Result<ConfirmOutcome, String> {
    let run = {
        let client_lock = autonomi.client.read().await;
        match client_lock.as_ref() {
            Some(client) => run_store_job(app, client, &publish_id, &mut job).await,
            None => Err(StoreError::Stalled("Not connected to Autonomi — retry once it reconnects.".into())),
        }
    };
    match run {
        Ok(()) => {
            remove_temp(&job.temp_dir);
            Ok(ConfirmOutcome::Complete(PublishResult {
                publish_id,
                address: hex_addr(&job.manifest_address),
                beacon_addresses: job.beacon_addresses.iter().map(hex_addr).collect(),
                beacons_stored: job.beacons_new,
                chunks_stored: job.chunks_stored,
                total_chunks: job.total_chunks,
            }))
        }
        Err(StoreError::Stalled(message)) => {
            tracing::warn!("publish {publish_id} stalled: {message}");
            publish.stalled.write().await.insert(publish_id.clone(), job);
            Ok(ConfirmOutcome::Stalled { publish_id, message })
        }
        Err(StoreError::Fatal(message)) => {
            remove_temp(&job.temp_dir);
            Err(message)
        }
    }
}

/// Store a paid publish: every entry, then the manifest, then — only if all
/// of that succeeded — the beacons.
///
/// `tx_hashes` covers every wave-batch quote paid; `winner_pool_hashes` has
/// one entry per Merkle batch, in the order `prepare_publish` listed them.
#[tauri::command]
pub async fn confirm_publish(
    app: AppHandle,
    autonomi: tauri::State<'_, AutonomiState>,
    publish: tauri::State<'_, PublishState>,
    publish_id: String,
    tx_hashes: HashMap<String, String>,
    winner_pool_hashes: Vec<Option<String>>,
) -> Result<ConfirmOutcome, String> {
    let pending = publish
        .pending
        .write()
        .await
        .remove(&publish_id)
        .ok_or("This publish has expired or was already confirmed — start again")?;
    let PendingPublish { parts, manifest_address, beacon_addresses, beacons_new, temp_dir, .. } = pending;

    let job = (|| {
        let tx_map = parse_tx_hashes(&tx_hashes)?;
        let mut winners = parse_winner_hashes(&winner_pool_hashes)?.into_iter();
        let parts_total = parts.len();
        let parts = parts
            .into_iter()
            .enumerate()
            .map(|(index, Part { label, kind, prepared })| {
                let expected = prepared.data_map_address;
                let work = match &prepared.payment_info {
                    ExternalPaymentInfo::WaveBatch { .. } => PartWork::Wave(prepared),
                    ExternalPaymentInfo::Merkle { prepared_batches, .. } => {
                        let mine: Vec<_> = winners.by_ref().take(prepared_batches.len()).collect();
                        PartWork::Merkle(prepared, mine)
                    }
                };
                PartJob { index, label, kind, expected, work }
            })
            .collect();
        Ok::<_, String>(StoreJob {
            parts,
            parts_total,
            tx_map,
            manifest_address,
            beacon_addresses,
            beacons_new,
            chunks_stored: 0,
            total_chunks: 0,
            temp_dir: temp_dir.clone(),
        })
    })();
    let job = match job {
        Ok(job) => job,
        Err(e) => {
            remove_temp(&temp_dir);
            return Err(format!("Publishing could not start — your payment may have been taken. {e}"));
        }
    };
    finish_store_job(&app, &autonomi, &publish, publish_id, job).await
}

/// Continue a stalled publish against the payment already made.
#[tauri::command]
pub async fn resume_publish(
    app: AppHandle,
    autonomi: tauri::State<'_, AutonomiState>,
    publish: tauri::State<'_, PublishState>,
    publish_id: String,
) -> Result<ConfirmOutcome, String> {
    let job = publish
        .stalled
        .write()
        .await
        .remove(&publish_id)
        .ok_or("Nothing to resume for this publish — it finished, or the app was restarted since it stalled")?;
    finish_store_job(&app, &autonomi, &publish, publish_id, job).await
}

/// The frontend is about to ask the wallet to pay (or to continue paying).
/// Keeps the publish until it is confirmed, however long that takes, and fails
/// before anything is paid if it has already expired.
#[tauri::command]
pub async fn begin_payment(publish: tauri::State<'_, PublishState>, publish_id: String) -> Result<(), String> {
    publish.begin_payment(&publish_id).await
}

/// Abandon a prepared publish: the user cancelled, or its payment failed and
/// the frontend is certain that `nothing_paid`. Frees the parked uploads and
/// deletes the temp files. Refuses a publish that is, or may be, paid for.
#[tauri::command]
pub async fn cancel_publish(
    publish: tauri::State<'_, PublishState>,
    publish_id: String,
    nothing_paid: bool,
) -> Result<(), String> {
    publish.discard(&publish_id, nothing_paid).await
}

#[derive(Serialize)]
pub struct RetrieveResult {
    /// Manifest entries written (stand-alone files, plus the bundle).
    pub entries_written: usize,
    /// Torrent files unpacked from the bundle.
    pub bundle_files: usize,
    /// One line per entry that failed; nothing is left at its target.
    pub failed: Vec<String>,
    /// The torrent's tracker-less metadata from the bundle, base64; `None`
    /// for a publish without it. Never written into `dest_dir`.
    pub metadata: Option<String>,
}

/// Fetch a publish by its manifest address and lay it out under `dest_dir`:
/// every entry through ant-core's `extract_manifest` (portable-path and
/// containment checks, SHA-256 verified), then the bundle unpacked in place
/// and removed. The result is the torrent's files under their entry paths;
/// the bundle's `.anttorrent/` files are returned, not written.
///
/// The basis of spec §3.6's retrieve flow. Not yet wired into the UI, and
/// nothing here checks the metadata against an infohash: R7's caller must,
/// before trusting it, and then let qBittorrent recheck every piece.
#[tauri::command]
pub async fn retrieve_publish(
    autonomi: tauri::State<'_, AutonomiState>,
    address: String,
    dest_dir: String,
) -> Result<RetrieveResult, String> {
    let addr = parse_address(&address)?;

    let client_lock = autonomi.client.read().await;
    let client = client_lock.as_ref().ok_or("Not connected to Autonomi")?;

    let data_map = client
        .data_map_fetch(&addr)
        .await
        .map_err(|e| format!("No manifest at that address: {e}"))?;
    let bytes = client
        .data_download(&data_map)
        .await
        .map_err(|e| format!("Could not fetch the manifest: {e}"))?;
    let manifest = Manifest::decode(&bytes).map_err(|e| format!("Not an AntTorrent manifest: {e}"))?;

    let dest = PathBuf::from(&dest_dir);
    let options = ant_core::data::manifest::extract::ExtractOptions {
        output_root: dest.clone(),
        selection: Vec::new(),
        overwrite: false,
        concurrency: std::num::NonZeroUsize::new(2).expect("non-zero"),
        cancel: tokio_util::sync::CancellationToken::new(),
    };
    // `extract_manifest`'s future cannot be proven `Send` (its entry stream
    // borrows across awaits), which a Tauri command requires. Drive it to
    // completion on this worker thread instead: `block_in_place` needs
    // neither `Send` nor `'static`, and the client stays behind its lock.
    let report = tokio::task::block_in_place(|| {
        tokio::runtime::Handle::current().block_on(ant_core::data::extract_manifest(client, &manifest, &options, None))
    })
    .map_err(|e| format!("Could not extract the publish: {e}"))?;

    let mut failed = Vec::new();
    let mut entries_written = 0;
    for entry in &report.entries {
        match &entry.status {
            ant_core::data::EntryStatus::Written { .. } => entries_written += 1,
            ant_core::data::EntryStatus::Failed { error } => failed.push(format!("{}: {error}", entry.name)),
            ant_core::data::EntryStatus::Cancelled => failed.push(format!("{}: cancelled", entry.name)),
        }
    }

    let bundle = dest.join(BUNDLE_ENTRY);
    let (bundle_files, metadata) = if bundle.is_file() {
        tokio::task::spawn_blocking(move || unpack_bundle(&bundle, &dest))
            .await
            .map_err(|e| format!("bundle task failed: {e}"))??
    } else {
        (0, None)
    };

    Ok(RetrieveResult {
        entries_written,
        bundle_files,
        failed,
        metadata: metadata.map(|m| base64::engine::general_purpose::STANDARD.encode(m)),
    })
}

/// Unpack a retrieved bundle into `dest` and remove it. Torrent files are
/// written; the metadata is returned instead, and any other `.anttorrent/`
/// file is skipped. Returns the torrent files written and the metadata.
fn unpack_bundle(bundle: &Path, dest: &Path) -> Result<(usize, Option<Vec<u8>>), String> {
    use std::io::Read;
    let file = std::fs::File::open(bundle).map_err(|e| format!("bundle: {e}"))?;
    let mut archive = tar::Archive::new(file);
    let (mut count, mut metadata) = (0, None);
    for entry in archive.entries().map_err(|e| format!("bundle: {e}"))? {
        let mut entry = entry.map_err(|e| format!("bundle: {e}"))?;
        let path = entry.path().map_err(|e| format!("bundle: {e}"))?.to_string_lossy().replace('\\', "/");
        if path == METADATA_PATH {
            let mut bytes = Vec::new();
            entry.read_to_end(&mut bytes).map_err(|e| format!("bundle: {e}"))?;
            metadata = Some(bytes);
            continue;
        }
        if path.split('/').next() == Some(METADATA_DIR) {
            continue;
        }
        // `unpack_in` refuses absolute paths and `..`, so an entry can never
        // land outside `dest`.
        if entry.unpack_in(dest).map_err(|e| format!("bundle: {e}"))? {
            count += 1;
        }
    }
    std::fs::remove_file(bundle).map_err(|e| format!("bundle: {e}"))?;
    Ok((count, metadata))
}

/// Whether a torrent is on Autonomi: looks for its beacon at the address
/// computed from the infohash (40 hex for v1, 64 for v2). One existence
/// probe, no download. "available" or "not_pinned" (spec §4.3).
///
/// A beacon says only that someone published this infohash; it carries no
/// address. Lives here, beside `beacon_bytes`, until discovery_ops.rs exists.
#[tauri::command]
pub async fn check_beacon(autonomi: tauri::State<'_, AutonomiState>, infohash: String) -> Result<&'static str, String> {
    let hash = infohash.trim();
    let beacon = match hash.len() {
        40 => beacon_bytes(Some(hash), None)?,
        64 => beacon_bytes(None, Some(hash))?,
        _ => return Err("An infohash is 40 (v1) or 64 (v2) hex characters".into()),
    }
    .remove(0);
    let address = beacon_address(&beacon)?;
    let client_lock = autonomi.client.read().await;
    let client = client_lock.as_ref().ok_or("Not connected to Autonomi")?;
    let exists = client.chunk_exists(&address).await.map_err(|e| format!("Could not check Autonomi: {e}"))?;
    Ok(if exists { "available" } else { "not_pinned" })
}

fn parse_address(address: &str) -> Result<[u8; 32], String> {
    hex::decode(address.trim().trim_start_matches("0x"))
        .ok()
        .and_then(|b| b.try_into().ok())
        .ok_or_else(|| "Address must be 64 hex characters".into())
}

fn parse_tx_hashes(tx_hashes: &HashMap<String, String>) -> Result<HashMap<QuoteHash, TxHash>, String> {
    tx_hashes
        .iter()
        .map(|(quote_hex, tx_hex)| {
            let quote: [u8; 32] = hex::decode(quote_hex.trim_start_matches("0x"))
                .ok()
                .and_then(|b| b.try_into().ok())
                .ok_or_else(|| format!("invalid quote hash {quote_hex}"))?;
            let tx: [u8; 32] = hex::decode(tx_hex.trim_start_matches("0x"))
                .ok()
                .and_then(|b| b.try_into().ok())
                .ok_or_else(|| format!("invalid tx hash {tx_hex}"))?;
            Ok((QuoteHash::from(quote), TxHash::from(tx)))
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A `PublishState` holding prepared publishes "idle" and "paying", the
    /// second with its payment started.
    async fn two_prepared() -> PublishState {
        let state = PublishState::default();
        for id in ["idle", "paying"] {
            state.pending.write().await.insert(
                id.into(),
                PendingPublish {
                    parts: Vec::new(),
                    manifest_address: [0; 32],
                    beacon_addresses: Vec::new(),
                    beacons_new: 0,
                    temp_dir: std::env::temp_dir().join(format!("anttorrent-no-such-dir-{id}")),
                    created_at: std::time::Instant::now(),
                    payment_started: false,
                },
            );
        }
        state.begin_payment("paying").await.unwrap();
        state
    }

    #[test]
    fn a_publish_being_paid_for_never_expires() {
        tauri::async_runtime::block_on(async {
            let state = two_prepared().await;
            let now = std::time::Instant::now();
            state.gc(now + PENDING_PUBLISH_TTL / 2).await;
            assert_eq!(state.pending.read().await.len(), 2);

            state.gc(now + PENDING_PUBLISH_TTL * 10).await;
            let pending = state.pending.read().await;
            assert!(pending.contains_key("paying"));
            assert!(!pending.contains_key("idle"));
        });
    }

    #[test]
    fn payment_cannot_start_on_an_expired_publish() {
        tauri::async_runtime::block_on(async {
            let state = two_prepared().await;
            state.gc(std::time::Instant::now() + PENDING_PUBLISH_TTL * 2).await;
            assert!(state.begin_payment("idle").await.unwrap_err().contains("expired"));
            // Continuing a payment starts it again: that must be harmless.
            assert!(state.begin_payment("paying").await.is_ok());
        });
    }

    #[test]
    fn a_publish_being_paid_for_is_discarded_only_if_nothing_was_paid() {
        tauri::async_runtime::block_on(async {
            let state = two_prepared().await;
            state.discard("idle", false).await.unwrap();
            assert!(state.discard("paying", false).await.is_err());
            assert!(state.pending.read().await.contains_key("paying"));
            state.discard("paying", true).await.unwrap();
            assert!(state.pending.read().await.is_empty());
        });
    }

    #[test]
    fn beacon_is_v1_hash_plus_marker() {
        let v1 = "0123456789abcdef0123456789abcdef01234567";
        let all = beacon_bytes(Some(v1), None).unwrap();
        assert_eq!(all.len(), 1);
        let b = &all[0];
        assert_eq!(b.len(), 37);
        assert_eq!(&b[..20], hex::decode(v1).unwrap().as_slice());
        assert_eq!(&b[20..], BEACON_MARKER);
    }

    /// Beacons are public files since 2026-12-12 (spec §6.0 R0), and their
    /// address is self-encryption's, computed locally. Pinned so an ant-core
    /// or self_encryption upgrade that moves it fails here, not silently on
    /// the network: if it does, lookups must try the old address too.
    #[test]
    fn beacon_address_is_pinned() {
        let beacon = beacon_bytes(Some(&"00".repeat(20)), None).unwrap().remove(0);
        assert_eq!(hex::encode(beacon_address(&beacon).unwrap()), PINNED_V1_ZERO_BEACON);
        // Distinct infohashes, distinct addresses.
        let other = beacon_bytes(Some(&"01".repeat(20)), None).unwrap().remove(0);
        assert_ne!(beacon_address(&other).unwrap(), beacon_address(&beacon).unwrap());
    }

    const PINNED_V1_ZERO_BEACON: &str = "8eec0bbd46d2d64a4d2df62e7cca2a37ff5e1b65ef764895160c991007afb364";

    #[test]
    fn hybrid_gets_both_beacons_v1_first() {
        let v1 = "00".repeat(20);
        let v2 = "11".repeat(32);
        let lens = |b: Vec<Vec<u8>>| b.iter().map(Vec::len).collect::<Vec<_>>();
        assert_eq!(lens(beacon_bytes(Some(&v1), Some(&v2)).unwrap()), [37, 49]);
        assert_eq!(lens(beacon_bytes(Some(""), Some(&v2)).unwrap()), [49]);
        assert_eq!(lens(beacon_bytes(Some(&v1), Some("  ")).unwrap()), [37]);
        assert!(beacon_bytes(None, None).is_err());
        assert!(beacon_bytes(Some("abcd"), None).is_err());
        assert!(beacon_bytes(Some(&v1), Some("abcd")).is_err());
    }

    #[test]
    fn torrent_reference_keeps_both_hashes() {
        let r = torrent_reference(Some(&"00".repeat(20)), Some(&"11".repeat(32))).unwrap();
        assert!(r.info_hash_v1.is_some() && r.info_hash_v2.is_some());
        let r = torrent_reference(Some(""), Some(&"11".repeat(32))).unwrap();
        assert!(r.info_hash_v1.is_none() && r.info_hash_v2.is_some());
    }

    #[test]
    fn locate_refuses_size_mismatch_and_escapes() {
        let base = std::env::temp_dir().join(format!("anttorrent-locate-{}", std::process::id()));
        std::fs::create_dir_all(base.join("T")).unwrap();
        std::fs::write(base.join("T").join("a.bin"), b"abc").unwrap();
        let f = |name: &str, size| PlannedFile { index: 0, torrent_path: name.into(), entry_path: "a.bin".into(), size };

        assert_eq!(locate_files(&base, &[f("T/a.bin", 3)]).unwrap().len(), 1);
        assert!(locate_files(&base, &[f("T/a.bin", 4)]).unwrap_err().contains("still downloading"));
        assert!(locate_files(&base, &[f("T/missing", 1)]).unwrap_err().contains("missing"));
        // A `..` that climbs out and back in resolves inside: allowed.
        assert!(locate_files(&base.join("T"), &[f("../T/a.bin", 3)]).is_ok());
        // A `..` that climbs out of the save folder is refused.
        std::fs::write(base.join("outside.bin"), b"abc").unwrap();
        assert!(locate_files(&base.join("T"), &[f("../outside.bin", 3)]).unwrap_err().contains("outside"));
        std::fs::remove_dir_all(&base).unwrap();
    }
}

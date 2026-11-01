//! AntTorrent's Publish flow: store a completed torrent on Autonomi
//! **publicly** as a hybrid manifest, plus the infohash beacon (spec §4.1,
//! §4.3).
//!
//! AntTorrent only publishes — there is no private upload (owner decision
//! 2026-09-27, spec §3.5). Everything here is `Visibility::Public`.
//!
//! **The format** (owner decision 2026-11-01): every file of at least
//! `SPLIT_THRESHOLD` is published as its own public file; all smaller files
//! go into one deterministic tar bundle; an ADR-0006 `.ant` manifest lists
//! them and is stored as one raw chunk (a public file if it is too big for a
//! chunk). **The manifest's address is the torrent's published address.** The
//! layout rules live in `publish_layout.rs`.
//!
//! External signer only (WalletConnect, or the devnet key through the same
//! code): `prepare_publish` encrypts and quotes every part and parks them; the
//! frontend pays on-chain; `confirm_publish` stores the entries, then the
//! manifest, then the beacon — each only after the one before has stored. A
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
use ant_core::data::{
    compute_address, finalize_batch_payment, Client, ContentRef, ExternalPaymentInfo, Manifest,
    ManifestEntry, PaymentIntent, PaymentMode, PreparedChunk, PreparedUpload, TorrentReference,
    UploadEvent, Visibility, MAX_CHUNK_SIZE,
};
use bytes::Bytes;
use evmlib::common::{Amount, QuoteHash, TxHash};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::{mpsc, RwLock};

/// Fixed marker appended to the infohash to form the beacon (spec §4.3).
const BEACON_MARKER: &[u8] = b"ANTTORRENT_PIN_v1";

/// Peers that must accept a raw chunk (beacon, manifest). Mirrors
/// ant-protocol's `CLOSE_GROUP_MAJORITY` (7 / 2 + 1), which ant-core does not
/// re-export.
const CHUNK_QUORUM: usize = 4;

/// Pending publishes older than this are garbage-collected (and their temp
/// files removed). Matches `autonomi_ops::PENDING_UPLOAD_TTL`.
const PENDING_PUBLISH_TTL: std::time::Duration = std::time::Duration::from_secs(30 * 60);

// ── State ──

/// One public file upload within a publish: a stand-alone torrent file, the
/// bundle, or (rarely) the manifest itself.
struct Part {
    /// Entry path, or "manifest".
    label: String,
    prepared: PreparedUpload,
}

enum ManifestStore {
    /// One raw chunk; `None` when that chunk already exists.
    Chunk { prepared: Option<PreparedChunk> },
    /// Too big for a chunk: the last `Part` is the manifest as a public file.
    File,
}

pub struct PendingPublish {
    /// Entries in manifest order, then the manifest file if `ManifestStore::File`.
    parts: Vec<Part>,
    manifest: ManifestStore,
    manifest_address: [u8; 32],
    /// `None` when the beacon already exists on the network.
    beacon: Option<PreparedChunk>,
    beacon_address: [u8; 32],
    /// The bundle and any manifest file; removed when the publish ends.
    temp_dir: PathBuf,
    created_at: std::time::Instant,
}

#[derive(Default)]
pub struct PublishState {
    pending: RwLock<HashMap<String, PendingPublish>>,
}

impl PublishState {
    async fn gc(&self) {
        let cutoff = std::time::Instant::now() - PENDING_PUBLISH_TTL;
        self.pending.write().await.retain(|_, p| {
            let keep = p.created_at > cutoff;
            if !keep {
                remove_temp(&p.temp_dir);
            }
            keep
        });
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
    /// Every wave-batch payment — all wave-batch parts, the manifest chunk
    /// and the beacon — paid together in one `payForQuotes` call.
    pub wave_payments: Vec<RawPayment>,
    /// Merkle batches of every Merkle part, in part order, one
    /// `payForMerkleTree` each. `confirm_publish` takes the winner hashes in
    /// this same order.
    pub merkle_batches: Vec<SerializedMerkleBatch>,
    /// Sum of all wave-batch amounts, atto. Merkle cost is settled on-chain.
    pub wave_total_atto: String,
    /// The torrent's published address: the manifest's. Known before paying.
    pub address: String,
    /// "chunk" (raw chunk at `address`) or "file" (public file at `address`).
    pub manifest_storage: &'static str,
    pub beacon_address: String,
    pub total_chunks: usize,
    pub already_stored: usize,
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
    pub manifest_storage: &'static str,
    pub beacon_address: String,
    /// False if the beacon already existed (someone published this before).
    pub beacon_stored: bool,
    pub chunks_stored: usize,
    pub total_chunks: usize,
}

// ── Beacon ──

/// Beacon bytes: raw infohash ‖ `ANTTORRENT_PIN_v1` (spec §4.3).
///
/// A hybrid torrent has both hashes; the v1 hash is used whenever there is
/// one, so a v1-only client can find beacons written by a hybrid-aware one.
/// Pure v2 torrents use the 32-byte v2 hash. (Assumption recorded in
/// docs/PROGRESS.md — the spec does not say which a hybrid uses.)
pub fn beacon_bytes(infohash_v1: Option<&str>, infohash_v2: Option<&str>) -> Result<Vec<u8>, String> {
    let (hex_str, len) = match (non_empty(infohash_v1), non_empty(infohash_v2)) {
        (Some(v1), _) => (v1, 20),
        (None, Some(v2)) => (v2, 32),
        (None, None) => return Err("torrent has no infohash".into()),
    };
    let hash = hex::decode(hex_str).map_err(|e| format!("invalid infohash hex: {e}"))?;
    if hash.len() != len {
        return Err(format!("infohash is {} bytes, expected {len}", hash.len()));
    }
    Ok([hash.as_slice(), BEACON_MARKER].concat())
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

/// Store a paid raw chunk on `CHUNK_QUORUM` of its quoted peers.
///
/// ant-core's own close-group PUT is `pub(crate)`, so this repeats its
/// essential behaviour with the public `chunk_put_with_proof`: every peer
/// accepts the same proof, and we walk the ordered put-target list until a
/// majority has stored it. Replace with a public ant-core API if one appears.
async fn store_paid_chunk(client: &Client, paid: ant_core::data::PaidChunk) -> Result<(), String> {
    let mut stored = 0usize;
    let mut failures = Vec::new();
    for (peer_id, addrs) in &paid.quoted_peers {
        match client
            .chunk_put_with_proof(paid.content.clone(), paid.proof_bytes.clone(), peer_id, addrs)
            .await
        {
            Ok(_) => {
                stored += 1;
                if stored >= CHUNK_QUORUM {
                    return Ok(());
                }
            }
            Err(e) => failures.push(format!("{peer_id}: {e}")),
        }
    }
    Err(format!(
        "stored on {stored} peers, need {CHUNK_QUORUM} ({})",
        failures.join("; ")
    ))
}

async fn store_prepared_chunk(
    client: &Client,
    prepared: PreparedChunk,
    tx_map: &HashMap<QuoteHash, TxHash>,
) -> Result<(), String> {
    let mut paid = finalize_batch_payment(vec![prepared], tx_map).map_err(|e| format!("payment not found: {e}"))?;
    let paid = paid.pop().ok_or("not paid")?;
    store_paid_chunk(client, paid).await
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
    Ok(Part { label, prepared })
}

// ── Commands ──

/// Lay the torrent out, then encrypt, quote and park every part, the
/// manifest and the beacon. Returns everything the frontend needs to pay.
/// Nothing is paid or stored yet.
#[tauri::command]
pub async fn prepare_publish(
    app: AppHandle,
    autonomi: tauri::State<'_, AutonomiState>,
    publish: tauri::State<'_, PublishState>,
    request: PublishRequest,
) -> Result<PublishQuote, String> {
    let beacon = beacon_bytes(request.infohash_v1.as_deref(), request.infohash_v2.as_deref())?;
    let beacon_address = compute_address(&beacon);
    let torrent = torrent_reference(request.infohash_v1.as_deref(), request.infohash_v2.as_deref())?;
    let layout = plan_layout(&request.torrent_name, &request.files)?;

    let client_lock = autonomi.client.read().await;
    let client = client_lock.as_ref().ok_or("Not connected to Autonomi yet")?;
    require_write_ready(client).await?;
    publish.gc().await;

    let temp_dir = temp_dir_for(&app, &request.publish_id).await?;
    // Sized once per publish from what the machine has free right now.
    let wave_budget = wave_budget_chunks(available_memory());
    let mut budget_left = wave_budget;
    let prepared = prepare_all(&app, client, &request, &layout, torrent, beacon, &temp_dir, &mut budget_left).await;
    let (parts, manifest, manifest_address, beacon) = match prepared {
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
    let (mut total_chunks, mut already_stored) = (0, 0);
    for part in &parts {
        total_chunks += part.prepared.total_chunks;
        already_stored += part.prepared.already_stored_addresses.len();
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
    let manifest_storage = match &manifest {
        ManifestStore::Chunk { prepared, .. } => {
            total_chunks += 1;
            match prepared {
                Some(chunk) => {
                    let intent = PaymentIntent::from_prepared_chunks(std::slice::from_ref(chunk));
                    wave_payments.extend(raw_payments(&intent));
                    wave_total += intent.total_amount;
                }
                None => already_stored += 1,
            }
            "chunk"
        }
        ManifestStore::File => "file",
    };
    let beacon_intent = PaymentIntent::from_prepared_chunks(beacon.as_slice());
    wave_payments.extend(raw_payments(&beacon_intent));
    wave_total += beacon_intent.total_amount;

    let bundled = layout.files.iter().filter(|f| !f.standalone()).count();
    let entries = parts
        .iter()
        .filter(|p| p.label != "manifest")
        .map(|p| {
            let is_bundle = p.label == BUNDLE_ENTRY;
            EntrySummary {
                path: p.label.clone(),
                size: if is_bundle {
                    layout.files.iter().filter(|f| !f.standalone()).map(|f| f.size).sum()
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
        manifest_storage,
        beacon_address: hex_addr(&beacon_address),
        total_chunks,
        already_stored,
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
            manifest,
            manifest_address,
            beacon,
            beacon_address,
            temp_dir,
            created_at: std::time::Instant::now(),
        },
    );
    Ok(quote)
}

type Prepared = (Vec<Part>, ManifestStore, [u8; 32], Option<PreparedChunk>);

/// The fallible middle of `prepare_publish`: everything that touches disk
/// and network, so the caller can clean up the temp dir on any failure.
#[allow(clippy::too_many_arguments)]
async fn prepare_all(
    app: &AppHandle,
    client: &Client,
    request: &PublishRequest,
    layout: &crate::publish_layout::Layout,
    torrent: TorrentReference,
    beacon: Vec<u8>,
    temp_dir: &Path,
    budget_left: &mut usize,
) -> Result<Prepared, String> {
    let located = locate_files(Path::new(&request.save_path), &layout.files)?;
    let (standalone, small): (Vec<_>, Vec<_>) = located.into_iter().partition(|(f, _)| f.standalone());

    // Parts in manifest order: stand-alone files by entry path, then the bundle.
    let mut uploads: Vec<(String, PathBuf, u64)> = standalone
        .iter()
        .map(|(f, disk)| (f.entry_path.clone(), disk.clone(), f.size))
        .collect();
    uploads.sort_by(|a, b| a.0.cmp(&b.0));
    if !small.is_empty() {
        let bundle_path = temp_dir.join("bundle.tar");
        let (sources, dest) = (small.iter().map(|(f, p)| ((*f).clone(), p.clone())).collect::<Vec<_>>(), bundle_path.clone());
        tokio::task::spawn_blocking(move || {
            let refs: Vec<(&PlannedFile, PathBuf)> = sources.iter().map(|(f, p)| (f, p.clone())).collect();
            build_bundle(&refs, &dest)
        })
        .await
        .map_err(|e| format!("bundle task failed: {e}"))??;
        let size = std::fs::metadata(&bundle_path).map_err(|e| format!("bundle: {e}"))?.len();
        uploads.push((BUNDLE_ENTRY.to_string(), bundle_path, size));
    }

    let parts_total = uploads.len() + 1;
    let mut parts = Vec::with_capacity(parts_total);
    for (i, (label, path, size)) in uploads.into_iter().enumerate() {
        parts.push(prepare_part(app, client, &request.publish_id, (i, parts_total), label, &path, size, budget_left).await?);
    }

    // The manifest: one Public entry per part, with the hashes ant-core
    // computed while encrypting.
    let mut manifest = Manifest::new(layout.name.clone());
    manifest.torrent = Some(torrent);
    for part in &parts {
        let size = std::fs::metadata(if part.label == BUNDLE_ENTRY {
            temp_dir.join("bundle.tar")
        } else {
            standalone
                .iter()
                .find(|(f, _)| f.entry_path == part.label)
                .map(|(_, p)| p.clone())
                .ok_or("bug: part without a file")?
        })
        .map(|m| m.len())
        .ok();
        manifest.entries.push(ManifestEntry {
            path: Some(part.label.clone()),
            size,
            sha256: Some(part.prepared.sha256),
            source: ContentRef::Public {
                address: part.prepared.data_map_address.ok_or("bug: no public address")?,
            },
        });
    }
    let bytes = manifest.encode().map_err(|e| format!("Could not build the manifest: {e}"))?;

    let (manifest_store, manifest_address) = if bytes.len() <= MAX_CHUNK_SIZE {
        let content = Bytes::from(bytes);
        let address = compute_address(&content);
        let prepared = client
            .prepare_chunk_payment(content)
            .await
            .map_err(|e| format!("Failed to quote the manifest: {e}"))?;
        (ManifestStore::Chunk { prepared }, address)
    } else {
        let path = temp_dir.join("manifest.ant");
        std::fs::write(&path, &bytes).map_err(|e| format!("manifest: {e}"))?;
        let part = prepare_part(
            app,
            client,
            &request.publish_id,
            (parts_total - 1, parts_total),
            "manifest".into(),
            &path,
            bytes.len() as u64,
            budget_left,
        )
        .await?;
        let address = part.prepared.data_map_address.ok_or("bug: no public address")?;
        parts.push(part);
        (ManifestStore::File, address)
    };

    let beacon = client
        .prepare_chunk_payment(Bytes::from(beacon))
        .await
        .map_err(|e| format!("Failed to quote beacon: {e}"))?;

    Ok((parts, manifest_store, manifest_address, beacon))
}

/// Store a paid publish: every entry, then the manifest, then — only if all
/// of that succeeded — the beacon.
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
) -> Result<PublishResult, String> {
    let pending = publish
        .pending
        .write()
        .await
        .remove(&publish_id)
        .ok_or("This publish has expired or was already confirmed — start again")?;
    let PendingPublish { parts, manifest, manifest_address, beacon, beacon_address, temp_dir, .. } = pending;

    let manifest_storage = if matches!(manifest, ManifestStore::File) { "file" } else { "chunk" };
    let result = async {
        let client_lock = autonomi.client.read().await;
        let client = client_lock.as_ref().ok_or("Not connected to Autonomi")?;

        let tx_map = parse_tx_hashes(&tx_hashes)?;
        let mut winners = parse_winner_hashes(&winner_pool_hashes)?.into_iter();
        let (mut chunks_stored, mut total_chunks) = (0, 0);
        let parts_total = parts.len();

        for (i, Part { label, prepared }) in parts.into_iter().enumerate() {
            let expected = prepared.data_map_address;
            let progress = spawn_progress(app.clone(), publish_id.clone(), i, parts_total);
            let uploaded = match &prepared.payment_info {
                ExternalPaymentInfo::WaveBatch { .. } => {
                    client.finalize_upload_with_progress(prepared, &tx_map, Some(progress)).await
                }
                ExternalPaymentInfo::Merkle { prepared_batches, .. } => {
                    let mine: Vec<_> = winners.by_ref().take(prepared_batches.len()).collect();
                    client
                        .finalize_upload_merkle_multi_with_progress(prepared, mine, Some(progress))
                        .await
                }
            }
            // PartialUpload is an error here, never a success: some chunks
            // were paid for but are not retrievable. Nothing after this part —
            // later parts, the manifest, the beacon — is written.
            .map_err(|e| format!("Publishing did not complete at \"{label}\" — your payment may have been taken. {e}"))?;
            if uploaded.data_map_address != expected {
                return Err(format!("\"{label}\" stored at a different address than quoted"));
            }
            chunks_stored += uploaded.chunks_stored;
            total_chunks += uploaded.total_chunks;
        }

        if let ManifestStore::Chunk { prepared, .. } = manifest {
            total_chunks += 1;
            if let Some(chunk) = prepared {
                store_prepared_chunk(client, chunk, &tx_map)
                    .await
                    .map_err(|e| format!("Files published, but storing the manifest failed — retry to finish. {e}"))?;
                chunks_stored += 1;
            }
        }

        let beacon_stored = match beacon {
            None => false,
            Some(chunk) => {
                store_prepared_chunk(client, chunk, &tx_map)
                    .await
                    .map_err(|e| format!("Content published, but storing the beacon failed: {e}"))?;
                true
            }
        };

        Ok::<_, String>(PublishResult {
            publish_id: publish_id.clone(),
            address: hex_addr(&manifest_address),
            manifest_storage,
            beacon_address: hex_addr(&beacon_address),
            beacon_stored,
            chunks_stored,
            total_chunks,
        })
    }
    .await;

    remove_temp(&temp_dir);
    result
}

/// Abandon a prepared publish (the user cancelled, or payment failed before
/// anything was paid). Frees the parked uploads and deletes the temp files.
#[tauri::command]
pub async fn cancel_publish(publish: tauri::State<'_, PublishState>, publish_id: String) -> Result<(), String> {
    if let Some(p) = publish.pending.write().await.remove(&publish_id) {
        remove_temp(&p.temp_dir);
    }
    Ok(())
}

#[derive(Serialize)]
pub struct RetrieveResult {
    /// Manifest entries written (stand-alone files, plus the bundle).
    pub entries_written: usize,
    /// Files unpacked from the bundle.
    pub bundle_files: usize,
    /// One line per entry that failed; nothing is left at its target.
    pub failed: Vec<String>,
}

/// Fetch a publish by its manifest address and lay it out under `dest_dir`:
/// every entry through ant-core's `extract_manifest` (portable-path and
/// containment checks, SHA-256 verified), then the bundle unpacked in place
/// and removed. The result is the torrent's files under their entry paths.
///
/// The basis of spec §3.6's retrieve flow. Not yet wired into the UI, and it
/// does not yet verify against the torrent's piece hashes (§4.3) — that comes
/// with retrieval proper.
#[tauri::command]
pub async fn retrieve_publish(
    autonomi: tauri::State<'_, AutonomiState>,
    address: String,
    manifest_storage: String,
    dest_dir: String,
) -> Result<RetrieveResult, String> {
    let addr: [u8; 32] = hex::decode(address.trim().trim_start_matches("0x"))
        .ok()
        .and_then(|b| b.try_into().ok())
        .ok_or("Address must be 64 hex characters")?;

    let client_lock = autonomi.client.read().await;
    let client = client_lock.as_ref().ok_or("Not connected to Autonomi")?;

    let bytes = match manifest_storage.as_str() {
        "chunk" => {
            client
                .chunk_get(&addr)
                .await
                .map_err(|e| format!("Could not fetch the manifest: {e}"))?
                .ok_or("No manifest at that address")?
                .content
        }
        "file" => {
            let data_map = client
                .data_map_fetch(&addr)
                .await
                .map_err(|e| format!("No manifest at that address: {e}"))?;
            client
                .data_download(&data_map)
                .await
                .map_err(|e| format!("Could not fetch the manifest: {e}"))?
        }
        other => return Err(format!("unknown manifest storage {other:?}")),
    };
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
    let bundle_files = if bundle.is_file() {
        tokio::task::spawn_blocking(move || -> Result<usize, String> {
            let file = std::fs::File::open(&bundle).map_err(|e| format!("bundle: {e}"))?;
            let mut archive = tar::Archive::new(file);
            let mut count = 0;
            // `unpack_in` refuses absolute paths and `..`, so an entry can
            // never land outside `dest`.
            for entry in archive.entries().map_err(|e| format!("bundle: {e}"))? {
                let mut entry = entry.map_err(|e| format!("bundle: {e}"))?;
                if entry.unpack_in(&dest).map_err(|e| format!("bundle: {e}"))? {
                    count += 1;
                }
            }
            std::fs::remove_file(&bundle).map_err(|e| format!("bundle: {e}"))?;
            Ok(count)
        })
        .await
        .map_err(|e| format!("bundle task failed: {e}"))??
    } else {
        0
    };

    Ok(RetrieveResult { entries_written, bundle_files, failed })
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

    #[test]
    fn beacon_is_v1_hash_plus_marker() {
        let v1 = "0123456789abcdef0123456789abcdef01234567";
        let b = beacon_bytes(Some(v1), None).unwrap();
        assert_eq!(b.len(), 37);
        assert_eq!(&b[..20], hex::decode(v1).unwrap().as_slice());
        assert_eq!(&b[20..], BEACON_MARKER);
    }

    /// The Phase 1.5 mainnet test (June 2026): this exact 37-byte beacon was
    /// stored with `ant chunk put` and landed at this address. Pins beacon
    /// addressing across ant-core upgrades.
    #[test]
    fn beacon_address_matches_phase_1_5_mainnet_chunk() {
        let beacon = beacon_bytes(Some(&"00".repeat(20)), None).unwrap();
        assert_eq!(
            hex::encode(compute_address(&beacon)),
            "af5065e49b30e288e8e5b191f389f685f499f751e8854590f4c5f9e36fbf7ffc"
        );
    }

    #[test]
    fn beacon_prefers_v1_for_hybrid_and_uses_v2_alone() {
        let v1 = "00".repeat(20);
        let v2 = "11".repeat(32);
        assert_eq!(beacon_bytes(Some(&v1), Some(&v2)).unwrap().len(), 37);
        assert_eq!(beacon_bytes(Some(""), Some(&v2)).unwrap().len(), 49);
        assert!(beacon_bytes(None, None).is_err());
        assert!(beacon_bytes(Some("abcd"), None).is_err());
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

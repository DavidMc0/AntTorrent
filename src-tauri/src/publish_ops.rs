//! AntTorrent's Publish flow: store a completed torrent's content on Autonomi
//! **publicly**, plus the infohash beacon (spec §4.3).
//!
//! AntTorrent only publishes — there is no private upload (owner decision
//! 2026-09-27, spec §3.5). Everything here is `Visibility::Public`.
//!
//! Two payment paths, mirroring `autonomi_ops.rs`:
//! - **External signer** (WalletConnect, production): `prepare_publish`
//!   encrypts, quotes and parks the upload; the frontend pays on-chain; then
//!   `confirm_publish` stores the content and, only once that has succeeded,
//!   the beacon.
//! - **Direct key** (devnet manifest only): `wallet_publish` does all of it
//!   with the wallet attached to the Rust client.
//!
//! Folders: ant-core 0.10 uploads single files only (the spec's
//! `dir_upload_public` is an Autonomi 1.0 API). A folder torrent is packed
//! into a deterministic, uncompressed tar first (owner decision 2026-09-27),
//! so the same folder always yields the same bytes and the same address.

use crate::autonomi_ops::{
    parse_winner_hashes, serialize_merkle_batches, AutonomiState, RawPayment,
    SerializedMerkleBatch,
};
use ant_core::data::{
    compute_address, finalize_batch_payment, Client, ExternalPaymentInfo, PaymentIntent,
    PaymentMode, PreparedChunk, PreparedUpload, UploadEvent, Visibility,
};
use bytes::Bytes;
use evmlib::common::{QuoteHash, TxHash};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::Read;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::{mpsc, RwLock};

/// Fixed marker appended to the infohash to form the beacon (spec §4.3).
const BEACON_MARKER: &[u8] = b"ANTTORRENT_PIN_v1";

/// Peers that must accept the beacon chunk. Mirrors ant-protocol's
/// `CLOSE_GROUP_MAJORITY` (7 / 2 + 1), which ant-core does not re-export.
const BEACON_QUORUM: usize = 4;

/// Pending publishes older than this are garbage-collected (and their tar
/// removed). Matches `autonomi_ops::PENDING_UPLOAD_TTL`.
const PENDING_PUBLISH_TTL: std::time::Duration = std::time::Duration::from_secs(30 * 60);

// ── State ──

pub struct PendingPublish {
    prepared: PreparedUpload,
    /// `None` when the beacon already exists on the network.
    beacon: Option<PreparedChunk>,
    beacon_address: [u8; 32],
    /// The tar built for a folder torrent; deleted when the publish ends.
    temp_tar: Option<PathBuf>,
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
                remove_temp(&p.temp_tar);
            }
            keep
        });
    }
}

// ── Wire types ──

#[derive(Deserialize)]
pub struct PublishRequest {
    pub publish_id: String,
    /// qBittorrent's `content_path`: the file, or the torrent's root folder.
    pub content_path: String,
    /// 40-hex v1 infohash, if the torrent has one.
    pub infohash_v1: Option<String>,
    /// 64-hex v2 infohash, if the torrent has one.
    pub infohash_v2: Option<String>,
}

#[derive(Serialize)]
pub struct PublishQuote {
    pub publish_id: String,
    /// "wave-batch" or "merkle" — how the *content* is paid.
    pub payment_mode: String,
    /// Wave-batch content payments (empty for merkle).
    pub content_payments: Vec<RawPayment>,
    /// Merkle sub-batches, one `payForMerkleTree` each (empty for wave-batch).
    pub merkle_batches: Vec<SerializedMerkleBatch>,
    /// Beacon payments — always wave-batch. Empty if the beacon already
    /// exists. For a wave-batch publish the frontend pays these in the same
    /// `payForQuotes` call as the content, so one approval covers both.
    pub beacon_payments: Vec<RawPayment>,
    /// Sum of all wave-batch amounts (content + beacon), atto. Merkle cost is
    /// settled on-chain and is not included.
    pub wave_total_atto: String,
    /// The public address the content will have — known before paying.
    pub address: String,
    pub beacon_address: String,
    pub total_chunks: usize,
    pub already_stored: usize,
    pub is_folder: bool,
}

#[derive(Serialize)]
pub struct PublishResult {
    pub publish_id: String,
    /// Public DataMap address: anyone can `download_public` from it.
    pub address: String,
    pub beacon_address: String,
    /// False if the beacon already existed (someone published this before).
    pub beacon_stored: bool,
    pub chunks_stored: usize,
    pub total_chunks: usize,
    /// Storage cost actually paid, atto — direct-key path only. On the
    /// external-signer path the frontend knows what it paid.
    pub storage_cost_atto: Option<String>,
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

/// Store a paid beacon on `BEACON_QUORUM` of its quoted peers.
///
/// ant-core's own close-group PUT is `pub(crate)`, so this repeats its
/// essential behaviour with the public `chunk_put_with_proof`: every peer
/// accepts the same proof, and we walk the ordered put-target list until a
/// majority has stored it. Replace with a public ant-core API if one appears.
async fn store_paid_beacon(client: &Client, paid: ant_core::data::PaidChunk) -> Result<(), String> {
    let mut stored = 0usize;
    let mut failures = Vec::new();
    for (peer_id, addrs) in &paid.quoted_peers {
        match client
            .chunk_put_with_proof(paid.content.clone(), paid.proof_bytes.clone(), peer_id, addrs)
            .await
        {
            Ok(_) => {
                stored += 1;
                if stored >= BEACON_QUORUM {
                    return Ok(());
                }
            }
            Err(e) => failures.push(format!("{peer_id}: {e}")),
        }
    }
    Err(format!(
        "beacon stored on {stored} peers, need {BEACON_QUORUM} ({})",
        failures.join("; ")
    ))
}

// ── Deterministic tar ──

/// Pack `root` into an uncompressed tar at `dest`, byte-for-byte
/// deterministic: entries sorted by name at every level, paths prefixed with
/// the folder's own name, mode 0644/0755, mtime 0, uid/gid 0, no user
/// names. The same folder therefore always produces the same tar — and the
/// same Autonomi address — on any machine and any OS.
///
/// Symlinks are refused: following one could publish files from outside the
/// torrent's folder.
pub fn build_deterministic_tar(root: &Path, dest: &Path) -> Result<(), String> {
    let root_name = root
        .file_name()
        .ok_or("content folder has no name")?
        .to_string_lossy()
        .to_string();
    let file = std::fs::File::create(dest).map_err(|e| format!("create {}: {e}", dest.display()))?;
    let mut builder = tar::Builder::new(std::io::BufWriter::new(file));
    append_dir(&mut builder, root, &root_name)?;
    builder
        .into_inner()
        .and_then(|w| w.into_inner().map_err(|e| e.into_error()))
        .and_then(|f| f.sync_all())
        .map_err(|e| format!("finish tar: {e}"))
}

fn header(entry_type: tar::EntryType, mode: u32, size: u64) -> tar::Header {
    let mut h = tar::Header::new_gnu();
    h.set_entry_type(entry_type);
    h.set_mode(mode);
    h.set_size(size);
    h.set_mtime(0);
    h.set_uid(0);
    h.set_gid(0);
    h
}

fn append_dir<W: std::io::Write>(builder: &mut tar::Builder<W>, dir: &Path, name: &str) -> Result<(), String> {
    let mut h = header(tar::EntryType::Directory, 0o755, 0);
    builder
        .append_data(&mut h, format!("{name}/"), std::io::empty())
        .map_err(|e| format!("tar {name}: {e}"))?;

    let mut entries: Vec<_> = std::fs::read_dir(dir)
        .map_err(|e| format!("read {}: {e}", dir.display()))?
        .collect::<Result<_, _>>()
        .map_err(|e| format!("read {}: {e}", dir.display()))?;
    entries.sort_by_key(|e| e.file_name());

    for entry in entries {
        let path = entry.path();
        let child = format!("{name}/{}", entry.file_name().to_string_lossy());
        let meta = std::fs::symlink_metadata(&path).map_err(|e| format!("stat {}: {e}", path.display()))?;
        if meta.file_type().is_symlink() {
            return Err(format!("refusing to publish a symlink: {}", path.display()));
        } else if meta.is_dir() {
            append_dir(builder, &path, &child)?;
        } else if meta.is_file() {
            let file = std::fs::File::open(&path).map_err(|e| format!("open {}: {e}", path.display()))?;
            let mut h = header(tar::EntryType::Regular, 0o644, meta.len());
            // `take` guards against a file growing while it is being packed:
            // the header has already committed to `meta.len()` bytes.
            builder
                .append_data(&mut h, &child, file.take(meta.len()))
                .map_err(|e| format!("tar {child}: {e}"))?;
        }
    }
    Ok(())
}

fn remove_temp(path: &Option<PathBuf>) {
    if let Some(p) = path {
        let _ = std::fs::remove_file(p);
    }
}

/// Resolve what to upload: the file itself, or a fresh tar of the folder.
async fn upload_source(app: &AppHandle, content_path: &str, publish_id: &str) -> Result<(PathBuf, Option<PathBuf>), String> {
    let canonical = tokio::fs::canonicalize(content_path)
        .await
        .map_err(|e| format!("Content not found at {content_path}: {e}"))?;
    let meta = tokio::fs::symlink_metadata(&canonical)
        .await
        .map_err(|e| format!("stat {}: {e}", canonical.display()))?;
    if meta.is_file() {
        return Ok((canonical, None));
    }
    if !meta.is_dir() {
        return Err("Content is neither a file nor a folder".into());
    }

    let dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("No cache directory: {e}"))?
        .join("publish");
    tokio::fs::create_dir_all(&dir)
        .await
        .map_err(|e| format!("create {}: {e}", dir.display()))?;
    // publish_id comes from the frontend: keep only safe characters.
    let safe_id: String = publish_id.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').collect();
    let tar_path = dir.join(format!("{safe_id}.tar"));

    let (src, dest) = (canonical.clone(), tar_path.clone());
    let packed = tokio::task::spawn_blocking(move || build_deterministic_tar(&src, &dest))
        .await
        .map_err(|e| format!("tar task failed: {e}"))?;
    if let Err(e) = packed {
        let _ = std::fs::remove_file(&tar_path);
        return Err(e);
    }
    Ok((tar_path.clone(), Some(tar_path)))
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

fn spawn_progress(app: AppHandle, publish_id: String) -> mpsc::Sender<UploadEvent> {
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
                serde_json::json!({ "publish_id": publish_id, "stage": stage, "done": done, "total": total }),
            );
        }
    });
    tx
}

fn hex_addr(addr: &[u8; 32]) -> String {
    hex::encode(addr)
}

// ── Commands: external signer ──

/// Encrypt, quote and park a publish. Returns everything the frontend needs
/// to pay. Nothing is paid or stored yet.
#[tauri::command]
pub async fn prepare_publish(
    app: AppHandle,
    autonomi: tauri::State<'_, AutonomiState>,
    publish: tauri::State<'_, PublishState>,
    request: PublishRequest,
) -> Result<PublishQuote, String> {
    let beacon = beacon_bytes(request.infohash_v1.as_deref(), request.infohash_v2.as_deref())?;
    let beacon_address = compute_address(&beacon);

    let client_lock = autonomi.client.read().await;
    let client = client_lock.as_ref().ok_or("Not connected to Autonomi yet")?;
    require_write_ready(client).await?;
    publish.gc().await;

    let (source, temp_tar) = upload_source(&app, &request.content_path, &request.publish_id).await?;
    let is_folder = temp_tar.is_some();

    let prepared = async {
        let progress = spawn_progress(app.clone(), request.publish_id.clone());
        let prepared = client
            .file_prepare_upload_with_progress(&source, Visibility::Public, Some(progress))
            .await
            .map_err(|e| format!("Failed to prepare publish: {e}"))?;
        let beacon = client
            .prepare_chunk_payment(Bytes::from(beacon))
            .await
            .map_err(|e| format!("Failed to quote beacon: {e}"))?;
        Ok::<_, String>((prepared, beacon))
    }
    .await;
    let (prepared, beacon) = match prepared {
        Ok(p) => p,
        Err(e) => {
            remove_temp(&temp_tar);
            return Err(e);
        }
    };

    let address = prepared
        .data_map_address
        .ok_or("ant-core returned no public address for a public upload")?;

    let beacon_intent = PaymentIntent::from_prepared_chunks(beacon.as_slice());
    let (payment_mode, content_payments, merkle_batches, content_total) = match &prepared.payment_info {
        ExternalPaymentInfo::WaveBatch { payment_intent, .. } => (
            "wave-batch",
            raw_payments(payment_intent),
            vec![],
            payment_intent.total_amount,
        ),
        ExternalPaymentInfo::Merkle { prepared_batches, .. } => (
            "merkle",
            vec![],
            serialize_merkle_batches(prepared_batches),
            Default::default(),
        ),
    };

    let quote = PublishQuote {
        publish_id: request.publish_id.clone(),
        payment_mode: payment_mode.into(),
        content_payments,
        merkle_batches,
        beacon_payments: raw_payments(&beacon_intent),
        wave_total_atto: (content_total + beacon_intent.total_amount).to_string(),
        address: hex_addr(&address),
        beacon_address: hex_addr(&beacon_address),
        total_chunks: prepared.total_chunks,
        already_stored: prepared.already_stored_addresses.len(),
        is_folder,
    };

    publish.pending.write().await.insert(
        request.publish_id,
        PendingPublish {
            prepared,
            beacon,
            beacon_address,
            temp_tar,
            created_at: std::time::Instant::now(),
        },
    );
    Ok(quote)
}

/// Store a paid publish: content first, then — only if that succeeded — the
/// beacon. A beacon claims "this torrent is on Autonomi", so it must never
/// exist for content that did not finish storing.
///
/// `tx_hashes` covers every wave-batch quote paid (content and/or beacon);
/// `winner_pool_hashes` has one entry per merkle batch, in order.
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
    let PendingPublish { prepared, beacon, beacon_address, temp_tar, .. } = pending;

    let result = async {
        let client_lock = autonomi.client.read().await;
        let client = client_lock.as_ref().ok_or("Not connected to Autonomi")?;

        let tx_map = parse_tx_hashes(&tx_hashes)?;
        let progress = spawn_progress(app.clone(), publish_id.clone());
        let uploaded = match &prepared.payment_info {
            ExternalPaymentInfo::WaveBatch { .. } => client
                .finalize_upload_with_progress(prepared, &tx_map, Some(progress))
                .await,
            ExternalPaymentInfo::Merkle { .. } => {
                let winners = parse_winner_hashes(&winner_pool_hashes)?;
                client
                    .finalize_upload_merkle_multi_with_progress(prepared, winners, Some(progress))
                    .await
            }
        }
        // PartialUpload is an error here, never a success: some chunks were
        // paid for but are not retrievable. The beacon is not written.
        .map_err(|e| format!("Publishing did not complete — your payment may have been taken. {e}"))?;

        let address = uploaded
            .data_map_address
            .ok_or("Upload finished without a public address")?;

        let beacon_stored = match beacon {
            None => false,
            Some(prepared_beacon) => {
                let mut paid = finalize_batch_payment(vec![prepared_beacon], &tx_map)
                    .map_err(|e| format!("Content published, but the beacon payment was not found: {e}"))?;
                let paid = paid.pop().ok_or("Content published, but the beacon was not paid")?;
                store_paid_beacon(client, paid)
                    .await
                    .map_err(|e| format!("Content published, but storing the beacon failed: {e}"))?;
                true
            }
        };

        Ok::<_, String>(PublishResult {
            publish_id: publish_id.clone(),
            address: hex_addr(&address),
            beacon_address: hex_addr(&beacon_address),
            beacon_stored,
            chunks_stored: uploaded.chunks_stored,
            total_chunks: uploaded.total_chunks,
            storage_cost_atto: None,
        })
    }
    .await;

    remove_temp(&temp_tar);
    result
}

/// Abandon a prepared publish (the user cancelled, or payment failed before
/// anything was paid). Frees the parked upload and deletes any tar.
#[tauri::command]
pub async fn cancel_publish(publish: tauri::State<'_, PublishState>, publish_id: String) -> Result<(), String> {
    if let Some(p) = publish.pending.write().await.remove(&publish_id) {
        remove_temp(&p.temp_tar);
    }
    Ok(())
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

// ── Command: direct key (devnet) ──

/// One-shot publish with the wallet attached to the Rust client (devnet
/// manifest mode only — never WalletConnect). Same ordering guarantee as
/// `confirm_publish`: the beacon is written only after the content.
#[tauri::command]
pub async fn wallet_publish(
    app: AppHandle,
    autonomi: tauri::State<'_, AutonomiState>,
    request: PublishRequest,
) -> Result<PublishResult, String> {
    let beacon = beacon_bytes(request.infohash_v1.as_deref(), request.infohash_v2.as_deref())?;
    let beacon_address = compute_address(&beacon);

    let client_lock = autonomi.client.read().await;
    let client = client_lock.as_ref().ok_or("Not connected to Autonomi yet")?;
    if client.wallet().is_none() {
        return Err("wallet_publish needs a direct-key (devnet) wallet attached".into());
    }
    require_write_ready(client).await?;

    let (source, temp_tar) = upload_source(&app, &request.content_path, &request.publish_id).await?;
    let result = async {
        let progress = spawn_progress(app.clone(), request.publish_id.clone());
        let uploaded = client
            .file_upload_public_with_progress(&source, PaymentMode::Auto, Some(progress))
            .await
            .map_err(|e| format!("Publishing did not complete: {e}"))?;
        let address = uploaded
            .data_map_address
            .ok_or("Upload finished without a public address")?;
        // chunk_put checks for an existing chunk before paying.
        let beacon_stored = client
            .chunk_put(Bytes::from(beacon))
            .await
            .map(|_| true)
            .map_err(|e| format!("Content published, but storing the beacon failed: {e}"))?;
        Ok::<_, String>(PublishResult {
            publish_id: request.publish_id.clone(),
            address: hex_addr(&address),
            beacon_address: hex_addr(&beacon_address),
            beacon_stored,
            chunks_stored: uploaded.chunks_stored,
            total_chunks: uploaded.total_chunks,
            storage_cost_atto: Some(uploaded.storage_cost_atto),
        })
    }
    .await;
    remove_temp(&temp_tar);
    result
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
    fn tar_is_deterministic_and_ordered() {
        let base = std::env::temp_dir().join(format!("anttorrent-tar-test-{}", std::process::id()));
        let root = base.join("My Torrent");
        std::fs::create_dir_all(root.join("sub")).unwrap();
        std::fs::write(root.join("b.txt"), b"bee").unwrap();
        std::fs::write(root.join("a.txt"), b"ay").unwrap();
        std::fs::write(root.join("sub").join("c.bin"), [0u8; 700]).unwrap();

        let t1 = base.join("one.tar");
        let t2 = base.join("two.tar");
        build_deterministic_tar(&root, &t1).unwrap();
        // Touch a file's mtime: the tar must not change.
        std::fs::write(root.join("a.txt"), b"ay").unwrap();
        build_deterministic_tar(&root, &t2).unwrap();
        let (one, two) = (std::fs::read(&t1).unwrap(), std::fs::read(&t2).unwrap());
        assert_eq!(one, two);

        let mut archive = tar::Archive::new(one.as_slice());
        let names: Vec<String> = archive
            .entries()
            .unwrap()
            .map(|e| e.unwrap().path().unwrap().to_string_lossy().replace('\\', "/"))
            .collect();
        assert_eq!(names, ["My Torrent/", "My Torrent/a.txt", "My Torrent/b.txt", "My Torrent/sub/", "My Torrent/sub/c.bin"]);
        std::fs::remove_dir_all(&base).unwrap();
    }
}

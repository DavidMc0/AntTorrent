//! How a torrent is laid out as a publish — the pure half of the hybrid
//! manifest format (spec §4.1, owner decision 2026-11-01). No I/O beyond
//! reading the files that go into the small-file bundle, and no network, so
//! everything here is unit-tested.
//!
//! - **Paths.** Entry paths come from the torrent's own file list (what
//!   qBittorrent reports as each file's `name`), passed through the
//!   `anttorrent-paths-v1` sanitiser so they always satisfy ADR-0006's
//!   portable path rules. A retriever re-applies the same function to the same
//!   file list, so no rename table is ever stored. The sanitiser, the fold
//!   used for collisions and every constant below decide published addresses:
//!   **changing any of them is a new version**, never a fix.
//! - **Split.** Files of at least `SPLIT_THRESHOLD` are published on their
//!   own; everything smaller goes into one deterministic tar, the bundle.
//! - **Payment mode.** The cheaper of wave-batch and Merkle within a memory
//!   budget sized from the machine's available memory — see
//!   `choose_payment_mode` and `wave_budget_chunks`. The mode changes only
//!   what a publish costs, never what is stored or where.
//!
//! Deliberately not delegated to ant-core's `portable_component` / `fold`:
//! those can change upstream, and ours must not move under published content.
//! ant-core's `validate_path` and `check_collisions` are used as a hard check
//! on the output instead (`plan_layout` fails rather than emit a manifest
//! ant-core would reject).

use ant_core::data::client::merkle::merkle_billable_leaves;
use ant_core::data::manifest::path::{check_collisions, validate_path};
use ant_core::data::{compute_address, PaymentMode, DEFAULT_MERKLE_THRESHOLD};
use std::collections::{HashMap, HashSet};
use std::io::Read;
use std::path::{Path, PathBuf};
use unicode_normalization::UnicodeNormalization;

use crate::torrent_metadata::{METADATA_DIR, METADATA_PATH};

/// Version tag of the path sanitiser below. Recorded in docs, not in the
/// manifest; bump it (and say so in spec §4.1) if the rules ever change.
/// v1 also reserves the bundle's `.anttorrent` directory, which holds the
/// torrent's metadata (added 2026-12-12, spec §6.0 R1, before anything was
/// published on mainnet, so still v1).
pub const PATHS_VERSION: &str = "anttorrent-paths-v1";

/// Files at least this large are published individually; smaller ones go
/// into the bundle. Changes the addresses of new publishes — spec §4.1.
pub const SPLIT_THRESHOLD: u64 = 128 * 1024 * 1024;

/// Reserved entry path of the small-file bundle.
pub const BUNDLE_ENTRY: &str = ".anttorrent-bundle.tar";

/// Share of the machine's available memory a publish may hold as wave-batch
/// chunks. ant-core's wave-batch path keeps every chunk in memory from
/// prepare until it is stored — which includes the time the dialog waits for
/// the wallet — while Merkle spills to disk. Owner decision 2026-11-01:
/// 25%, between the two bounds below; adjust if it causes trouble.
pub const WAVE_BUDGET_PERCENT: u64 = 25;
/// Floor: a publish may always hold this many wave-batch chunks (256 MiB).
pub const WAVE_BUDGET_MIN_CHUNKS: usize = 64;
/// Ceiling (2 GiB). Above it Merkle batches are nearly full, so wave-batch
/// saves little and needs more wallet confirmations.
pub const WAVE_BUDGET_MAX_CHUNKS: usize = 512;
/// Memory one resident chunk takes, for the budget (`MAX_CHUNK_SIZE`).
const RESIDENT_CHUNK_BYTES: u64 = 4 * 1024 * 1024;

/// Merkle is accepted when it bills at most this much more than wave-batch.
/// Within the band it is preferred: one transaction and no resident chunks.
pub const MERKLE_TOLERANCE_PERCENT: u64 = 10;

/// self_encryption's maximum chunk size (`self_encryption::MAX_CHUNK_SIZE`,
/// not re-exported). Only used to *estimate* chunk counts for the mode choice.
const SE_MAX_CHUNK_SIZE: u64 = 4_190_208;

const MAX_COMPONENT_BYTES: usize = 255;
const MAX_PATH_BYTES: usize = 1024;
const FORBIDDEN: &[char] = &['<', '>', ':', '"', '|', '?', '*', '\\'];
const RESERVED: &[&str] = &[
    "CON", "PRN", "AUX", "NUL", "CONIN$", "CONOUT$", "COM1", "COM2", "COM3", "COM4", "COM5",
    "COM6", "COM7", "COM8", "COM9", "COM\u{b9}", "COM\u{b2}", "COM\u{b3}", "LPT1", "LPT2", "LPT3",
    "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9", "LPT\u{b9}", "LPT\u{b2}", "LPT\u{b3}",
];
/// Longest extension kept intact when a name is shortened or suffixed.
const MAX_KEPT_EXTENSION_BYTES: usize = 16;
/// Directory that holds files whose whole path would exceed `MAX_PATH_BYTES`.
const LONG_PATH_DIR: &str = "_long-paths";

/// One file as qBittorrent reports it (`/api/v2/torrents/files`).
#[derive(Debug, Clone, serde::Deserialize)]
pub struct TorrentFile {
    pub index: u32,
    /// Path relative to the save path, `/`-separated, as in the torrent.
    pub name: String,
    pub size: u64,
}

/// Where one torrent file goes in the publish.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PlannedFile {
    pub index: u32,
    /// The torrent's own path for the file (qBittorrent's `name`).
    pub torrent_path: String,
    /// Its sanitised path inside the manifest (and inside the bundle).
    pub entry_path: String,
    pub size: u64,
}

impl PlannedFile {
    pub fn standalone(&self) -> bool {
        self.size >= SPLIT_THRESHOLD
    }
}

#[derive(Debug, Clone)]
pub struct Layout {
    /// Manifest `name`: the torrent's (sanitised) name for a multi-file
    /// torrent, none for a single file.
    pub name: Option<String>,
    /// In torrent index order.
    pub files: Vec<PlannedFile>,
}

// ── Sanitiser (anttorrent-paths-v1) ──

/// The key names are compared under: NFC, uppercase then lowercase, NFC.
/// Mirrors ADR-0006's comparison, which merges at least what NTFS and APFS do.
fn fold(s: &str) -> String {
    s.nfc().collect::<String>().to_uppercase().to_lowercase().nfc().collect()
}

fn is_reserved(component: &str) -> bool {
    let stem = component.split('.').next().unwrap_or(component).trim_end_matches(' ');
    RESERVED.iter().any(|r| stem.eq_ignore_ascii_case(r))
}

fn hash_tag(input: &str, hex_len: usize) -> String {
    hex::encode(compute_address(input.as_bytes()))[..hex_len].to_string()
}

/// Split `name` into (stem, extension-with-dot) when the extension is short
/// and the stem non-empty; otherwise the whole name is the stem.
fn split_extension(name: &str) -> (&str, &str) {
    match name.rfind('.') {
        Some(dot) if dot > 0 && name.len() - dot <= MAX_KEPT_EXTENSION_BYTES => (&name[..dot], &name[dot..]),
        _ => (name, ""),
    }
}

/// Cut `s` to at most `max` bytes on a char boundary.
fn truncate_bytes(s: &str, max: usize) -> &str {
    if s.len() <= max {
        return s;
    }
    let mut end = max;
    while !s.is_char_boundary(end) {
        end -= 1;
    }
    &s[..end]
}

/// `stem + tag + ext`, shortening the stem so the result fits one component.
fn with_tag(name: &str, tag: &str) -> String {
    let (stem, ext) = split_extension(name);
    let budget = MAX_COMPONENT_BYTES - tag.len() - ext.len();
    let stem = truncate_bytes(stem, budget).trim_end_matches([' ', '.']);
    let stem = if stem.is_empty() { "_" } else { stem };
    format!("{stem}{tag}{ext}")
}

/// Reduce one path component of the torrent to a portable one.
pub fn sanitise_component(raw: &str) -> String {
    let replaced: String = raw
        .chars()
        .map(|c| if c < ' ' || c == '\u{7f}' || FORBIDDEN.contains(&c) { '_' } else { c })
        .collect();
    let trimmed = replaced.trim_end_matches([' ', '.']);
    // Also covers "", "." and "..".
    let mut out = if trimmed.is_empty() { "_".to_string() } else { trimmed.to_string() };
    if is_reserved(&out) {
        out.insert(0, '_');
    }
    if out.len() > MAX_COMPONENT_BYTES {
        out = with_tag(&out, &format!("~{}", hash_tag(raw, 8)));
    }
    out
}

fn join(parent: &str, child: &str) -> String {
    if parent.is_empty() {
        child.to_string()
    } else {
        format!("{parent}/{child}")
    }
}

/// Claim `parent/base`, or `parent/base~2`, `~3`, … — the first whose folded
/// form nobody (file or directory) has claimed yet.
fn claim(taken: &mut HashSet<String>, parent: &str, base: &str) -> String {
    let mut candidate = base.to_string();
    let mut n = 2u32;
    loop {
        if taken.insert(fold(&join(parent, &candidate))) {
            return candidate;
        }
        candidate = with_tag(base, &format!("~{n}"));
        n += 1;
    }
}

/// The torrent's root folder, if every path sits under one whose name is the
/// torrent's (or, for a single file published into a subfolder, the
/// torrent's name without its extension). Stripping it makes qBittorrent's
/// "Original", "Create subfolder" and "Don't create subfolder" layouts give
/// the same entry paths.
fn common_root<'a>(torrent_name: &str, paths: &[Vec<&'a str>]) -> Option<&'a str> {
    let first = *paths.first()?.first()?;
    if !paths.iter().all(|p| p.len() >= 2 && p[0] == first) {
        return None;
    }
    let (stem, _) = split_extension(torrent_name);
    (first == torrent_name || first == stem).then_some(first)
}

/// Lay a torrent out as a publish. Deterministic in its inputs: the same
/// file list and torrent name always give the same entry paths.
pub fn plan_layout(torrent_name: &str, files: &[TorrentFile]) -> Result<Layout, String> {
    if files.is_empty() {
        return Err("The torrent has no files".into());
    }
    let mut files: Vec<&TorrentFile> = files.iter().collect();
    files.sort_by_key(|f| f.index);
    if files.windows(2).any(|w| w[0].index == w[1].index) {
        return Err("The torrent's file list repeats an index".into());
    }

    let split: Vec<Vec<&str>> = files.iter().map(|f| f.name.split('/').collect()).collect();
    let root = common_root(torrent_name, &split);
    let skip = usize::from(root.is_some());

    // The bundle entry and the bundle's own `.anttorrent` directory are
    // reserved; a torrent file with either name gets `~2`.
    let mut taken: HashSet<String> = HashSet::from([fold(BUNDLE_ENTRY), fold(METADATA_DIR)]);
    // (assigned parent, raw component) → assigned directory name, so every
    // file in one torrent directory lands in the same entry directory.
    let mut dirs: HashMap<(String, String), String> = HashMap::new();
    let mut planned = Vec::with_capacity(files.len());

    for (file, components) in files.iter().zip(&split) {
        let components = &components[skip..];
        let (leaf, parents) = components.split_last().ok_or("A torrent file has an empty path")?;

        let mut parent = String::new();
        for raw in parents {
            let key = (parent.clone(), (*raw).to_string());
            let assigned = match dirs.get(&key) {
                Some(a) => a.clone(),
                None => {
                    let a = claim(&mut taken, &parent, &sanitise_component(raw));
                    dirs.insert(key, a.clone());
                    a
                }
            };
            parent = join(&parent, &assigned);
        }

        let mut entry_path = join(&parent, &claim(&mut taken, &parent, &sanitise_component(leaf)));
        if entry_path.len() > MAX_PATH_BYTES {
            // Too deep to keep its directories: park it under one flat folder,
            // named by a hash of the torrent path, keeping the extension.
            let key = (String::new(), "\0long-paths".to_string());
            let dir = match dirs.get(&key) {
                Some(d) => d.clone(),
                None => {
                    let d = claim(&mut taken, "", LONG_PATH_DIR);
                    dirs.insert(key, d.clone());
                    d
                }
            };
            let leaf_name = sanitise_component(leaf);
            let (_, ext) = split_extension(&leaf_name);
            let base = format!("{}{ext}", hash_tag(&file.name, 16));
            entry_path = join(&dir, &claim(&mut taken, &dir, &base));
        }

        planned.push(PlannedFile {
            index: file.index,
            torrent_path: file.name.clone(),
            entry_path,
            size: file.size,
        });
    }

    let name = (planned.len() > 1)
        .then(|| sanitise_component(torrent_name))
        .filter(|n| !n.is_empty());

    // Hard check against ant-core's own rules: a manifest it would reject
    // must never reach the network.
    for f in &planned {
        validate_path(&f.entry_path).map_err(|e| format!("bug: path {:?} not portable: {e}", f.entry_path))?;
    }
    let mut names: Vec<&str> = planned.iter().filter(|f| f.standalone()).map(|f| f.entry_path.as_str()).collect();
    names.push(BUNDLE_ENTRY);
    check_collisions(names).map_err(|e| format!("bug: entry paths collide: {e}"))?;
    let mut small: Vec<&str> = planned.iter().map(|f| f.entry_path.as_str()).collect();
    small.push(METADATA_PATH);
    check_collisions(small).map_err(|e| format!("bug: bundle paths collide: {e}"))?;

    Ok(Layout { name, files: planned })
}

// ── Chunk estimate and payment mode ──

/// Chunks a public upload of `size` bytes stores: self_encryption's data
/// chunks (at least 3), the public DataMap chunk, and 3 wrapper chunks once
/// the DataMap is shrunk (more than 3 data chunks). Matches the devnet
/// measurements of 2026-09-27: 100 KiB → 4, 20 MiB → 10, 300 MiB → 80.
pub fn estimated_chunks(size: u64) -> usize {
    let data = if size < 3 * SE_MAX_CHUNK_SIZE { 3 } else { size.div_ceil(SE_MAX_CHUNK_SIZE) };
    let data = usize::try_from(data).unwrap_or(usize::MAX);
    data.saturating_add(1).saturating_add(if data > 3 { 3 } else { 0 })
}

/// How many wave-batch chunks one publish may hold, given the machine's
/// available memory in bytes: `WAVE_BUDGET_PERCENT` of it, clamped.
pub fn wave_budget_chunks(available_bytes: u64) -> usize {
    // Multiply before dividing (in u128, so it cannot overflow) or the
    // rounding loses a chunk.
    let chunks = u128::from(available_bytes) * u128::from(WAVE_BUDGET_PERCENT) / 100 / u128::from(RESIDENT_CHUNK_BYTES);
    usize::try_from(chunks)
        .unwrap_or(usize::MAX)
        .clamp(WAVE_BUDGET_MIN_CHUNKS, WAVE_BUDGET_MAX_CHUNKS)
}

/// The machine's available memory, in bytes, right now.
pub fn available_memory() -> u64 {
    let mut system = sysinfo::System::new();
    system.refresh_memory();
    system.available_memory()
}

/// The payment mode for an upload of about `chunks` chunks, given how many
/// wave-batch chunks the publish may still hold (`budget_left`). Returns the
/// mode and how much of the budget it uses.
///
/// A Merkle leaf and a wave-batch chunk are priced alike (devnet: 0.0118 vs
/// 0.0119 test ANT), but Merkle bills each batch rounded up to a power of
/// two (`merkle_billable_leaves`) — 80 chunks pay for 128. So, memory first,
/// cost second:
/// - if the upload does not fit the budget: Merkle, forced even below
///   ant-core's threshold, because wave-batch would hold it all in memory;
/// - below the threshold: `Auto`, which pays wave-batch;
/// - otherwise wave-batch when Merkle would bill more than
///   `MERKLE_TOLERANCE_PERCENT` extra, else `Auto` (Merkle).
///
/// ant-core still drops Merkle to wave-batch on a network with fewer than 16
/// peers — the one way past the budget, and only on tiny devnets.
pub fn choose_payment_mode(chunks: usize, budget_left: usize) -> (PaymentMode, usize) {
    if chunks > budget_left {
        return (PaymentMode::Merkle, 0);
    }
    if chunks < DEFAULT_MERKLE_THRESHOLD {
        return (PaymentMode::Auto, chunks);
    }
    let leaves = merkle_billable_leaves(chunks as u64);
    if leaves * 100 > chunks as u64 * (100 + MERKLE_TOLERANCE_PERCENT) {
        (PaymentMode::Single, chunks)
    } else {
        (PaymentMode::Auto, 0)
    }
}

// ── The bundle ──

fn bundle_header(size: u64) -> tar::Header {
    let mut h = tar::Header::new_gnu();
    h.set_entry_type(tar::EntryType::Regular);
    h.set_mode(0o644);
    h.set_size(size);
    h.set_mtime(0);
    h.set_uid(0);
    h.set_gid(0);
    h
}

/// Pack the small files into an uncompressed tar at `dest`, byte-for-byte
/// deterministic: entries sorted by entry path, regular files only (no
/// directory entries — extractors create them), mode 0644, mtime 0, uid/gid
/// 0. `sources` pairs each planned file with where it is on disk; the caller
/// has already checked each is a regular file of the expected size.
/// `generated` adds files held in memory, by bundle path (the torrent's
/// metadata, spec §6.0 R1); `plan_layout` keeps their paths free.
pub fn build_bundle(sources: &[(&PlannedFile, PathBuf)], generated: &[(&str, &[u8])], dest: &Path) -> Result<(), String> {
    enum Source<'a> {
        Disk(&'a PlannedFile, &'a Path),
        Memory(&'a [u8]),
    }
    let mut sorted: Vec<(&str, Source)> = sources
        .iter()
        .map(|(f, disk)| (f.entry_path.as_str(), Source::Disk(f, disk.as_path())))
        .chain(generated.iter().map(|(path, bytes)| (*path, Source::Memory(bytes))))
        .collect();
    sorted.sort_by(|a, b| a.0.cmp(b.0));

    let file = std::fs::File::create(dest).map_err(|e| format!("create {}: {e}", dest.display()))?;
    let mut builder = tar::Builder::new(std::io::BufWriter::new(file));
    for (path, source) in sorted {
        let appended = match source {
            Source::Disk(planned, disk) => {
                let f = std::fs::File::open(disk).map_err(|e| format!("open {}: {e}", disk.display()))?;
                // `take` guards against a file growing while it is packed: the
                // header has already committed to `size` bytes.
                builder.append_data(&mut bundle_header(planned.size), path, f.take(planned.size))
            }
            Source::Memory(bytes) => builder.append_data(&mut bundle_header(bytes.len() as u64), path, bytes),
        };
        appended.map_err(|e| format!("tar {path}: {e}"))?;
    }
    builder
        .into_inner()
        .and_then(|w| w.into_inner().map_err(|e| e.into_error()))
        .and_then(|f| f.sync_all())
        .map_err(|e| format!("finish bundle: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tf(index: u32, name: &str, size: u64) -> TorrentFile {
        TorrentFile { index, name: name.into(), size }
    }

    fn paths(layout: &Layout) -> Vec<&str> {
        layout.files.iter().map(|f| f.entry_path.as_str()).collect()
    }

    #[test]
    fn component_rules() {
        assert_eq!(sanitise_component("ok name.mkv"), "ok name.mkv");
        assert_eq!(sanitise_component("a:b?c*.txt"), "a_b_c_.txt");
        assert_eq!(sanitise_component("trailing. . "), "trailing");
        assert_eq!(sanitise_component(".."), "_");
        assert_eq!(sanitise_component(""), "_");
        assert_eq!(sanitise_component("CON.txt"), "_CON.txt");
        assert_eq!(sanitise_component("con .log"), "_con .log");
        assert_eq!(sanitise_component("COM\u{b9}"), "_COM\u{b9}");
        assert_eq!(sanitise_component("tab\there"), "tab_here");
        assert_eq!(sanitise_component("back\\slash"), "back_slash");
        // Leading dots are legal and kept.
        assert_eq!(sanitise_component(".hidden"), ".hidden");
    }

    #[test]
    fn long_component_keeps_extension_and_is_deterministic() {
        let raw = format!("{}.flac", "é".repeat(200)); // 400 bytes of stem
        let a = sanitise_component(&raw);
        assert!(a.len() <= 255, "{}", a.len());
        assert!(a.ends_with(".flac"));
        assert!(a.contains('~'));
        assert_eq!(a, sanitise_component(&raw));
        validate_path(&a).unwrap();
    }

    #[test]
    fn layouts_converge_on_the_same_entry_paths() {
        // qBittorrent "Original" layout: files under the torrent's root.
        let original = plan_layout("Album", &[tf(0, "Album/01.flac", 10), tf(1, "Album/cover.jpg", 5)]).unwrap();
        // "Don't create subfolder": no root.
        let flat = plan_layout("Album", &[tf(0, "01.flac", 10), tf(1, "cover.jpg", 5)]).unwrap();
        assert_eq!(paths(&original), ["01.flac", "cover.jpg"]);
        assert_eq!(paths(&original), paths(&flat));
        assert_eq!(original.name.as_deref(), Some("Album"));

        // Single file, "Original" vs "Create subfolder" (named without the extension).
        let single = plan_layout("movie.mkv", &[tf(0, "movie.mkv", 1)]).unwrap();
        let sub = plan_layout("movie.mkv", &[tf(0, "movie/movie.mkv", 1)]).unwrap();
        assert_eq!(paths(&single), ["movie.mkv"]);
        assert_eq!(paths(&single), paths(&sub));
        assert_eq!(single.name, None);
    }

    #[test]
    fn a_real_subfolder_is_not_mistaken_for_the_root() {
        let l = plan_layout("Pack", &[tf(0, "sub/a.txt", 1), tf(1, "sub/b.txt", 1)]).unwrap();
        assert_eq!(paths(&l), ["sub/a.txt", "sub/b.txt"]);
    }

    #[test]
    fn collisions_get_numbered_in_torrent_order() {
        let l = plan_layout(
            "T",
            &[
                tf(2, "T/Readme.TXT", 1),
                tf(0, "T/readme.txt", 1),
                tf(1, "T/read:me.txt", 1),
                tf(3, "T/read?me.txt", 1),
            ],
        )
        .unwrap();
        // Sorted by index: 0 readme.txt, 1 read_me.txt, 2 Readme.TXT (folds
        // onto 0), 3 read_me.txt (collides with 1 after sanitising).
        assert_eq!(paths(&l), ["readme.txt", "read_me.txt", "Readme~2.TXT", "read_me~2.txt"]);
    }

    #[test]
    fn file_and_directory_never_share_a_name() {
        let l = plan_layout("T", &[tf(0, "T/data", 1), tf(1, "T/DATA/inner.bin", 1)]).unwrap();
        assert_eq!(paths(&l), ["data", "DATA~2/inner.bin"]);
        let l = plan_layout("T", &[tf(0, "T/x/a", 1), tf(1, "T/X/b", 1), tf(2, "T/x/c", 1)]).unwrap();
        // Two different torrent directories that fold together stay apart,
        // and later files rejoin the directory they belong to.
        assert_eq!(paths(&l), ["x/a", "X~2/b", "x/c"]);
    }

    #[test]
    fn the_bundle_name_is_reserved() {
        let l = plan_layout("T", &[tf(0, "T/.anttorrent-bundle.tar", 1), tf(1, "T/b", 1)]).unwrap();
        assert_eq!(paths(&l)[0], ".anttorrent-bundle~2.tar");
        // The metadata directory is reserved too, whatever its case.
        let l = plan_layout("T", &[tf(0, "T/.AntTorrent/metadata.torrent", 1), tf(1, "T/b", 1)]).unwrap();
        assert_eq!(paths(&l)[0], ".AntTorrent~2/metadata.torrent");
    }

    #[test]
    fn over_long_paths_are_parked_flat() {
        let deep = (0..20).map(|i| format!("{}{i}", "d".repeat(60))).collect::<Vec<_>>().join("/");
        let name = format!("T/{deep}/file.bin");
        let l = plan_layout("T", &[tf(0, &name, 1), tf(1, "T/other", 1)]).unwrap();
        let p = &l.files[0].entry_path;
        assert!(p.starts_with("_long-paths/") && p.ends_with(".bin"), "{p}");
        assert!(p.len() <= MAX_PATH_BYTES);
    }

    #[test]
    fn same_input_same_output_regardless_of_order() {
        let a = plan_layout("T", &[tf(0, "T/a", 1), tf(1, "T/A", 1)]).unwrap();
        let b = plan_layout("T", &[tf(1, "T/A", 1), tf(0, "T/a", 1)]).unwrap();
        assert_eq!(a.files, b.files);
        assert!(plan_layout("T", &[tf(0, "a", 1), tf(0, "b", 1)]).is_err());
        assert!(plan_layout("T", &[]).is_err());
    }

    #[test]
    fn chunk_estimate_matches_devnet_measurements() {
        assert_eq!(estimated_chunks(100 * 1024), 4);
        assert_eq!(estimated_chunks(20 * 1024 * 1024), 10);
        assert_eq!(estimated_chunks(300 * 1024 * 1024), 80);
    }

    #[test]
    fn payment_mode_rule() {
        let big = WAVE_BUDGET_MAX_CHUNKS;
        // Below the Merkle threshold: Auto (wave-batch), using the budget.
        assert_eq!(choose_payment_mode(63, big), (PaymentMode::Auto, 63));
        // 80 chunks: Merkle bills 128 (+60%) → wave-batch.
        assert_eq!(choose_payment_mode(80, big), (PaymentMode::Single, 80));
        // 121 chunks: Merkle bills 128 (+5.8%) → within tolerance, Merkle.
        assert_eq!(choose_payment_mode(121, big), (PaymentMode::Auto, 0));
        // 256 chunks: exact power of two → Merkle.
        assert_eq!(choose_payment_mode(256, big), (PaymentMode::Auto, 0));
        // 129 chunks: Merkle bills 256 (+98%) and fits → wave-batch.
        assert_eq!(choose_payment_mode(129, big), (PaymentMode::Single, 129));
        // 385 chunks: Merkle bills 512 (+33%), fits a 512 budget → wave-batch.
        assert_eq!(choose_payment_mode(385, big), (PaymentMode::Single, 385));
        // ...but not a 300-chunk one → Merkle.
        assert_eq!(choose_payment_mode(385, 300), (PaymentMode::Merkle, 0));
        // Out of budget, even a small upload is forced to Merkle.
        assert_eq!(choose_payment_mode(40, 10), (PaymentMode::Merkle, 0));
    }

    #[test]
    fn wave_budget_scales_with_memory_within_bounds() {
        let gib = 1024 * 1024 * 1024u64;
        // 25% of 4 GiB = 1 GiB = 256 chunks.
        assert_eq!(wave_budget_chunks(4 * gib), 256);
        // Low memory: never below the floor.
        assert_eq!(wave_budget_chunks(gib / 2), WAVE_BUDGET_MIN_CHUNKS);
        assert_eq!(wave_budget_chunks(0), WAVE_BUDGET_MIN_CHUNKS);
        // Plenty: never above the ceiling.
        assert_eq!(wave_budget_chunks(64 * gib), WAVE_BUDGET_MAX_CHUNKS);
        assert!(available_memory() > 0);
    }

    #[test]
    fn bundle_is_deterministic_and_sorted() {
        let base = std::env::temp_dir().join(format!("anttorrent-bundle-test-{}", std::process::id()));
        std::fs::create_dir_all(&base).unwrap();
        std::fs::write(base.join("one"), b"bee").unwrap();
        std::fs::write(base.join("two"), b"ay").unwrap();
        let b = PlannedFile { index: 0, torrent_path: "T/b.txt".into(), entry_path: "b.txt".into(), size: 3 };
        let a = PlannedFile { index: 1, torrent_path: "T/sub/a.txt".into(), entry_path: "sub/a.txt".into(), size: 2 };
        let sources = [(&b, base.join("one")), (&a, base.join("two"))];

        let generated: [(&str, &[u8]); 1] = [(METADATA_PATH, b"d4:infod1:ai1eee")];
        build_bundle(&sources, &generated, &base.join("x.tar")).unwrap();
        std::fs::write(base.join("one"), b"bee").unwrap(); // new mtime
        build_bundle(&sources, &generated, &base.join("y.tar")).unwrap();
        let (x, y) = (std::fs::read(base.join("x.tar")).unwrap(), std::fs::read(base.join("y.tar")).unwrap());
        assert_eq!(x, y);

        let names: Vec<String> = tar::Archive::new(x.as_slice())
            .entries()
            .unwrap()
            .map(|e| e.unwrap().path().unwrap().to_string_lossy().replace('\\', "/"))
            .collect();
        assert_eq!(names, [".anttorrent/metadata.torrent", "b.txt", "sub/a.txt"]);
        std::fs::remove_dir_all(&base).unwrap();
    }
}

//! The tracker-less copy of a torrent's metadata that every publish carries
//! (spec §6.0 R1), stored in the small-file bundle at `METADATA_PATH`.
//!
//! It is the `info` dictionary **byte for byte as hashed**, plus the v2
//! `piece layers` when the torrent has them, and nothing else. Announce URLs,
//! comments and every other top-level key are dropped: tracker URLs can carry
//! private-tracker passkeys. A publish is refused unless the `info`
//! dictionary hashes to the torrent's infohash, so the stored copy always
//! authenticates every piece hash.

use sha1::Sha1;
use sha2::{Digest, Sha256};

/// Where the metadata sits inside the small-file bundle.
pub const METADATA_PATH: &str = ".anttorrent/metadata.torrent";
/// The bundle directory reserved for AntTorrent's own files.
pub const METADATA_DIR: &str = ".anttorrent";

/// Nesting limit while walking bencode, so a hostile file cannot overflow the stack.
const MAX_DEPTH: usize = 64;

/// The end (exclusive) of the bencode value starting at `pos`.
fn skip_value(buf: &[u8], pos: usize, depth: usize) -> Result<usize, String> {
    if depth > MAX_DEPTH {
        return Err("nested too deeply".into());
    }
    match buf.get(pos) {
        Some(b'i') => {
            let end = buf[pos..].iter().position(|&b| b == b'e').ok_or("unterminated integer")?;
            Ok(pos + end + 1)
        }
        Some(b'l') | Some(b'd') => {
            let mut p = pos + 1;
            while buf.get(p) != Some(&b'e') {
                if p >= buf.len() {
                    return Err("unterminated list or dictionary".into());
                }
                p = skip_value(buf, p, depth + 1)?;
            }
            Ok(p + 1)
        }
        Some(b'0'..=b'9') => Ok(string_span(buf, pos)?.1),
        Some(_) => Err(format!("unexpected byte at {pos}")),
        None => Err("truncated".into()),
    }
}

/// The content span of the byte string starting at `pos`: `(start, end)`.
fn string_span(buf: &[u8], pos: usize) -> Result<(usize, usize), String> {
    let colon = buf[pos..].iter().position(|&b| b == b':').ok_or("bad string length")? + pos;
    let len: usize = std::str::from_utf8(&buf[pos..colon])
        .ok()
        .filter(|s| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit()))
        .and_then(|s| s.parse().ok())
        .ok_or("bad string length")?;
    let start = colon + 1;
    let end = start.checked_add(len).filter(|&e| e <= buf.len()).ok_or("string runs past the end")?;
    Ok((start, end))
}

/// One top-level key and the raw bytes of its value.
type Field<'a> = (&'a [u8], &'a [u8]);

/// The raw bytes of each value of the top-level dictionary, by key.
fn top_level(buf: &[u8]) -> Result<Vec<Field<'_>>, String> {
    if buf.first() != Some(&b'd') {
        return Err("not a bencoded dictionary".into());
    }
    let mut out = Vec::new();
    let mut p = 1;
    loop {
        match buf.get(p) {
            Some(b'e') => break,
            Some(b'0'..=b'9') => {}
            _ => return Err("dictionary key is not a string".into()),
        }
        let (ks, ke) = string_span(buf, p)?;
        let value_end = skip_value(buf, ke, 1)?;
        out.push((&buf[ks..ke], &buf[ke..value_end]));
        p = value_end;
    }
    if p + 1 != buf.len() {
        return Err("trailing bytes after the dictionary".into());
    }
    Ok(out)
}

fn byte_string(s: &[u8]) -> Vec<u8> {
    [s.len().to_string().as_bytes(), b":", s].concat()
}

/// Strip an exported `.torrent` down to its tracker-less metadata and check
/// it against the torrent's infohashes. Refuses unless every hash the torrent
/// has matches: v1 is SHA-1 of the `info` dictionary, v2 is SHA-256 of it.
pub fn tracker_less(torrent: &[u8], infohash_v1: Option<&str>, infohash_v2: Option<&str>) -> Result<Vec<u8>, String> {
    let entries = top_level(torrent).map_err(|e| format!("The exported .torrent is not valid: {e}"))?;
    let find = |key: &[u8]| entries.iter().find(|(k, _)| *k == key).map(|(_, v)| *v);
    let info = find(b"info").ok_or("The exported .torrent has no info dictionary")?;
    if info.first() != Some(&b'd') {
        return Err("The exported .torrent's info is not a dictionary".into());
    }

    let mut checked = 0;
    if let Some(v1) = infohash_v1.map(str::trim).filter(|s| !s.is_empty()) {
        if hex::encode(Sha1::digest(info)) != v1.to_ascii_lowercase() {
            return Err("The exported .torrent does not match the torrent's v1 infohash".into());
        }
        checked += 1;
    }
    if let Some(v2) = infohash_v2.map(str::trim).filter(|s| !s.is_empty()) {
        if hex::encode(Sha256::digest(info)) != v2.to_ascii_lowercase() {
            return Err("The exported .torrent does not match the torrent's v2 infohash".into());
        }
        checked += 1;
    }
    if checked == 0 {
        return Err("torrent has no infohash".into());
    }

    // Keys in bencode order: "info" sorts before "piece layers".
    let mut out = b"d".to_vec();
    out.extend(byte_string(b"info"));
    out.extend_from_slice(info);
    if let Some(layers) = find(b"piece layers") {
        out.extend(byte_string(b"piece layers"));
        out.extend_from_slice(layers);
    }
    out.push(b'e');
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    const INFO: &[u8] = b"d6:lengthi3e4:name1:a12:piece lengthi16384e6:pieces20:aaaaaaaaaaaaaaaaaaaae";

    fn torrent(extra_before: &[u8], extra_after: &[u8]) -> Vec<u8> {
        [b"d".as_slice(), extra_before, b"4:info", INFO, extra_after, b"e"].concat()
    }

    fn v1() -> String {
        hex::encode(Sha1::digest(INFO))
    }

    #[test]
    fn drops_trackers_and_keeps_info_byte_for_byte() {
        let t = torrent(b"8:announce30:http://t.example/passkey/1234513:creation datei1e", b"");
        let out = tracker_less(&t, Some(&v1()), None).unwrap();
        assert_eq!(out, [b"d4:info".as_slice(), INFO, b"e"].concat());
        assert!(!out.windows(7).any(|w| w == b"passkey"));
    }

    #[test]
    fn keeps_piece_layers_after_info() {
        let t = torrent(b"", b"12:piece layersd32:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb3:xyze");
        let v2 = hex::encode(Sha256::digest(INFO));
        let out = tracker_less(&t, Some(&v1()), Some(&v2)).unwrap();
        assert_eq!(
            out,
            [b"d4:info".as_slice(), INFO, b"12:piece layersd32:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb3:xyze", b"e"].concat()
        );
    }

    #[test]
    fn refuses_a_mismatched_or_missing_hash() {
        let t = torrent(b"", b"");
        assert!(tracker_less(&t, Some(&"00".repeat(20)), None).unwrap_err().contains("v1"));
        assert!(tracker_less(&t, Some(&v1()), Some(&"00".repeat(32))).unwrap_err().contains("v2"));
        assert!(tracker_less(&t, None, None).is_err());
        assert!(tracker_less(&t, Some(&v1().to_uppercase()), Some("")).is_ok());
    }

    #[test]
    fn refuses_malformed_input() {
        for bad in [&b""[..], b"le", b"d4:infoi1ee", b"d4:info", b"d3:abci1ee", b"d4:infod1:ai1eeexx", b"d99:info"] {
            assert!(tracker_less(bad, Some(&v1()), None).is_err(), "{:?}", String::from_utf8_lossy(bad));
        }
        let deep = [vec![b'l'; 200], vec![b'e'; 200]].concat();
        assert!(top_level(&[b"d4:info".as_slice(), &deep, b"e"].concat()).is_err());
    }
}

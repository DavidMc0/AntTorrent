#!/bin/bash
# Download a prebuilt ant daemon sidecar from downloads.autonomi.com and place
# it where Tauri expects it, so that building from source works without cloning
# ant-client too.
#
# Autonomi's GitHub organisation is suspended, so its release URLs return 404.
# Source and tags are at gitlab.com/autonomi/ant-client; the binaries are only
# on downloads.autonomi.com.
#
# Every archive is checked against a SHA-256 before it is extracted. For the
# pinned version the hashes are in scripts/ant-cli.sha256, in git, so a file
# swapped on the server is refused. An ANT_TAG override is checked against that
# release's own SHA256SUMS.txt, which only proves the download is intact.
#
# The version is PINNED, and must stay in lockstep with the `ant-core` tag in
# src-tauri/Cargo.toml — the daemon binary and the SDK crate are two halves of
# the same Autonomi surface.
#
# IMPORTANT: the two version numbers are NOT the same. Release artifacts (this
# binary) are tagged `ant-cli-vX.Y.Z`; the crate is tagged `ant-core-vX.Y.Z`.
# They are cut from the same commit but numbered independently: the current pair
# is `ant-cli-v0.5.0` and ant-core 0.17.0 (2026-12-04). Never assume the numbers
# match.
#
# Usage:
#   scripts/download-sidecar.sh                  # pinned release
#   ANT_TAG=ant-cli-v0.4.0 scripts/download-sidecar.sh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
GUI_DIR="$(dirname "$SCRIPT_DIR")"

require() {
    command -v "$1" >/dev/null 2>&1 || {
        echo "error: '$1' is required but not installed" >&2
        exit 1
    }
}

require curl
require tar

# Tauri target triple (e.g. x86_64-unknown-linux-gnu)
CROSS_TARGET=$(rustc -vV | awk '/^host:/ {print $2}')
if [ -z "$CROSS_TARGET" ]; then
    echo "error: could not determine host triple from rustc" >&2
    exit 1
fi

# ant-client publishes musl builds for Linux; map gnu -> musl for the asset name.
ANT_TARGET="${CROSS_TARGET/unknown-linux-gnu/unknown-linux-musl}"

# Pinned release. ANT_TAG overrides it for deliberate version bumps; changing
# the pin here is the supported way to move, so the bundled binary's version is
# recorded in git rather than being whatever the server offered that day. Resolving
# `latest` is what let the binary drift away from the `ant-core` crate.
ANT_PINNED_TAG="ant-cli-v0.5.0"
ANT_TAG="${ANT_TAG:-$ANT_PINNED_TAG}"
echo "Using ant-client $ANT_TAG"
ANT_VERSION="${ANT_TAG#ant-cli-v}"

# Asset extension differs by OS
case "$ANT_TARGET" in
    *windows*) EXT="zip" ;;
    *)         EXT="tar.gz" ;;
esac
ASSET="ant-${ANT_VERSION}-${ANT_TARGET}.${EXT}"

TMPDIR="$(mktemp -d)"
trap 'rm -rf "$TMPDIR"' EXIT

BASE_URL="https://downloads.autonomi.com/ant-cli/${ANT_VERSION}"
URL="$BASE_URL/$ASSET"
echo "Downloading $ASSET from $ANT_TAG"
curl -fsSL -o "$TMPDIR/$ASSET" "$URL"

if [ "$ANT_TAG" = "$ANT_PINNED_TAG" ]; then
    SUMS="$SCRIPT_DIR/ant-cli.sha256"
else
    SUMS="$TMPDIR/SHA256SUMS.txt"
    curl -fsSL -o "$SUMS" "$BASE_URL/SHA256SUMS.txt"
fi
EXPECTED=$(tr -d '\r' < "$SUMS" | awk -v f="$ASSET" '$2 == f { print $1; exit }')
if [ -z "$EXPECTED" ]; then
    echo "error: no SHA-256 for $ASSET in $SUMS; update it together with the version pin" >&2
    exit 1
fi
# macOS ships shasum, not sha256sum.
if command -v sha256sum >/dev/null 2>&1; then
    ACTUAL=$(sha256sum < "$TMPDIR/$ASSET" | awk '{print $1}')
else
    ACTUAL=$(shasum -a 256 < "$TMPDIR/$ASSET" | awk '{print $1}')
fi
if [ "$ACTUAL" != "$EXPECTED" ]; then
    echo "error: SHA-256 mismatch for $ASSET: expected $EXPECTED, got $ACTUAL; nothing was installed" >&2
    exit 1
fi
echo "SHA-256 verified"

if [ "$EXT" = "tar.gz" ]; then
    tar -xzf "$TMPDIR/$ASSET" -C "$TMPDIR"
else
    require unzip
    unzip -q "$TMPDIR/$ASSET" -d "$TMPDIR"
fi

EXTRACTED_DIR="$TMPDIR/ant-${ANT_VERSION}-${ANT_TARGET}"
mkdir -p "$GUI_DIR/src-tauri/binaries"
case "$ANT_TARGET" in
    *windows*)
        INSTALLED="$GUI_DIR/src-tauri/binaries/ant-${CROSS_TARGET}.exe"
        cp "$EXTRACTED_DIR/ant.exe" "$INSTALLED"
        echo "Sidecar binary installed: src-tauri/binaries/ant-${CROSS_TARGET}.exe"
        ;;
    *)
        INSTALLED="$GUI_DIR/src-tauri/binaries/ant-${CROSS_TARGET}"
        cp "$EXTRACTED_DIR/ant" "$INSTALLED"
        chmod +x "$INSTALLED"
        echo "Sidecar binary installed: src-tauri/binaries/ant-${CROSS_TARGET}"
        ;;
esac

# Stamp the install time onto the binary. Archive extraction preserves the
# ORIGINAL timestamps, so a freshly downloaded sidecar can carry an mtime older
# than the last build. Cargo's `rerun-if-changed` fingerprint for this file is
# mtime-based, so it would then conclude nothing changed and skip re-staging it
# into target/<profile>/ — leaving the app silently running the PREVIOUS daemon
# version while `binaries/` shows the new one. Observed on the 0.2.9 -> 0.3.1
# bump. Do not remove.
touch "$INSTALLED"

# Bundle the bootstrap_peers.toml that ships with this daemon version so the
# embedded ant-core client can connect on a fresh install.
PEERS_SRC="$EXTRACTED_DIR/bootstrap_peers.toml"
if [ -f "$PEERS_SRC" ]; then
    mkdir -p "$GUI_DIR/src-tauri/resources"
    cp "$PEERS_SRC" "$GUI_DIR/src-tauri/resources/bootstrap_peers.toml"
    echo "Bootstrap peers refreshed: src-tauri/resources/bootstrap_peers.toml"
else
    echo "Warning: bootstrap_peers.toml not found in $ASSET — keeping vendored snapshot"
fi

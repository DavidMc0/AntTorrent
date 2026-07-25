#!/bin/bash
# Download a prebuilt x0x gossip daemon sidecar from the saorsa-labs/x0x
# GitHub releases and place it where Tauri expects it. Mirrors
# download-sidecar.sh's shape for the `ant` daemon.
#
# Usage:
#   scripts/download-sidecar-x0x.sh               # latest x0x release
#   X0X_TAG=v0.27.0 scripts/download-sidecar-x0x.sh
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

# x0x publishes per-platform archives whose names don't map mechanically to
# Rust target triples, so map explicitly.
case "$CROSS_TARGET" in
    x86_64-unknown-linux-gnu)  ASSET="x0x-linux-x64-gnu.tar.gz" ;;
    aarch64-unknown-linux-gnu) ASSET="x0x-linux-arm64-gnu.tar.gz" ;;
    x86_64-apple-darwin)       ASSET="x0x-macos-x64.tar.gz" ;;
    aarch64-apple-darwin)      ASSET="x0x-macos-arm64.tar.gz" ;;
    x86_64-pc-windows-msvc)    ASSET="x0x-windows-x64.zip" ;;
    *)
        echo "error: no known x0x release asset for target $CROSS_TARGET" >&2
        exit 1
        ;;
esac

# Resolve tag (latest by default)
if [ -z "${X0X_TAG:-}" ]; then
    echo "Resolving latest x0x release..."
    X0X_TAG=$(curl -fsSL https://api.github.com/repos/saorsa-labs/x0x/releases/latest \
        | grep -o '"tag_name"[[:space:]]*:[[:space:]]*"[^"]*"' \
        | head -n1 | sed 's/.*"\([^"]*\)"$/\1/')
    if [ -z "$X0X_TAG" ]; then
        echo "error: could not resolve latest x0x release" >&2
        exit 1
    fi
fi

TMPDIR="$(mktemp -d)"
trap 'rm -rf "$TMPDIR"' EXIT

URL="https://github.com/saorsa-labs/x0x/releases/download/${X0X_TAG}/${ASSET}"
echo "Downloading $ASSET from $X0X_TAG"
curl -fsSL -o "$TMPDIR/$ASSET" "$URL"

case "$ASSET" in
    *.zip)
        require unzip
        # The Windows zip has files at its root (no wrapper folder).
        unzip -q "$TMPDIR/$ASSET" -d "$TMPDIR"
        EXTRACT_DIR="$TMPDIR"
        ;;
    *)
        # tar.gz archives nest everything under a "<asset-basename>/" folder.
        tar -xzf "$TMPDIR/$ASSET" -C "$TMPDIR"
        EXTRACT_DIR="$TMPDIR/${ASSET%.tar.gz}"
        ;;
esac

mkdir -p "$GUI_DIR/src-tauri/binaries"
case "$CROSS_TARGET" in
    *windows*)
        cp "$EXTRACT_DIR/x0xd.exe" "$GUI_DIR/src-tauri/binaries/x0xd-${CROSS_TARGET}.exe"
        echo "Sidecar binary installed: src-tauri/binaries/x0xd-${CROSS_TARGET}.exe"
        ;;
    *)
        cp "$EXTRACT_DIR/x0xd" "$GUI_DIR/src-tauri/binaries/x0xd-${CROSS_TARGET}"
        chmod +x "$GUI_DIR/src-tauri/binaries/x0xd-${CROSS_TARGET}"
        echo "Sidecar binary installed: src-tauri/binaries/x0xd-${CROSS_TARGET}"
        ;;
esac

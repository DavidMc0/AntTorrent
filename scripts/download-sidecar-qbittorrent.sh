#!/bin/bash
# Download the official qBittorrent Windows installer, run it silently to a
# temp directory, and place the extracted qbittorrent.exe where Tauri
# expects it. See download-sidecar-qbittorrent.ps1 for the Windows path,
# which is the only one implemented so far.
#
# qBittorrent's GitHub releases ship no portable Linux/macOS binary — only a
# desktop AppImage (which bundles the Qt GUI, not a headless `qbittorrent-nox`)
# and this Windows NSIS installer. There is no official prebuilt
# `qbittorrent-nox` to fetch, so Linux/macOS acquisition is intentionally
# unimplemented here rather than guessed at. See CLAUDE.md's Windows dev
# environment notes for the qbittorrent-nox plan; resolving its acquisition
# is a follow-up decision, not something this script can safely automate yet.
set -euo pipefail

echo "error: qBittorrent has no official portable Linux/macOS build (only an NSIS Windows installer and a desktop AppImage) — Linux/macOS acquisition is unresolved and not implemented here. Use download-sidecar-qbittorrent.ps1 on Windows." >&2
exit 1

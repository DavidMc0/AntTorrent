# Download the official qBittorrent Windows installer (libtorrent 2.0 build), run it silently to a
# temp directory, and place the extracted qbittorrent.exe where Tauri
# expects it. qBittorrent's GitHub releases ship no portable Windows zip —
# only an NSIS installer — so this script drives that installer silently
# rather than trusting an unofficial repackage. Confirmed empirically: the
# installer is NSIS-based and honors `/S /D=<dir>`.
#
# The version is PINNED, never resolved from GitHub's `latest`: the
# qBittorrent Web API has had breaking changes between major versions, and a
# mismatch against the API version VueTorrent targets fails silently at
# runtime rather than at build time.
#
# Usage:
#   .\scripts\download-sidecar-qbittorrent.ps1                     # pinned release
#   $env:QBIT_TAG = "release-5.2.2"; .\scripts\download-sidecar-qbittorrent.ps1
$ErrorActionPreference = "Stop"

$GuiDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)

# Tauri target triple (e.g. x86_64-pc-windows-msvc)
$CrossTarget = (rustc -vV | Select-String "^host:").ToString().Split(" ")[1]
if (-not $CrossTarget) {
    Write-Error "Could not determine host triple from rustc"
    exit 1
}
if ($CrossTarget -notlike "*windows*") {
    Write-Error "qBittorrent has no official portable Linux/macOS build (only an NSIS Windows installer and a desktop AppImage) — Linux/macOS acquisition is unresolved and not implemented here. Target was: $CrossTarget"
    exit 1
}

# Pinned release. QBIT_TAG overrides it for deliberate version bumps; bumping
# the pin here is the supported way to move, so the bundled binary's version
# is always recorded in git rather than being whatever GitHub served that day.
$QbitPinnedTag = "release-5.2.2"
$QbitTag = $env:QBIT_TAG
if (-not $QbitTag) {
    $QbitTag = $QbitPinnedTag
}
Write-Host "Using qBittorrent $QbitTag"
$QbitVersion = $QbitTag -replace "^release-", ""
# The libtorrent 2.0 build, REQUIRED (2026-11-07): libtorrent 1.2 has no
# BitTorrent v2 support, so it loads hybrid torrents as v1 only (qBittorrent
# then reports no `infohash_v2`, and the v2 beacon is never written) and
# cannot load pure-v2 torrents at all. Up to 5.2.x the lt 2.0 installer is the
# `_lt20_` asset and the plain one is lt 1.2; from 5.3.0 the plain asset is
# lt 2.0 and lt 1.2 is `_lt12_`. Drop `_lt20` here when bumping to 5.3+.
$Asset = "qbittorrent_${QbitVersion}_lt20_x64_setup.exe"

$TmpDir = New-Item -ItemType Directory -Path (Join-Path ([System.IO.Path]::GetTempPath()) ([System.Guid]::NewGuid())) -Force
try {
    $Url = "https://github.com/qbittorrent/qBittorrent/releases/download/${QbitTag}/${Asset}"
    Write-Host "Downloading $Asset from $QbitTag"
    $InstallerPath = Join-Path $TmpDir $Asset
    Invoke-WebRequest -Uri $Url -OutFile $InstallerPath -UseBasicParsing

    # NSIS silent install: /S suppresses all UI, /D=<dir> must be the last
    # argument, an absolute path, and unquoted (NSIS reads the remainder of
    # the command line verbatim as the install directory).
    $InstallDir = Join-Path $TmpDir "install"
    Write-Host "Running installer silently into $InstallDir"
    $proc = Start-Process -FilePath $InstallerPath -ArgumentList "/S", "/D=$InstallDir" -PassThru -Wait
    if ($proc.ExitCode -ne 0) {
        Write-Error "qBittorrent installer exited with code $($proc.ExitCode)"
        exit 1
    }

    $ExtractedExe = Join-Path $InstallDir "qbittorrent.exe"
    if (-not (Test-Path $ExtractedExe)) {
        Write-Error "Installer did not produce qbittorrent.exe at $ExtractedExe"
        exit 1
    }

    $BinDir = Join-Path $GuiDir "src-tauri\binaries"
    New-Item -ItemType Directory -Force -Path $BinDir | Out-Null
    $Installed = Join-Path $BinDir "qbittorrent-${CrossTarget}.exe"
    Copy-Item $ExtractedExe $Installed -Force
    Write-Host "Sidecar binary installed: src-tauri\binaries\qbittorrent-${CrossTarget}.exe"

    # Stamp the install time onto the binary — see the identical note in
    # download-sidecar.ps1. Installer extraction preserves the ORIGINAL
    # timestamps, and cargo's mtime-based `rerun-if-changed` fingerprint will
    # then skip re-staging the sidecar, silently leaving the previous version
    # in target/<profile>/. Do not remove.
    (Get-Item $Installed).LastWriteTime = Get-Date
}
finally {
    Remove-Item -Recurse -Force $TmpDir -ErrorAction SilentlyContinue
}

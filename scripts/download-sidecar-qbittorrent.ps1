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
# The installer is checked against a SHA-256 before it is run. For the pinned
# version the hash is below, in git, so a file swapped on the server is refused.
# Any other version needs its hash in QBIT_SHA256.
#
# Usage:
#   .\scripts\download-sidecar-qbittorrent.ps1                     # pinned release
#   $env:QBIT_TAG = "release-5.2.3"; $env:QBIT_SHA256 = "<sha-256>"
#   .\scripts\download-sidecar-qbittorrent.ps1                     # another release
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
# SHA-256 of the pinned _lt20_x64_setup.exe, as published by qBittorrent on its
# download page for 5.2.2 (`hash_qt6_lt20`). That page only lists the current
# release, so this links to its source at the 5.2.2 release commit:
# https://github.com/qbittorrent/qBittorrent-website/blob/e3838fec0d4fd3094079372b533408e156501ed2/src/download.liquid
# Replace it together with the tag above.
$QbitPinnedSha256 = "99e0168207514f2a0afe91262229e8348f511b5be50bd27e06601781f11c1e26"
$QbitTag = $env:QBIT_TAG
if (-not $QbitTag) {
    $QbitTag = $QbitPinnedTag
}
$Expected = if ($QbitTag -eq $QbitPinnedTag) { $QbitPinnedSha256 } else { $env:QBIT_SHA256 }
if (-not $Expected) {
    throw "$QbitTag is not the pinned release, so QBIT_SHA256 must be set to the SHA-256 qBittorrent publishes for its installer."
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

    $Actual = (Get-FileHash -Algorithm SHA256 $InstallerPath).Hash
    if ($Actual -ne $Expected) {
        throw "SHA-256 mismatch for ${Asset}: expected $Expected, got $Actual. The installer was not run."
    }
    Write-Host "SHA-256 verified: $Actual"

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

# Download a prebuilt ant daemon sidecar from the WithAutonomi/ant-client
# GitHub releases and place it where Tauri expects it. Mirrors the
# `download ant daemon sidecar` step in .github/workflows/release.yml so
# that building from source works without cloning ant-client too.
#
#
# The version is PINNED, and must stay in lockstep with the `ant-core` tag in
# src-tauri/Cargo.toml — the daemon binary and the SDK crate are two halves of
# the same Autonomi surface.
#
# IMPORTANT: the two version numbers are NOT the same. Release artifacts (this
# binary) are tagged `ant-cli-vX.Y.Z`; the crate is tagged `ant-core-vX.Y.Z`.
# They are cut on the same dates but numbered independently, and they diverged
# after 0.2.9 — `ant-cli-v0.3.13` and ant-core 0.15.0 (crates.io; no longer git-tagged) are the same release
# window (2026-10-22/23). Pair them by DATE, never by assuming the numbers match.
#
# Usage:
#   .\scripts\download-sidecar.ps1                   # pinned release
#   $env:ANT_TAG = "ant-cli-v0.1.2"; .\scripts\download-sidecar.ps1
$ErrorActionPreference = "Stop"

$GuiDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)

# Tauri target triple (e.g. x86_64-pc-windows-msvc)
$CrossTarget = (rustc -vV | Select-String "^host:").ToString().Split(" ")[1]
if (-not $CrossTarget) {
    Write-Error "Could not determine host triple from rustc"
    exit 1
}

# ant-client publishes musl builds for Linux; map gnu -> musl for the asset name.
$AntTarget = $CrossTarget -replace "unknown-linux-gnu", "unknown-linux-musl"

# Pinned release. ANT_TAG overrides it for deliberate version bumps; changing
# the pin here is the supported way to move, so the bundled binary's version is
# recorded in git rather than being whatever GitHub served that day. Resolving
# `latest` is what let the binary (0.2.9) drift away from the `ant-core` crate
# (0.2.8) in the first place.
$AntPinnedTag = "ant-cli-v0.3.13"
$AntTag = $env:ANT_TAG
if (-not $AntTag) {
    $AntTag = $AntPinnedTag
}
Write-Host "Using ant-client $AntTag"
$AntVersion = $AntTag -replace "^ant-cli-v", ""

# Asset extension differs by OS
$Ext = if ($AntTarget -like "*windows*") { "zip" } else { "tar.gz" }
$Asset = "ant-${AntVersion}-${AntTarget}.${Ext}"

$TmpDir = New-Item -ItemType Directory -Path (Join-Path ([System.IO.Path]::GetTempPath()) ([System.Guid]::NewGuid())) -Force
try {
    $Url = "https://github.com/WithAutonomi/ant-client/releases/download/${AntTag}/${Asset}"
    Write-Host "Downloading $Asset from $AntTag"
    $AssetPath = Join-Path $TmpDir $Asset
    Invoke-WebRequest -Uri $Url -OutFile $AssetPath -UseBasicParsing

    if ($Ext -eq "zip") {
        Expand-Archive -Path $AssetPath -DestinationPath $TmpDir -Force
    } else {
        # tar.exe ships with Windows 10+; same flags as GNU tar for our use.
        tar -xzf $AssetPath -C $TmpDir
    }

    $ExtractedDir = Join-Path $TmpDir "ant-${AntVersion}-${AntTarget}"
    $BinDir = Join-Path $GuiDir "src-tauri\binaries"
    New-Item -ItemType Directory -Force -Path $BinDir | Out-Null

    if ($AntTarget -like "*windows*") {
        $Installed = Join-Path $BinDir "ant-${CrossTarget}.exe"
        Copy-Item (Join-Path $ExtractedDir "ant.exe") $Installed -Force
        Write-Host "Sidecar binary installed: src-tauri\binaries\ant-${CrossTarget}.exe"
    } else {
        $Installed = Join-Path $BinDir "ant-${CrossTarget}"
        Copy-Item (Join-Path $ExtractedDir "ant") $Installed -Force
        Write-Host "Sidecar binary installed: src-tauri\binaries\ant-${CrossTarget}"
    }

    # Stamp the install time onto the binary. Archive extraction preserves the
    # ORIGINAL timestamps, so a freshly downloaded sidecar can carry an mtime
    # older than the last build. Cargo's `rerun-if-changed` fingerprint for
    # this file is mtime-based, so it would then conclude nothing changed and
    # skip re-staging it into target/<profile>/ — leaving the app silently
    # running the PREVIOUS daemon version while `binaries/` shows the new one.
    # Observed on the 0.2.9 -> 0.3.1 bump. Do not remove.
    (Get-Item $Installed).LastWriteTime = Get-Date

    # Bundle the bootstrap_peers.toml that ships with this daemon version so the
    # embedded ant-core client can connect on a fresh install.
    $PeersSrc = Join-Path $ExtractedDir "bootstrap_peers.toml"
    if (Test-Path $PeersSrc) {
        $ResourceDir = Join-Path $GuiDir "src-tauri\resources"
        New-Item -ItemType Directory -Force -Path $ResourceDir | Out-Null
        Copy-Item $PeersSrc (Join-Path $ResourceDir "bootstrap_peers.toml") -Force
        Write-Host "Bootstrap peers refreshed: src-tauri\resources\bootstrap_peers.toml"
    } else {
        Write-Warning "bootstrap_peers.toml not found in $Asset — keeping vendored snapshot"
    }
}
finally {
    Remove-Item -Recurse -Force $TmpDir -ErrorAction SilentlyContinue
}

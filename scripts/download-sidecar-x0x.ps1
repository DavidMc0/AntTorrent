# Download a prebuilt x0x gossip daemon sidecar from the saorsa-labs/x0x
# GitHub releases and place it where Tauri expects it. Mirrors
# download-sidecar.ps1's shape for the `ant` daemon.
#
# Usage:
#   .\scripts\download-sidecar-x0x.ps1                # latest x0x release
#   $env:X0X_TAG = "v0.27.0"; .\scripts\download-sidecar-x0x.ps1
$ErrorActionPreference = "Stop"

$GuiDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)

# Tauri target triple (e.g. x86_64-pc-windows-msvc)
$CrossTarget = (rustc -vV | Select-String "^host:").ToString().Split(" ")[1]
if (-not $CrossTarget) {
    Write-Error "Could not determine host triple from rustc"
    exit 1
}

# x0x publishes per-platform archives whose names don't map mechanically to
# Rust target triples, so map explicitly.
$AssetByTarget = @{
    "x86_64-pc-windows-msvc"    = "x0x-windows-x64.zip"
    "x86_64-unknown-linux-gnu"  = "x0x-linux-x64-gnu.tar.gz"
    "aarch64-unknown-linux-gnu" = "x0x-linux-arm64-gnu.tar.gz"
    "x86_64-apple-darwin"       = "x0x-macos-x64.tar.gz"
    "aarch64-apple-darwin"      = "x0x-macos-arm64.tar.gz"
}
$Asset = $AssetByTarget[$CrossTarget]
if (-not $Asset) {
    Write-Error "No known x0x release asset for target $CrossTarget"
    exit 1
}
$Ext = if ($Asset -like "*.zip") { "zip" } else { "tar.gz" }

# Resolve tag (latest by default)
$X0xTag = $env:X0X_TAG
if (-not $X0xTag) {
    Write-Host "Resolving latest x0x release..."
    $latest = Invoke-RestMethod -Uri "https://api.github.com/repos/saorsa-labs/x0x/releases/latest"
    $X0xTag = $latest.tag_name
    if (-not $X0xTag) {
        Write-Error "Could not resolve latest x0x release"
        exit 1
    }
}

$TmpDir = New-Item -ItemType Directory -Path (Join-Path ([System.IO.Path]::GetTempPath()) ([System.Guid]::NewGuid())) -Force
try {
    $Url = "https://github.com/saorsa-labs/x0x/releases/download/${X0xTag}/${Asset}"
    Write-Host "Downloading $Asset from $X0xTag"
    $AssetPath = Join-Path $TmpDir $Asset
    Invoke-WebRequest -Uri $Url -OutFile $AssetPath -UseBasicParsing

    if ($Ext -eq "zip") {
        # The Windows zip has files at its root (no wrapper folder).
        Expand-Archive -Path $AssetPath -DestinationPath $TmpDir -Force
        $ExtractDir = $TmpDir
    } else {
        # tar.gz archives nest everything under a "<asset-basename>/" folder.
        tar -xzf $AssetPath -C $TmpDir
        $ExtractDir = Join-Path $TmpDir ($Asset -replace "\.tar\.gz$", "")
    }

    $BinDir = Join-Path $GuiDir "src-tauri\binaries"
    New-Item -ItemType Directory -Force -Path $BinDir | Out-Null

    if ($CrossTarget -like "*windows*") {
        $ExtractedBin = Join-Path $ExtractDir "x0xd.exe"
        Copy-Item $ExtractedBin (Join-Path $BinDir "x0xd-${CrossTarget}.exe") -Force
        Write-Host "Sidecar binary installed: src-tauri\binaries\x0xd-${CrossTarget}.exe"
    } else {
        $ExtractedBin = Join-Path $ExtractDir "x0xd"
        Copy-Item $ExtractedBin (Join-Path $BinDir "x0xd-${CrossTarget}") -Force
        Write-Host "Sidecar binary installed: src-tauri\binaries\x0xd-${CrossTarget}"
    }
}
finally {
    Remove-Item -Recurse -Force $TmpDir -ErrorAction SilentlyContinue
}

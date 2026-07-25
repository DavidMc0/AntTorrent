# Download the official qBittorrent Windows installer, run it silently to a
# temp directory, and place the extracted qbittorrent.exe where Tauri
# expects it. qBittorrent's GitHub releases ship no portable Windows zip —
# only an NSIS installer — so this script drives that installer silently
# rather than trusting an unofficial repackage. Confirmed empirically: the
# installer is NSIS-based and honors `/S /D=<dir>`.
#
# Usage:
#   .\scripts\download-sidecar-qbittorrent.ps1                     # latest release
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

# Resolve tag (latest by default)
$QbitTag = $env:QBIT_TAG
if (-not $QbitTag) {
    Write-Host "Resolving latest qBittorrent release..."
    $latest = Invoke-RestMethod -Uri "https://api.github.com/repos/qbittorrent/qBittorrent/releases/latest"
    $QbitTag = $latest.tag_name
    if (-not $QbitTag) {
        Write-Error "Could not resolve latest qBittorrent release"
        exit 1
    }
}
$QbitVersion = $QbitTag -replace "^release-", ""
$Asset = "qbittorrent_${QbitVersion}_x64_setup.exe"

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
    Copy-Item $ExtractedExe (Join-Path $BinDir "qbittorrent-${CrossTarget}.exe") -Force
    Write-Host "Sidecar binary installed: src-tauri\binaries\qbittorrent-${CrossTarget}.exe"
}
finally {
    Remove-Item -Recurse -Force $TmpDir -ErrorAction SilentlyContinue
}

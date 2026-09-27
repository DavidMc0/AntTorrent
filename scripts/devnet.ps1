# Local Autonomi devnet for AntTorrent's Phase 6 development loop.
#
#   .\scripts\devnet.ps1 start     # start nodes + Anvil, write the manifest
#                                  (default preset 'small': 'minimal' has 5 nodes, fewer
#                                  than the 7-peer close group ant-core needs to store)
#   .\scripts\devnet.ps1 status
#   .\scripts\devnet.ps1 stop      # stop everything and REMOVE the manifest
#
# IMPORTANT: AntTorrent switches itself to devnet whenever the manifest exists
# at %APPDATA%\ant\devnet-manifest.json (see load_devnet_manifest in
# src-tauri/src/lib.rs). Always `stop` when finished, or the app will keep
# pointing at a dead local network instead of mainnet.
#
# Requirements (installed 2026-09-27, see docs/PROGRESS.md):
#   - anvil (Foundry) in %USERPROFILE%\.foundry\bin
#   - ant-devnet from `cargo install ant-node --version =0.20.0 --bin ant-devnet --locked`
#     (ant-node 0.20.0 is the version ant-core 0.10.0 depends on; bump together)
#
# This replaces `ant dev start` from ant-sdk's `ant-dev`, which is a Python
# wrapper around the same ant-devnet binary plus an SDK gateway we do not use.

param(
    [ValidateSet('start', 'stop', 'status')]
    [string]$Action = 'start',
    [ValidateSet('minimal', 'small', 'default')]
    [string]$Preset = 'small',
    # Fixed, not random: ant-devnet's random base port (20000-60000) can land
    # in a Windows-reserved UDP range (`netsh int ipv4 show excludedportrange
    # protocol=udp`), and node 0 then fails with "Failed to create transport".
    # 21000 is below every reserved block seen on the dev machine.
    [int]$BasePort = 21000
)

$ErrorActionPreference = 'Stop'

$AntDataDir = Join-Path $env:APPDATA 'ant'
$Manifest = Join-Path $AntDataDir 'devnet-manifest.json'
$PidFile = Join-Path $AntDataDir 'anttorrent-devnet.pid'
$LogFile = Join-Path $env:TEMP 'anttorrent-devnet.log'
$FoundryBin = Join-Path $env:USERPROFILE '.foundry\bin'
# Dedicated node data dir. Without --data-dir, ant-devnet uses ant-node's
# default root (%APPDATA%\ant\data), which is shared with any other ant-node
# run. `stop` force-kills ant-devnet, so its own cleanup never runs; the script
# deletes this directory itself, and only this directory.
$DevnetData = Join-Path $env:LOCALAPPDATA 'anttorrent-devnet'

function Get-DevnetProcess {
    if (-not (Test-Path $PidFile)) { return $null }
    $devnetPid = [int](Get-Content $PidFile -Raw)
    return Get-Process -Id $devnetPid -ErrorAction SilentlyContinue
}

function Stop-Devnet {
    $proc = Get-DevnetProcess
    if ($proc) {
        # /T takes Anvil and the node processes down with it.
        & taskkill.exe /PID $proc.Id /T /F | Out-Null
        Write-Host "Stopped devnet (PID $($proc.Id))"
    } else {
        Write-Host 'No devnet running'
    }
    Remove-Item $PidFile, $Manifest -ErrorAction SilentlyContinue
    Write-Host 'Manifest removed - AntTorrent will use mainnet again'
    if (Test-Path $DevnetData) {
        Start-Sleep -Seconds 1  # let the killed processes release their files
        Remove-Item $DevnetData -Recurse -Force -ErrorAction SilentlyContinue
        Write-Host "Devnet data removed ($DevnetData)"
    }
}

switch ($Action) {
    'status' {
        $proc = Get-DevnetProcess
        if ($proc) {
            Write-Host "Devnet running (PID $($proc.Id)); manifest: $Manifest"
        } elseif (Test-Path $Manifest) {
            Write-Warning "No devnet running but a manifest exists - run '.\scripts\devnet.ps1 stop' to remove it"
        } else {
            Write-Host 'No devnet running'
        }
    }

    'stop' { Stop-Devnet }

    'start' {
        if (Get-DevnetProcess) { throw "A devnet is already running - stop it first" }

        $env:Path = "$FoundryBin;$env:Path"
        foreach ($tool in 'anvil', 'ant-devnet') {
            if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
                throw "$tool not found - see the requirements at the top of this script"
            }
        }

        New-Item -ItemType Directory -Force $AntDataDir | Out-Null
        Remove-Item $Manifest -ErrorAction SilentlyContinue

        $proc = Start-Process -FilePath 'ant-devnet' `
            -ArgumentList '--preset', $Preset, '--enable-evm', '--base-port', $BasePort, '--data-dir', "`"$DevnetData`"", '--manifest', "`"$Manifest`"" `
            -RedirectStandardOutput $LogFile -RedirectStandardError "$LogFile.err" `
            -WindowStyle Hidden -PassThru
        Set-Content -Path $PidFile -Value $proc.Id
        Write-Host "Starting devnet (PID $($proc.Id), preset $Preset); log: $LogFile"

        $deadline = (Get-Date).AddMinutes(4)
        while ((Get-Date) -lt $deadline) {
            if ($proc.HasExited) {
                Remove-Item $PidFile -ErrorAction SilentlyContinue
                throw "ant-devnet exited early (code $($proc.ExitCode)) - see $LogFile and $LogFile.err"
            }
            if (Test-Path $Manifest) {
                try {
                    $m = Get-Content $Manifest -Raw | ConvertFrom-Json
                    if ($m.bootstrap -and $m.evm) {
                        Write-Host "Devnet ready: $($m.node_count) nodes, EVM at $($m.evm.rpc_url)"
                        Write-Host "Manifest: $Manifest"
                        return
                    }
                } catch { }
            }
            Start-Sleep -Seconds 2
        }
        Stop-Devnet
        throw 'Timed out waiting for the devnet manifest'
    }
}

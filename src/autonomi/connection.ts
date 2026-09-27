import { useAutonomiSettingsStore } from '@/stores/autonomiSettings'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'

/**
 * Starting the embedded ant-core client, and reporting how that is going.
 *
 * Tauri bridge only — nothing here touches qBittorrent.
 */

export type ConnectionStatus = { status: 'idle' } | { status: 'connecting' } | { status: 'connected' } | { status: 'failed'; reason: string }

/** What `load_devnet_manifest` returns (see `src-tauri/src/lib.rs`). */
interface DevnetManifest {
  bootstrap_peers: string[]
  rpc_url: string
  wallet_private_key: string | null
  payment_token_address: string
  payment_vault_address: string
}

/** Anvil's fixed chain id; the devnet manifest does not carry one. */
const ANVIL_CHAIN_ID = 31337

/**
 * Apply a devnet manifest if one exists, then start the client.
 *
 * The devnet wallet key is deliberately **not** handed to Rust: AntTorrent
 * runs devnet through the same external-signer path as mainnet (with a local
 * key standing in for the phone — see `wallet.ts`), so the payment code that
 * costs real money on mainnet is the code exercised on devnet.
 *
 * Returns the manifest's wallet key, if any, for the wallet layer.
 */
export async function startAutonomi(onStatus: (status: ConnectionStatus) => void): Promise<string | null> {
  if (!isTauri()) return null

  await listen<ConnectionStatus>('connection-status', event => onStatus(event.payload))
  onStatus(await invoke<ConnectionStatus>('get_connection_status'))

  const settings = useAutonomiSettingsStore()
  const manifest = await invoke<DevnetManifest | null>('load_devnet_manifest').catch(error => {
    console.error('[autonomi] devnet manifest unreadable, using mainnet:', error)
    return null
  })

  if (manifest) {
    settings.devnetActive = true
    settings.devnetChainId = ANVIL_CHAIN_ID
    settings.devnetRpcUrl = manifest.rpc_url
    settings.devnetTokenAddress = manifest.payment_token_address
    settings.devnetVaultAddress = manifest.payment_vault_address
    settings.devnetBootstrapPeers = manifest.bootstrap_peers
    console.info('[autonomi] devnet manifest found — running against the local devnet')
  }

  await invoke('init_autonomi_client', {
    bootstrapPeers: manifest?.bootstrap_peers ?? null,
    evmRpcUrl: manifest?.rpc_url ?? null,
    evmTokenAddress: manifest?.payment_token_address ?? null,
    evmVaultAddress: manifest?.payment_vault_address ?? null,
    walletPrivateKey: null
  })

  return manifest?.wallet_private_key ?? null
}

export async function retryAutonomi(): Promise<void> {
  if (isTauri()) await invoke('retry_autonomi_client')
}

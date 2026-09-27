import { useAutonomiSettingsStore } from '@/stores/autonomiSettings'
import type { Config } from '@wagmi/core'
import { createConfig, disconnect, getAccount, http, readContract, watchAccount } from '@wagmi/core'
import { defineChain, formatUnits } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import paymentTokenAbi from './abi/PaymentToken.json'
import { setDevnetAccount } from './payment'
import { APPKIT_METADATA, getActiveChainId, getTokenAddress, SUPPORTED_CHAIN, WALLETCONNECT_PROJECT_ID } from './wallet-config'

/**
 * The wallet the Publish flow pays from.
 *
 * - **Mainnet:** WalletConnect via Reown AppKit — the user scans a QR code
 *   and approves each payment on their phone. Ported from ant-ui's
 *   `plugins/appkit.client.ts`, minus its `window.location.origin` override
 *   (which would have presented AntTorrent as autonomi.com, and is not
 *   needed: qBittorrent calls already carry an explicitly empty Origin).
 * - **Devnet:** the manifest's funded Anvil key signs locally, standing in
 *   for the phone, so the external-signer payment code still runs.
 */

let wagmiConfig: Config | null = null
let appkit: { open: () => Promise<void> } | null = null

export function getWagmiConfig(): Config {
  if (!wagmiConfig) throw new Error('Wallet is not initialised')
  return wagmiConfig
}

/**
 * Set up the wallet layer. `devnetKey` comes from the devnet manifest; when
 * present, the local key replaces WalletConnect entirely.
 */
export async function initWallet(devnetKey: string | null, onAddress: (address: string | null) => void) {
  const settings = useAutonomiSettingsStore()

  if (settings.devnetActive && devnetKey && settings.devnetRpcUrl) {
    const chain = defineChain({
      id: getActiveChainId(),
      name: 'Local devnet (Anvil)',
      nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
      rpcUrls: { default: { http: [settings.devnetRpcUrl] } }
    })
    wagmiConfig = createConfig({ chains: [chain], transports: { [chain.id]: http(settings.devnetRpcUrl) } })
    const account = privateKeyToAccount((devnetKey.startsWith('0x') ? devnetKey : `0x${devnetKey}`) as `0x${string}`)
    setDevnetAccount(account)
    onAddress(account.address)
    return
  }

  const [{ createAppKit }, { WagmiAdapter }] = await Promise.all([import('@reown/appkit/vue'), import('@reown/appkit-adapter-wagmi')])
  // Label the chain so the phone's picker says this is real money.
  const network = { ...SUPPORTED_CHAIN, name: 'Arbitrum One (Mainnet)' }
  const adapter = new WagmiAdapter({ projectId: WALLETCONNECT_PROJECT_ID, networks: [network] })
  appkit = createAppKit({
    adapters: [adapter],
    networks: [network],
    projectId: WALLETCONNECT_PROJECT_ID,
    metadata: APPKIT_METADATA,
    features: { analytics: false, email: false, socials: false },
    // Tauri's webview has no browser extensions: hide connectors that can
    // never resolve a wallet.
    enableInjected: false,
    enableEIP6963: false,
    themeMode: 'dark'
  })
  const { OptionsController } = await import('@reown/appkit-controllers')
  OptionsController.setIsUniversalProvider(true)

  wagmiConfig = adapter.wagmiConfig
  onAddress(getAccount(wagmiConfig).address ?? null)
  watchAccount(wagmiConfig, { onChange: account => onAddress(account.address ?? null) })
}

/** Open the WalletConnect QR modal. No-op on devnet (already "connected"). */
export async function openConnect() {
  await appkit?.open()
}

export async function disconnectWallet() {
  if (wagmiConfig && appkit) await disconnect(wagmiConfig)
}

/** ANT balance of `address` on the active chain, in whole ANT. */
export async function readAntBalance(address: string): Promise<number> {
  const raw = (await readContract(getWagmiConfig(), {
    abi: paymentTokenAbi,
    address: getTokenAddress(),
    functionName: 'balanceOf',
    args: [address],
    chainId: getActiveChainId()
  })) as bigint
  return Number(formatUnits(raw, 18))
}

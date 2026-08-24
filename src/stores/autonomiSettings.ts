import { defineStore } from 'pinia'
import { ref } from 'vue'

/**
 * The devnet-override slice of ant-ui's settings store, which is what
 * `@/autonomi/wallet-config` reads to decide between mainnet and devnet
 * contract addresses.
 *
 * ant-ui's `stores/settings.ts` is ~300 lines and covers far more than this;
 * §5.1 ports it in full during Phase 3. Only the fields wallet-config
 * actually depends on are carried over here, so the re-parented tree
 * compiles and behaves identically without dragging the Nuxt store across
 * ahead of schedule.
 *
 * With `devnetActive` false — the default, and the only state reachable
 * until the manifest loader is ported — every getter in wallet-config
 * returns its mainnet value, which is what POC testing runs against.
 *
 * TODO (Phase 3): port `loadDevnetManifest` alongside the rest of the
 * settings store; it invokes `load_devnet_manifest` on the Tauri bridge and
 * is the only thing that ever sets these fields.
 */
export const useAutonomiSettingsStore = defineStore('autonomiSettings', () => {
  const devnetActive = ref(false)
  const devnetChainId = ref<number | null>(null)
  const devnetRpcUrl = ref<string | null>(null)
  const devnetTokenAddress = ref<string | null>(null)
  const devnetVaultAddress = ref<string | null>(null)
  const devnetBootstrapPeers = ref<string[] | null>(null)

  return {
    devnetActive,
    devnetChainId,
    devnetRpcUrl,
    devnetTokenAddress,
    devnetVaultAddress,
    devnetBootstrapPeers
  }
})

<script setup lang="ts">
import { usePinDetails } from '@/composables'
import { formatData } from '@/helpers'
import { useVueTorrentStore, useWalletStore } from '@/stores'
import { useAutonomiNetworkStore } from '@/stores/autonomiNetwork'
import { computed, UnwrapNestedRefs } from 'vue'
import { useI18n } from 'vue-i18n'

/** What a publish costs and covers. `details` is `reactive(usePinDetails(hash))`, owned by the dialog. */
const props = defineProps<{ details: UnwrapNestedRefs<ReturnType<typeof usePinDetails>> }>()

const { t } = useI18n()
const vuetorrentStore = useVueTorrentStore()
const walletStore = useWalletStore()
const networkStore = useAutonomiNetworkStore()

const costText = computed(() => {
  const quote = props.details.quote
  if (!quote) return ''
  if (quote.costAnt > 0 && quote.costAnt < 0.01) return t('autonomi.dialog.costSmallOnce')
  // An upper bound must not be rounded down.
  if (quote.costIsUpperBound) return t('autonomi.dialog.costUpToOnce', { cost: (Math.ceil(Number((quote.costAnt * 100).toFixed(6))) / 100).toFixed(2) })
  return t('autonomi.dialog.costAboutOnce', { cost: quote.costAnt.toFixed(2) })
})
</script>

<template>
  <div v-if="details.torrent" class="mb-4">
    <template v-if="walletStore.isConnected">
      <span v-if="details.isQuoting" class="d-inline-flex align-center">
        <v-progress-circular :aria-label="t('autonomi.dialog.estimating')" indeterminate size="14" width="2" class="mr-2" />
        {{ t('autonomi.dialog.estimating') }}
      </span>
      <span v-else-if="!networkStore.isConnected" class="d-inline-flex align-center">
        <v-progress-circular v-if="!networkStore.failureReason" :aria-label="t('autonomi.dialog.connecting')" indeterminate size="14" width="2" class="mr-2" />
        {{ networkStore.failureReason ? t('autonomi.dialog.networkFailed', { reason: networkStore.failureReason }) : t('autonomi.dialog.connecting') }}
      </span>
      <span v-else-if="details.quoteFailed" class="text-error">
        {{ t('autonomi.dialog.quoteFailed', { reason: details.quoteError }) }}
        <v-btn :aria-label="t('common.refresh')" size="x-small" variant="text" icon="mdi-refresh" @click="details.fetchQuote()" />
      </span>
      <span v-else-if="details.quote !== null">
        <strong>{{ costText }}</strong> · {{ t('autonomi.dialog.networkFee') }}
      </span>
    </template>
    <span v-else>{{ t('autonomi.dialog.costNeedsWallet') }}</span>

    <div class="text-medium-emphasis">
      {{ formatData(details.torrent.size, vuetorrentStore.useBinarySize) }}
      <template v-if="details.fileCount !== null">· {{ t('autonomi.dialog.fileCount', details.fileCount) }}</template>
    </div>

    <v-alert v-if="details.insufficientBalance" type="error" variant="tonal" density="compact" class="mt-3">
      <span class="text-high-emphasis">{{ t('autonomi.dialog.insufficientBalance') }}</span>
    </v-alert>
  </div>
</template>

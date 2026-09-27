<script setup lang="ts">
import { usePinDetails } from '@/composables'
import { formatData } from '@/helpers'
import { useVueTorrentStore, useWalletStore } from '@/stores'
import { useAutonomiNetworkStore } from '@/stores/autonomiNetwork'
import { UnwrapNestedRefs } from 'vue'
import { useI18n } from 'vue-i18n'

/** `details` is `reactive(usePinDetails(hash))`, owned by the dialog. */
defineProps<{ details: UnwrapNestedRefs<ReturnType<typeof usePinDetails>> }>()

const { t } = useI18n()
const vuetorrentStore = useVueTorrentStore()
const walletStore = useWalletStore()
const networkStore = useAutonomiNetworkStore()
</script>

<template>
  <div v-if="details.torrent">
    <div class="d-flex align-center mb-3">
      <v-icon class="mr-2" :icon="details.isFolder ? 'mdi-folder' : 'mdi-file'" />
      <span class="text-subtitle-1 wrap-anywhere">{{ details.torrent.name }}</span>
    </div>

    <v-table density="compact" class="bg-transparent mb-3">
      <tbody>
        <tr>
          <td class="text-grey">{{ t('autonomi.dialog.size') }}</td>
          <td>{{ formatData(details.torrent.size, vuetorrentStore.useBinarySize) }}</td>
        </tr>
        <tr>
          <td class="text-grey">{{ t('autonomi.dialog.files') }}</td>
          <td>{{ details.isFolder ? `${t('autonomi.dialog.folder')} · ${details.fileCount ?? '?'}` : t('autonomi.dialog.file') }}</td>
        </tr>
        <tr v-if="walletStore.isConnected">
          <td class="text-grey">{{ t('autonomi.dialog.estimatedCost') }}</td>
          <td>
            <span v-if="details.isQuoting" class="d-inline-flex align-center">
              <v-progress-circular indeterminate size="14" width="2" class="mr-2" />
              {{ t('autonomi.dialog.estimating') }}
            </span>
            <span v-else-if="!networkStore.isConnected" class="d-inline-flex align-center text-medium-emphasis">
              <v-progress-circular v-if="!networkStore.failureReason" indeterminate size="14" width="2" class="mr-2" />
              {{ networkStore.failureReason ? t('autonomi.dialog.networkFailed', { reason: networkStore.failureReason }) : t('autonomi.dialog.connecting') }}
            </span>
            <span v-else-if="details.quoteFailed" class="text-error">
              {{ t('autonomi.dialog.quoteFailed', { reason: details.quoteError }) }}
              <v-btn size="x-small" variant="text" icon="mdi-refresh" @click="details.fetchQuote()" />
            </span>
            <span v-else-if="details.quote !== null" class="font-weight-bold">
              {{
                details.quote.costIsUpperBound
                  ? t('autonomi.dialog.costUpTo', { cost: details.quote.costAnt.toFixed(2) })
                  : t('autonomi.dialog.cost', { cost: details.quote.costAnt.toFixed(2) })
              }}
            </span>
          </td>
        </tr>
      </tbody>
    </v-table>

    <v-alert v-if="!walletStore.isConnected" type="info" variant="tonal" density="compact" class="mb-3">
      {{ t('autonomi.wallet.connectPrompt') }}
      <template v-slot:append>
        <v-btn color="autonomi" variant="flat" size="small" @click="walletStore.connect()">
          {{ t('autonomi.wallet.connect') }}
        </v-btn>
      </template>
    </v-alert>

    <v-alert v-if="details.insufficientBalance" type="error" variant="tonal" density="compact" class="mb-3">
      {{ t('autonomi.dialog.insufficientBalance') }}
    </v-alert>
  </div>
</template>

<script setup lang="ts">
import UnfinishedPayment from '@/components/Autonomi/UnfinishedPayment.vue'
import PublishConfirmDialog from '@/components/Dialogs/PublishConfirmDialog.vue'
import { usePublishRunner } from '@/composables'
import { formatTimeMs } from '@/helpers'
import { useAutonomiStore, useDialogStore, useVueTorrentStore } from '@/stores'
import { Torrent } from '@/types/vuetorrent'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue3-toastify'

/** AntTorrent: the Autonomi tab of the torrent detail page. */
const props = defineProps<{ torrent: Torrent; isActive: boolean }>()

const { t } = useI18n()
const autonomiStore = useAutonomiStore()
const dialogStore = useDialogStore()
const vuetorrentStore = useVueTorrentStore()
const runner = usePublishRunner()

const pin = computed(() => autonomiStore.getPin(props.torrent.hash))
const isPublishing = computed(() => pin.value.status === 'uploading')
const canPublish = computed(() => props.torrent.progress >= 1 && ['unpinned', 'interrupted'].includes(pin.value.status))
/** Paid this session but not fully stored: finishing needs no dialog and no payment. */
const canResume = computed(() => pin.value.status === 'interrupted' && autonomiStore.canResume(props.torrent.hash))
/** Part paid, or perhaps paid: publishing afresh could pay twice. */
const isHeld = computed(() => pin.value.status === 'interrupted' && autonomiStore.paymentHold(props.torrent.hash) !== null)

function openPublish() {
  dialogStore.createDialog(PublishConfirmDialog, { hash: props.torrent.hash })
}

async function copyAddress() {
  if (!pin.value.address) return
  try {
    await navigator.clipboard.writeText(pin.value.address)
  } catch {
    toast.error(t('toast.copy.error'))
    return
  }
  toast.success(t('toast.copy.success'))
}
</script>

<template>
  <v-card class="mt-3" variant="flat" color="transparent">
    <v-list density="compact" class="bg-transparent" role="group" tabindex="-1">
      <v-list-item :title="t('autonomi.detail.status')">
        <template v-slot:subtitle>
          <span class="d-inline-flex align-center">
            <v-progress-circular v-if="isPublishing" :aria-label="t('autonomi.badge.publishing')" indeterminate size="12" width="2" class="mr-2" color="autonomi" />
            {{ t(`autonomi.detail.statuses.${pin.status}`) }}
          </span>
        </template>
      </v-list-item>

      <template v-if="pin.address">
        <v-list-item :title="t('autonomi.detail.address')">
          <template v-slot:prepend>
            <v-icon color="autonomi" icon="mdi-earth" />
          </template>
          <!-- Default slot, not subtitle: the subtitle line-clamps, and a
               truncated address is useless to copy by eye. -->
          <div class="text-body-2 wrap-anywhere text-select font-mono text-medium-emphasis">{{ pin.address }}</div>
          <div class="text-caption text-medium-emphasis mt-1">{{ t('autonomi.detail.addressHint') }}</div>
          <template v-slot:append>
            <v-btn :aria-label="t('autonomi.detail.copyAddress')" icon="mdi-content-copy" variant="text" size="small" :title="t('autonomi.detail.copy')" @click="copyAddress" />
          </template>
        </v-list-item>

        <v-list-item v-if="pin.uploadedAt" :title="t('autonomi.detail.publishedAt')" :subtitle="formatTimeMs(pin.uploadedAt.getTime(), vuetorrentStore.dateFormat)" />
        <v-list-item
          v-if="pin.cost !== undefined"
          :title="t('autonomi.detail.costPaid')"
          :subtitle="pin.cost > 0 && pin.cost < 0.01 ? t('autonomi.dialog.costSmall') : t('autonomi.dialog.cost', { cost: pin.cost.toFixed(2) })" />
      </template>
    </v-list>

    <UnfinishedPayment v-if="isHeld" class="mt-2" :hash="torrent.hash" :name="torrent.name" />
    <v-card v-else-if="canPublish" variant="outlined" class="mt-2">
      <v-card-text class="text-medium-emphasis">{{ t('autonomi.detail.publishBody') }}</v-card-text>
      <v-card-actions>
        <v-btn v-if="canResume" color="warning" variant="flat" prepend-icon="mdi-cloud-upload" @click="runner.resume(torrent.hash, torrent.name)">
          {{ t('autonomi.detail.resume') }}
        </v-btn>
        <v-btn v-else color="autonomi" variant="flat" prepend-icon="mdi-earth" @click="openPublish">
          {{ pin.status === 'interrupted' ? t('autonomi.detail.retry') : t('autonomi.menu.publish') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-card>
</template>

<style scoped>
.font-mono {
  font-family: monospace;
}
</style>

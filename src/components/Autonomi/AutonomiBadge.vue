<script setup lang="ts">
import PublishConfirmDialog from '@/components/Dialogs/PublishConfirmDialog.vue'
import { usePublishRunner } from '@/composables'
import { TorrentState } from '@/constants/qbit'
import { useAutonomiStore, useDialogStore } from '@/stores'
import { Torrent } from '@/types/vuetorrent'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

const props = defineProps<{
  torrent: Torrent
  /** Adds an "Autonomi" caption, matching the other fields in list and grid views. */
  labelled?: boolean
}>()

const { t } = useI18n()
const router = useRouter()
const autonomiStore = useAutonomiStore()
const dialogStore = useDialogStore()
const runner = usePublishRunner()

const pin = computed(() => autonomiStore.getPin(props.torrent.hash))
/** An unfinished payment: the detail tab explains it before offering to continue. */
const hold = computed(() => autonomiStore.paymentHold(props.torrent.hash))
const isComplete = computed(() => props.torrent.progress >= 1)
/** The files may not be on disk, so there is nothing safe to offer. */
const isBroken = computed(() => [TorrentState.ERROR, TorrentState.MISSING_FILES].includes(props.torrent.state))
/** Unfinished, never-published torrents show nothing, caption included. */
const hasContent = computed(() => pin.value.status !== 'unpinned' || isComplete.value)

/** Opens the full Publish dialog, attestation and all — never a one-click publish. */
function openPublish() {
  dialogStore.createDialog(PublishConfirmDialog, { hash: props.torrent.hash })
}

function openDetail() {
  router.push({ name: 'torrentDetail', params: { hash: props.torrent.hash, tab: 'autonomi' } })
}
</script>

<template>
  <span v-if="hasContent" class="autonomi-badge" :class="{ 'd-flex flex-column': labelled }" @click.stop @dblclick.stop>
    <span v-if="labelled" class="text-caption text-grey">{{ t('autonomi.column') }}</span>
    <v-chip v-if="pin.status === 'uploading'" size="small" color="autonomi" variant="tonal">
      <v-progress-circular indeterminate size="12" width="2" class="mr-2" />
      {{ t('autonomi.badge.publishing') }}
    </v-chip>

    <v-tooltip v-else-if="pin.status === 'pinned'" location="top" :text="t('autonomi.badge.publishedTooltip')">
      <template v-slot:activator="{ props: tooltipProps }">
        <v-chip v-bind="tooltipProps" size="small" variant="flat" color="autonomi" prepend-icon="mdi-earth" @click="openDetail">
          {{ t('autonomi.badge.published') }}
        </v-chip>
      </template>
    </v-tooltip>

    <v-tooltip v-else-if="pin.status === 'interrupted' && autonomiStore.canResume(torrent.hash)" location="top" :text="t('autonomi.badge.stalledTooltip')">
      <template v-slot:activator="{ props: tooltipProps }">
        <v-chip v-bind="tooltipProps" size="small" color="warning" variant="flat" prepend-icon="mdi-cloud-upload" @click="runner.resume(torrent.hash, torrent.name)">
          {{ t('autonomi.badge.stalled') }}
        </v-chip>
      </template>
    </v-tooltip>

    <v-chip v-else-if="hold" size="small" color="warning" variant="flat" prepend-icon="mdi-wallet" @click="openDetail">
      {{ t(`autonomi.payment.${hold}.badge`) }}
    </v-chip>

    <v-chip v-else-if="pin.status === 'interrupted'" size="small" color="warning" variant="tonal" prepend-icon="mdi-alert" @click="openPublish">
      {{ t('autonomi.badge.interrupted') }}
    </v-chip>

    <template v-else-if="isComplete">
      <span v-if="isBroken" class="text-grey">{{ t('autonomi.badge.unavailable') }}</span>
      <v-chip v-else size="small" color="autonomi" variant="outlined" prepend-icon="mdi-earth" @click="openPublish">
        {{ t('autonomi.badge.publish') }}
      </v-chip>
    </template>
  </span>
</template>

<style scoped>
.autonomi-badge {
  white-space: nowrap;
}
</style>

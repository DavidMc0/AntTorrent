<script setup lang="ts">
import PublishConfirmDialog from '@/components/Dialogs/PublishConfirmDialog.vue'
import { usePublishRunner } from '@/composables'
import { useAutonomiStore, useDialogStore } from '@/stores'
import { Torrent } from '@/types/vuetorrent'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

const props = defineProps<{
  torrent: Torrent
  /** Adds a caption, matching the other fields in list and grid views. */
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
/** Nothing, caption included, until a publish has begun. Publishing starts from the row's menu or the detail tab. */
const hasContent = computed(() => pin.value.status !== 'unpinned')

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
      <v-progress-circular :aria-label="t('autonomi.badge.publishing')" indeterminate size="12" width="2" class="mr-2" />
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

    <v-chip v-else-if="pin.status === 'interrupted'" size="small" color="warning" variant="flat" prepend-icon="mdi-alert" @click="openPublish">
      {{ t('autonomi.badge.interrupted') }}
    </v-chip>
  </span>
</template>

<style scoped>
.autonomi-badge {
  white-space: nowrap;
}
</style>

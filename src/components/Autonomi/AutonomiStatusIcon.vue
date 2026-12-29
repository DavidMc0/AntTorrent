<script setup lang="ts">
import { useAutonomiStore } from '@/stores'
import { Torrent } from '@/types/vuetorrent'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

/** The table's quiet version of `AutonomiBadge`: nothing until a publish has at least begun. */
const props = defineProps<{ torrent: Torrent }>()

const { t } = useI18n()
const router = useRouter()
const autonomiStore = useAutonomiStore()

const status = computed(() => {
  const { hash } = props.torrent
  const pin = autonomiStore.getPin(hash)
  const hold = autonomiStore.paymentHold(hash)

  if (pin.status === 'uploading') return { icon: 'mdi-cloud-upload', color: 'autonomi', text: t('autonomi.badge.publishing') }
  if (pin.status === 'pinned') return { icon: 'mdi-earth', color: 'autonomi', text: t('autonomi.badge.publishedTooltip') }
  if (pin.status === 'interrupted' && autonomiStore.canResume(hash)) return { icon: 'mdi-cloud-alert', color: 'warning', text: t('autonomi.badge.stalled') }
  if (hold) return { icon: 'mdi-wallet', color: 'warning', text: t(`autonomi.payment.${hold}.badge`) }
  if (pin.status === 'interrupted') return { icon: 'mdi-alert', color: 'warning', text: t('autonomi.badge.interrupted') }
  return null
})

/** The detail tab explains an unfinished publish before offering to continue it. */
function openDetail() {
  router.push({ name: 'torrentDetail', params: { hash: props.torrent.hash, tab: 'autonomi' } })
}
</script>

<template>
  <v-tooltip v-if="status" location="top" :text="status.text">
    <template v-slot:activator="{ props: tooltip }">
      <v-icon
        v-bind="tooltip"
        :icon="status.icon"
        :color="status.color"
        :aria-label="status.text"
        size="small"
        @click.stop="openDetail"
        @keydown.enter="openDetail"
        @dblclick.stop />
    </template>
  </v-tooltip>
</template>

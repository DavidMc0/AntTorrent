<script setup lang="ts">
import { formatSpeed } from '@/helpers'
import { useMaindataStore, useVueTorrentStore } from '@/stores'

const maindataStore = useMaindataStore()
const vueTorrentStore = useVueTorrentStore()
</script>

<template>
  <div class="d-flex justify-space-between text-select">
    <span class="text-download">
      <v-icon icon="mdi-arrow-down" size="small" role="img" aria-hidden="false" :aria-label="$t('torrent.properties.download_speed')" />
      {{ formatSpeed(maindataStore.serverState?.dl_info_speed ?? 0, vueTorrentStore.useBitSpeed) }}
    </span>
    <span class="text-upload">
      <v-icon icon="mdi-arrow-up" size="small" role="img" aria-hidden="false" :aria-label="$t('torrent.properties.upload_speed')" />
      {{ formatSpeed(maindataStore.serverState?.up_info_speed ?? 0, vueTorrentStore.useBitSpeed) }}
    </span>
  </div>
</template>

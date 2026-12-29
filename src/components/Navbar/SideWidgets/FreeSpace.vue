<script setup lang="ts">
import { formatData } from '@/helpers'
import { useMaindataStore, useVueTorrentStore } from '@/stores'

const maindataStore = useMaindataStore()
const vueTorrentStore = useVueTorrentStore()
</script>

<template>
  <div class="d-flex justify-space-between text-select">
    <span>{{ $t('navbar.side.stats.free_space') }}</span>
    <span>{{ formatData(maindataStore.serverState?.free_space_on_disk ?? 0, vueTorrentStore.useBinarySize) }}</span>
  </div>
</template>

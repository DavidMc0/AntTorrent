<script setup lang="ts">
import { formatPercent } from '@/helpers'
import { Torrent } from '@/types/vuetorrent'
import { computed } from 'vue'

const props = defineProps<{ torrent: Torrent; titleKey?: string; value: (t: Torrent) => number; color: (T: Torrent) => string }>()

const val = computed(() => props.value(props.torrent))
</script>

<template>
  <div class="d-flex flex-column">
    <div v-if="titleKey" class="text-caption text-grey">
      {{ $t(titleKey) }}
    </div>
    <div class="d-flex align-center flex-gap-column">
      <v-progress-linear :aria-label="$t('torrent.properties.progress')" :model-value="val" :max="1" :height="8" :color="color(torrent)" rounded style="width: 6em" />
      <span class="text-no-wrap">{{ formatPercent(val) }}</span>
    </div>
  </div>
</template>

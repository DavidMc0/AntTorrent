<script setup lang="ts">
import { formatPercent } from '@/helpers'
import { Torrent } from '@/types/vuetorrent'
import { computed } from 'vue'

const props = defineProps<{ torrent: Torrent; value: (t: Torrent) => number; color: (T: Torrent) => string }>()

const val = computed(() => props.value(props.torrent))
</script>

<template>
  <td>
    <div style="width: 12em">
      <v-progress-linear :aria-label="$t('torrent.properties.progress')" :model-value="val" :max="1" :height="6" :color="color(torrent)" rounded />
      <div class="d-flex justify-space-between text-caption">
        <span>{{ formatPercent(val) }}</span>
        <span :title="torrent.stateTooltip">{{ torrent.stateString }}</span>
      </div>
    </div>
  </td>
</template>

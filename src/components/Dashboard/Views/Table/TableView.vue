<script lang="ts" setup>
import AutonomiStatusIcon from '@/components/Autonomi/AutonomiStatusIcon.vue'
import TableTorrent from '@/components/Dashboard/Views/Table/TableTorrent.vue'
import { SortOptions } from '@/constants/qbit'
import { sortOptionOf } from '@/constants/vuetorrent'
import { useDashboardStore, useMaindataStore, useTorrentStore, useVueTorrentStore } from '@/stores'
import { Torrent as TorrentType } from '@/types/vuetorrent'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

defineProps<{
  paginatedTorrents: TorrentType[]
}>()

defineEmits<{
  onCheckboxClick: [torrent: TorrentType]
  onTorrentClick: [e: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }, torrent: TorrentType]
  onTorrentDblClick: [torrent: TorrentType]
  /** Enter on a focused torrent */
  onTorrentOpen: [torrent: TorrentType]
  onTorrentRightClick: [e: MouseEvent, torrent: TorrentType]
  startPress: [e: Touch, torrent: TorrentType]
  endPress: []
}>()

const { t, te } = useI18n()
const dashboardStore = useDashboardStore()
const maindataStore = useMaindataStore()
const torrentStore = useTorrentStore()
const vuetorrentStore = useVueTorrentStore()

const torrentProperties = computed(() => vuetorrentStore.tableProperties.filter(ppt => ppt.active).sort((a, b) => a.order - b.order))

const columns = computed(() => [
  { title: columnTitle('name', 'torrent.properties.name'), sort: SortOptions.NAME },
  ...torrentProperties.value.map(ppt => ({ title: columnTitle(ppt.name, ppt.props.titleKey), sort: sortOptionOf(ppt.name) }))
])

/** The short title if this language has one, otherwise VueTorrent's. */
function columnTitle(name: string, titleKey: string) {
  const short = `autonomi.table.${name}`
  return te(short) ? t(short) : t(titleKey)
}

function sortDirection(option: SortOptions | null) {
  if (option === null || torrentStore.sortOptions.sortBy !== option) return undefined
  return torrentStore.sortOptions.reverseOrder ? 'descending' : 'ascending'
}

function sortBy(option: SortOptions) {
  torrentStore.toggleSort(option)
  // qBittorrent does the sorting, so ask now rather than wait for the next poll.
  maindataStore.updateMaindata()
}

function isTorrentSelected(torrent: TorrentType) {
  return dashboardStore.isTorrentInSelection(torrent.hash)
}

const getTorrentRowColorClass = (torrent: TorrentType) => ['cursor-pointer', isTorrentSelected(torrent) ? `bg-torrent-${torrent.state}-darken-3 selected` : '']
</script>

<template>
  <v-table id="torrentList" class="pa-0" density="compact">
    <thead>
      <tr>
        <th class="px-1" />
        <th v-if="dashboardStore.isSelectionMultiple" />
        <th v-for="column in columns" class="text-left" :aria-sort="sortDirection(column.sort)">
          <button v-if="column.sort" type="button" class="sort-header" @click="sortBy(column.sort)">
            {{ column.title }}
            <v-icon v-if="sortDirection(column.sort)" :icon="sortDirection(column.sort) === 'descending' ? 'mdi-arrow-down-thin' : 'mdi-arrow-up-thin'" size="small" />
          </button>
          <template v-else>{{ column.title }}</template>
        </th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="torrent in paginatedTorrents"
        :class="getTorrentRowColorClass(torrent)"
        v-ripple
        tabindex="0"
        @keydown.enter.self="$emit('onTorrentOpen', torrent)"
        @mousedown.shift.prevent
        @contextmenu="$emit('onTorrentRightClick', $event, torrent)"
        @touchcancel="$emit('endPress')"
        @touchend="$emit('endPress')"
        @touchmove="$emit('endPress')"
        @touchstart="$emit('startPress', $event.touches.item(0)!, torrent)"
        @click="$emit('onTorrentClick', $event, torrent)"
        @dblclick="$emit('onTorrentDblClick', torrent)">
        <td :class="`pa-0 bg-torrent-${torrent.state}`" />
        <td v-if="dashboardStore.isSelectionMultiple">
          <v-checkbox-btn
            :aria-label="t('autonomi.a11y.selectTorrent', { name: torrent.name })"
            :model-value="isTorrentSelected(torrent)"
            :color="`torrent-${torrent.state}`"
            variant="text"
            @click.stop="$emit('onCheckboxClick', torrent)" />
        </td>
        <td class="torrent-name">
          <div class="d-flex align-center flex-gap-column-small">
            <span class="text-truncate text-select" :title="torrent.name">{{ torrent.name }}</span>
            <AutonomiStatusIcon :torrent="torrent" />
          </div>
        </td>
        <TableTorrent :torrent="torrent" />
      </tr>
    </tbody>
  </v-table>
</template>

<style scoped lang="scss">
@use 'vuetify/settings';

#torrentList {
  background-color: unset;

  th,
  :deep(td) {
    white-space: nowrap;
  }

  .sort-header {
    font: inherit;
    cursor: pointer;
  }

  // Takes whatever width the other columns leave, then shortens the name.
  .torrent-name {
    width: 100%;
    min-width: 14em;
    max-width: 0;
  }

  tbody tr:nth-child(odd) {
    background-color: settings.$card-background;
  }

  tbody tr.selected {
    position: relative;

    &:nth-child(odd)::after {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }
  }
}
</style>

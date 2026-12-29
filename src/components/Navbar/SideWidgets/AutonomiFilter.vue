<script lang="ts" setup>
import { useAutonomiStore } from '@/stores'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

/** AntTorrent: the sidebar's Autonomi section, styled after `FilterSelect.vue`. */
const { t } = useI18n()
const autonomiStore = useAutonomiStore()
const { autonomiFilter } = storeToRefs(autonomiStore)

const items = computed(() => [
  { title: t('autonomi.filter.pinned', { count: autonomiStore.pinnedCount }), value: 'pinned' },
  { title: t('autonomi.filter.notPinned', { count: autonomiStore.notPinnedCount }), value: 'notPinned' }
])

function clearFilter() {
  autonomiFilter.value = []
}
</script>

<template>
  <v-list class="pb-0 inherit-fg" role="group" tabindex="-1" :aria-label="t('autonomi.filter.title')">
    <v-list-item class="px-0 pb-3">
      <v-list-item-title class="px-0 text-uppercase ml-1 font-weight-light text-subtitle-2">
        {{ t('autonomi.filter.title') }}
      </v-list-item-title>
      <v-select
        v-model="autonomiFilter"
        :aria-label="t('autonomi.filter.title')"
        :items="items"
        :placeholder="t('autonomi.filter.all')"
        bg-color="secondary"
        class="text-accent pt-1"
        density="compact"
        hide-details
        multiple
        variant="solo">
        <template v-slot:prepend-item>
          <v-list-item :title="$t('common.disable')" @click="clearFilter" />
          <v-divider />
        </template>
        <template v-slot:selection="{ item, index }">
          <span v-if="index === 0 && autonomiFilter.length === 1" class="text-accent">{{ item.props.title }}</span>
          <span v-else-if="index === 0" class="text-accent">{{ t('navbar.side.filters.activeFilter', autonomiFilter.length) }}</span>
        </template>
      </v-select>
    </v-list-item>
  </v-list>
</template>

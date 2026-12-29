<script setup lang="ts">
import { useAutonomiStore, useDashboardStore, useNavbarStore, useVueTorrentStore } from '@/stores'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import AutonomiFilter from './SideWidgets/AutonomiFilter.vue'
import BottomActions from './SideWidgets/BottomActions.vue'
import CurrentSpeed from './SideWidgets/CurrentSpeed.vue'
import FilterSelect from './SideWidgets/FilterSelect.vue'
import FreeSpace from './SideWidgets/FreeSpace.vue'
import SpeedGraph from './SideWidgets/SpeedGraph.vue'
import TransferStats from './SideWidgets/TransferStats.vue'
import ActiveFilters from './TopWidgets/ActiveFilters.vue'
import TopContainer from './TopWidgets/TopContainer.vue'

const router = useRouter()
const autonomiStore = useAutonomiStore()
const dashboardStore = useDashboardStore()
const { isDrawerOpen } = storeToRefs(useNavbarStore())
const { isDrawerRight, showCurrentSpeed, showSpeedGraph, showAlltimeStat, showSessionStat, showFreeSpace } = storeToRefs(useVueTorrentStore())

/** Autonomi stays out of the sidebar until there is a permanent copy to filter by. */
const showAutonomiFilter = computed(() => autonomiStore.pinnedCount > 0 || autonomiStore.autonomiFilter.length > 0)

const toggleDrawer = () => {
  isDrawerOpen.value = !isDrawerOpen.value
}

const goHome = () => {
  router.push({ name: 'dashboard' })
}
</script>

<template>
  <v-navigation-drawer class="ios-padding" v-model="isDrawerOpen" :location="isDrawerRight ? 'right' : 'left'" color="navbar" disable-route-watcher>
    <v-list class="clean-px px-2 pt-0" role="group" tabindex="-1">
      <v-list-item>
        <FilterSelect />
      </v-list-item>

      <v-list-item v-if="showAutonomiFilter">
        <AutonomiFilter />
      </v-list-item>

      <v-list-item density="compact">
        <div class="d-flex justify-center text-accent text-select">
          {{ dashboardStore.torrentCountString }}
        </div>
      </v-list-item>

      <v-list-item v-if="showSpeedGraph">
        <SpeedGraph />
      </v-list-item>

      <v-list-item v-if="showAlltimeStat">
        <TransferStats :session="false" />
      </v-list-item>

      <v-list-item v-if="showSessionStat">
        <TransferStats :session="true" />
      </v-list-item>
    </v-list>
    <template v-slot:append>
      <div v-if="showCurrentSpeed || showFreeSpace" class="px-4 py-2 text-body-2">
        <CurrentSpeed v-if="showCurrentSpeed" />
        <FreeSpace v-if="showFreeSpace" />
      </div>
      <BottomActions />
    </template>
  </v-navigation-drawer>

  <v-app-bar class="ios-padding">
    <v-app-bar-nav-icon :aria-label="$t('autonomi.a11y.toggleSidebar')" :aria-expanded="isDrawerOpen" @click="toggleDrawer" />
    <v-app-bar-title class="title">
      <div class="title-wrapper cursor-pointer" role="link" tabindex="0" aria-label="AntTorrent" @click="goHome" @keydown.enter="goHome">
        <span v-if="$vuetify.display.smAndUp" class="text-accent">Ant</span>
        <span v-if="$vuetify.display.smAndUp">Torrent</span>
      </div>

      <ActiveFilters />
    </v-app-bar-title>

    <TopContainer />
  </v-app-bar>
</template>

<style scoped lang="scss">
.clean-px > * {
  padding-inline-start: 0 !important;
  padding-inline-end: 0 !important;
}
.title {
  margin-inline-start: calc(16px - 0.4em);
}
.title-wrapper {
  display: inline-flex;
  width: min-content;
  padding: 0.4em;
}
</style>

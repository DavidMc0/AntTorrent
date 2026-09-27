<script setup lang="ts">
import { useWalletStore } from '@/stores'
import { useI18n } from 'vue-i18n'

/**
 * Toolbar wallet status. Adapted from ant-ui's `AppHeader.vue` wallet button
 * to VueTorrent's app bar. Phase 5 drives a mock wallet store; Phase 6 swaps
 * `connect()` for the WalletConnect / AppKit modal without changing this.
 */
const { t } = useI18n()
const walletStore = useWalletStore()
</script>

<template>
  <v-divider inset vertical />

  <v-menu v-if="walletStore.isConnected" location="bottom end">
    <template v-slot:activator="{ props }">
      <v-btn v-bind="props" class="mx-1 text-none" color="autonomi" variant="tonal" prepend-icon="mdi-wallet">
        <span class="font-mono">{{ walletStore.shortAddress }}</span>
        <span v-if="walletStore.antBalance !== null && $vuetify.display.mdAndUp" class="ml-2 text-medium-emphasis">
          {{ t('autonomi.wallet.balance', { balance: walletStore.antBalance.toFixed(2) }) }}
        </span>
      </v-btn>
    </template>

    <v-list density="compact">
      <v-list-item :subtitle="t('autonomi.wallet.mockNotice')">
        <v-list-item-title class="font-mono">{{ walletStore.address }}</v-list-item-title>
      </v-list-item>
      <v-list-item v-if="walletStore.antBalance !== null" prepend-icon="mdi-cash">
        {{ t('autonomi.wallet.balance', { balance: walletStore.antBalance.toFixed(2) }) }}
      </v-list-item>
      <v-divider />
      <v-list-item prepend-icon="mdi-logout" :title="t('autonomi.wallet.disconnect')" @click="walletStore.disconnect()" />
    </v-list>
  </v-menu>

  <v-btn v-else class="mx-1 text-none" color="autonomi" variant="outlined" prepend-icon="mdi-wallet-outline" @click="walletStore.connect()">
    {{ t('autonomi.wallet.connect') }}
  </v-btn>
</template>

<style scoped>
.font-mono {
  font-family: monospace;
}
</style>

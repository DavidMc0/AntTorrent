<script setup lang="ts">
import { usePublishRunner } from '@/composables'
import { useAutonomiStore, useWalletStore } from '@/stores'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

/**
 * Explains why a torrent with an unfinished payment can't be published afresh,
 * and offers the safe way on when there is one. Shown in place of the Publish
 * controls; renders nothing for any other torrent.
 */
const props = defineProps<{ hash: string; name: string }>()
const emit = defineEmits<{ continued: [] }>()

const { t } = useI18n()
const autonomiStore = useAutonomiStore()
const runner = usePublishRunner()
const walletStore = useWalletStore()

const isStalled = computed(() => autonomiStore.canResume(props.hash))
/** The rest of a payment needs a wallet, and one that dropped out can only be reconnected from here. */
const needsWallet = computed(() => !walletStore.isConnected)
const hold = computed(() => autonomiStore.paymentHold(props.hash))

function resume() {
  runner.resume(props.hash, props.name)
  emit('continued')
}

function continuePayment() {
  runner.continuePayment(props.hash, props.name)
  emit('continued')
}
</script>

<template>
  <v-alert v-if="isStalled" type="warning" variant="tonal">
    <p class="text-high-emphasis">{{ t('autonomi.badge.stalledTooltip') }}</p>
    <v-btn class="mt-3" color="warning" variant="flat" prepend-icon="mdi-cloud-upload" @click="resume">{{ t('autonomi.detail.resume') }}</v-btn>
  </v-alert>

  <v-alert v-else-if="hold" type="warning" variant="tonal">
    <p class="text-high-emphasis">{{ t(`autonomi.payment.${hold}.body`) }}</p>
    <v-btn v-if="hold !== 'unconfirmable' && needsWallet" class="mt-3 mr-2" color="autonomi" variant="flat" prepend-icon="mdi-wallet-outline" @click="walletStore.connect()">
      {{ t('autonomi.wallet.connect') }}
    </v-btn>
    <v-btn v-if="hold !== 'unconfirmable'" class="mt-3" color="warning" variant="flat" prepend-icon="mdi-wallet" @click="continuePayment">
      {{ t(`autonomi.payment.${hold}.action`) }}
    </v-btn>
  </v-alert>
</template>

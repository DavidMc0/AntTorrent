<script setup lang="ts">
import PinSummary from '@/components/Autonomi/PinSummary.vue'
import UnfinishedPayment from '@/components/Autonomi/UnfinishedPayment.vue'
import { useDialog, usePinDetails, usePublishRunner } from '@/composables'
import { useAutonomiStore, useWalletStore } from '@/stores'
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'

/**
 * Confirms a Publish to Autonomi — the only way AntTorrent stores anything
 * there, and always public. Deliberately single-torrent: there is no bulk
 * Publish anywhere, and there must never be one (safety wall, CLAUDE.md).
 *
 * The ceremony, all of which must be satisfied before Confirm enables:
 *  - a per-item rights attestation, unticked every time the dialog opens;
 *  - on the user's first ever Publish, typing the confirmation word.
 *
 * A torrent with an unfinished payment gets an explanation and a way to finish
 * it instead: publishing it afresh could pay twice.
 */
const props = defineProps<{
  guid: string
  hash: string
}>()

const { isOpened } = useDialog(props.guid)
const { t } = useI18n()
const autonomiStore = useAutonomiStore()
const runner = usePublishRunner()
const walletStore = useWalletStore()

const details = reactive(usePinDetails(props.hash))

const attested = ref(false)
const typed = ref('')
const confirmWord = computed(() => t('autonomi.dialog.publish.typeWord'))
const needsTypedConfirmation = computed(() => !autonomiStore.hasPublished)
const typedOk = computed(() => !needsTypedConfirmation.value || typed.value.trim() === confirmWord.value)

const canConfirm = computed(
  () =>
    !!details.torrent &&
    !details.hasUnfinishedPayment &&
    walletStore.isConnected &&
    details.quote !== null &&
    !details.insufficientBalance &&
    autonomiStore.getPin(props.hash).status !== 'uploading' &&
    attested.value &&
    typedOk.value
)

function submit() {
  const torrent = details.torrent
  if (!canConfirm.value || !torrent) return
  const quote = details.take()
  if (!quote) return

  runner.publish(props.hash, torrent.name, quote)

  close()
}

// Closing without paying releases the prepared publish (and any tar Rust
// built for it). After `submit` the quote has been taken, so this is a no-op.
onBeforeUnmount(() => details.release())

function close() {
  isOpened.value = false
}
</script>

<template>
  <v-dialog v-model="isOpened" max-width="640">
    <v-card>
      <v-card-title class="d-flex align-center">
        <v-icon class="mr-2" color="warning" icon="mdi-earth" />
        {{ t('autonomi.dialog.publish.title') }}
      </v-card-title>

      <v-card-text v-if="details.torrent && details.hasUnfinishedPayment">
        <UnfinishedPayment :hash="hash" :name="details.torrent.name" @continued="close" />
      </v-card-text>

      <v-card-text v-else>
        <PinSummary :details="details" />

        <v-alert type="warning" variant="tonal" density="compact" class="mb-3">
          <p class="mb-2">{{ t('autonomi.dialog.publish.public') }}</p>
          <p>{{ t('autonomi.dialog.publish.permanent') }}</p>
        </v-alert>

        <p class="text-grey text-body-2 mb-2">{{ t('autonomi.dialog.publish.wallet') }}</p>
        <p class="text-grey text-body-2 mb-3">{{ t('autonomi.dialog.multipleApprovals') }}</p>

        <v-checkbox
          v-if="details.torrent"
          v-model="attested"
          density="compact"
          hide-details
          color="warning"
          :label="t('autonomi.dialog.publish.attest', { name: details.torrent.name })" />

        <template v-if="needsTypedConfirmation">
          <p class="text-body-2 mt-4 mb-2">{{ t('autonomi.dialog.publish.typePrompt', { word: confirmWord }) }}</p>
          <v-text-field v-model="typed" density="compact" variant="outlined" autocomplete="off" hide-details :placeholder="confirmWord" />
        </template>
      </v-card-text>

      <v-card-actions>
        <v-spacer />
        <v-btn @click="close">{{ $t('common.cancel') }}</v-btn>
        <v-btn v-if="!details.hasUnfinishedPayment" color="warning" variant="flat" :disabled="!canConfirm" @click="submit">
          {{ t('autonomi.dialog.publish.confirm') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

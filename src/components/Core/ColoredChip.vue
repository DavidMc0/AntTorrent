<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useVueTorrentStore } from '@/stores'
import { computed } from 'vue'
import { getColorFromName, getReadableTextColor } from '@/helpers'
import { useI18n } from 'vue-i18n'

const props = withDefaults(
  defineProps<{
    defaultColor: string
    disabled?: boolean
    disabledValue?: string
    value: string
  }>(),
  {
    disabled: false
  }
)

const { t } = useI18n()
const { enableHashColors, hideColoredChip } = storeToRefs(useVueTorrentStore())

const chipColor = computed(() => (props.disabled || !enableHashColors.value ? props.defaultColor : getColorFromName(props.value)))
const chipValue = computed(() => (props.disabled ? props.disabledValue || t('common.none') : props.value))
const shouldShowColoredChips = computed(() => !hideColoredChip.value)
const textStyle = computed(() =>
  shouldShowColoredChips.value && enableHashColors.value && !props.disabled ? { color: getReadableTextColor(getColorFromName(props.value)) } : undefined
)
</script>

<template>
  <v-chip :color="chipColor" :style="textStyle" :variant="shouldShowColoredChips ? 'flat' : 'text'">
    {{ chipValue }}
  </v-chip>
</template>

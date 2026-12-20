<script setup lang="ts">
import { Copy, Eraser } from "@lucide/vue";
import { applyCall, describeCall, type CallSide } from "#shared/playbook";
import type { PlayInput } from "#shared/game";
const props = defineProps<{ draft: PlayInput; side: CallSide; previous?: PlayInput }>();
const { t } = useMidfieldI18n();
const selected = computed(() => describeCall(props.draft, props.side));
const title = computed(() => selected.value
  ? t("Call leeren")
  : t("Letzten Call übernehmen · {call}", { call: props.previous ? describeCall(props.previous, props.side) : "" }));
</script>

<template>
  <button v-if="selected || previous" type="button" class="button light call-shortcut"
    :aria-label="title" :title="title" @click="applyCall(draft, side, selected ? undefined : previous)">
    <Eraser v-if="selected" :size="17" /><Copy v-else :size="17" />
    {{ t(selected ? "Call leeren" : "Letzter Call") }}
  </button>
</template>

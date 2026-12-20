<script setup lang="ts">
import { applyCall, describeCall, type CallEntry, type CallSide, type Category } from "#shared/playbook";
import { editableInput, type PlayInput } from "#shared/game";
import type { CallTemplate } from "#shared/call-templates";
const props = defineProps<{ draft: PlayInput; side: CallSide; entries: CallEntry[]; templates: CallTemplate[]; original: string }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useMidfieldI18n();
const pending = reactive(editableInput(props.draft));
const original = props.draft.audibleFrom || props.original;
function select(key: Category, value: string, coverage?: string) {
  pending[key] = value;
  if (key === "coverage") pending.coverageType = value ? coverage ?? "" : "";
}
function confirm() {
  props.draft.audibleFrom = original;
  applyCall(props.draft, props.side, pending);
  emit("close");
}
</script>
<template>
  <FieldlineDialog title="Audible" @close="emit('close')">
    <p class="original">{{ t("Ursprünglicher Call") }} · {{ original }}</p>
    <CallPicker :side="side" :entries="entries" :draft="pending" :done-label="t('Audible übernehmen')" @select="select" @done="confirm">
      <template #favorites>
        <div class="audible-actions">
          <VoiceCall :entries="entries" :templates="templates" :side="side" @apply="Object.assign(pending, $event)" />
          <button v-for="item in templates.filter(item => item.side === side)" :key="item.id" type="button" class="button light"
            @click="applyCall(pending, side, item.tags)">{{ item.name }}</button>
        </div>
        <p class="original">{{ describeCall(pending, side) || t("Call auswählen oder nur Audible markieren.") }}</p>
      </template>
      <template #actions>
        <button v-if="draft.audibleFrom" type="button" class="button light" @click="draft.audibleFrom = undefined; emit('close')">{{ t("Markierung entfernen") }}</button>
      </template>
    </CallPicker>
  </FieldlineDialog>
</template>
<style scoped>
.original { margin-block: 10px; font-weight: 650; overflow-wrap: anywhere; }
.audible-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 6px; }
</style>

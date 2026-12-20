<script setup lang="ts">
import { Printer } from "@lucide/vue";
import type { MatchReportData } from "#shared/match-report";

const props = defineProps<{ report: MatchReportData }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useMidfieldI18n();
const names = ref(props.report.demo);
const named = computed(() => props.report.leaders.some((row) => row.home?.name || row.away?.name));
const failed = ref(false);
useHead(() => {
  const { club, date, season } = props.report;
  return { title: ["MIDFIELD", t("Spielbericht"), club.short, club.opponentShort, date || season].join(" - ") };
});
function print() {
  try {
    failed.value = false;
    window.print();
  } catch {
    failed.value = true;
  }
}
</script>

<template>
  <FieldlineDialog class="report-preview" wide :title="t('Spielbericht')" @close="emit('close')">
    <template #actions>
      <button type="button" class="button primary print-action" @click="print">
        <Printer :size="18" /> {{ t("Drucken") }}
      </button>
    </template>
    <div class="paper-options">
      <label v-if="named"><input v-model="names" type="checkbox" />{{ t("Spielernamen anzeigen") }}</label>
      <p v-if="failed" role="alert">{{ t("Drucken ist hier nicht verfügbar. Öffne MIDFIELD im Browser oder wähle den CSV-Export.") }}</p>
      <p v-else>{{ t("Im Druckdialog kannst du den Bericht auch als PDF sichern.") }}</p>
    </div>
    <div class="paper-preview">
      <MatchSheet :report="report" :names="names" />
    </div>
  </FieldlineDialog>
  <!-- A scrollable native dialog is clipped by some print engines. Give the
       printer a normal document flow, independent of the current UI scroll. -->
  <Teleport to="body">
    <div class="midfield-print">
      <MatchSheet :report="report" :names="names" />
    </div>
  </Teleport>
</template>

<style scoped>
.report-preview.fl-dialog.wide { width: min(876px, calc(100vw - 20px)); }
.print-action { margin-left: auto; min-height: 46px; }
.paper-options {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: space-between;
  column-gap: 12px;
  padding-bottom: 12px;
}
.paper-options p { margin: 0; color: var(--muted); font-size: 14px; }
.paper-options label {
  display: flex;
  gap: 8px;
  align-items: center;
  min-height: 44px;
  font-size: 15px;
  font-weight: 650;
}
.paper-options input {
  width: 23px;
  height: 23px;
  margin: 0;
  accent-color: var(--club-primary);
}
.paper-preview {
  background: white;
  padding: clamp(12px, 3.4vw, 42px);
  border: 1px solid var(--line);
  border-radius: 6px;
}
@media (max-width: 470px) {
  .report-preview :deep(.fl-dialog-body h2) { font-size: 23px; }
  .report-preview :deep(.fl-dialog-body > header) { gap: 7px; }
  .print-action { padding-inline: 8px; font-size: 14px; gap: 5px; }
}
</style>

<style>
.midfield-print { display: none; }
@media print {
  @page { size: A4 portrait; margin: 11mm; }
  html:has(.midfield-print), body:has(.midfield-print) {
    display: block;
    overflow: visible !important;
    background: white;
    height: auto;
    margin: 0;
    padding: 0;
  }
  body:has(.midfield-print) > :not(.midfield-print),
  body:has(.midfield-print) dialog,
  body:has(.midfield-print) dialog::backdrop { display: none !important; }
  .midfield-print { display: block; }
}
</style>

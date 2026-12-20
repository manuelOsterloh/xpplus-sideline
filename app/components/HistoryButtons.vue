<script setup lang="ts">
import { RotateCcw, RotateCw } from "@lucide/vue";
const { t } = useMidfieldI18n();
defineProps<{ canUndo: boolean; canRedo: boolean; locked: boolean }>();
const emit = defineEmits<{ undo: []; redo: [] }>();
</script>

<template>
  <div class="history-buttons" :class="{ paired: canRedo }">
    <button class="subtle-button" type="button" :disabled="!canUndo || locked" :aria-label="t('Rückgängig')"
      :title="t('Rückgängig')" @click="emit('undo')">
      <RotateCcw :size="17" /> <span>{{ t("Rückgängig") }}</span>
    </button>
    <button v-if="canRedo" class="subtle-button" type="button" :disabled="locked"
      :aria-label="t('Redo')" :title="t('Redo')" @click="emit('redo')">
      <RotateCw :size="17" /> <span>{{ t("Redo") }}</span>
    </button>
  </div>
</template>

<style scoped>
.history-buttons { display: flex; gap: 6px; flex: none; }
.history-buttons .subtle-button {
  display: inline-flex; gap: 6px; align-items: center; justify-content: center;
  font-size: 14px; min-height: 46px; min-width: 46px; padding: 8px 12px;
  color: var(--ink); background: var(--surface-soft); border: 1px solid var(--line); border-radius: 8px;
}
.history-buttons svg { flex: none; }
@media (max-width: 740px), (min-width: 800px) and (max-width: 1080px) and (max-height: 730px) {
  .capture-header-actions .history-buttons.paired .subtle-button span { display: none; }
  .capture-header-actions .history-buttons.paired .subtle-button svg { width: 20px; height: 20px; }
}
@media (max-width: 380px) {
  .history-buttons.paired .subtle-button { padding-inline: 8px; }
}
</style>

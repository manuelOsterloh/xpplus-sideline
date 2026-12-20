<script setup lang="ts" generic="T extends string">
const props = defineProps<{
  label: string;
  options: ReadonlyArray<readonly [T, string]>;
}>();
const model = defineModel<T>({ required: true });
const { t } = useMidfieldI18n();
</script>
<template>
  <div class="rule-choice" role="group" :aria-label="props.label">
    <span>{{ props.label }}</span>
    <div class="rule-buttons">
      <button
        v-for="[value, text] in options"
        :key="value"
        type="button"
        :aria-pressed="model === value"
        @click="model = value"
      >
        {{ t(text) }}
      </button>
    </div>
  </div>
</template>
<style scoped>
.rule-choice {
  display: grid;
  align-content: start;
  gap: 6px;
}
.rule-choice > span {
  font-size: 0.82rem;
  font-weight: 650;
}
.rule-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.rule-buttons button {
  min-height: 44px;
  min-width: 44px;
  padding: 5px 9px;
  border: 1px solid var(--line);
  border-radius: 6px;
  color: var(--ink);
  background: var(--surface);
}
.rule-buttons button[aria-pressed="true"] {
  background: var(--club-primary);
  color: var(--on-primary);
}
</style>

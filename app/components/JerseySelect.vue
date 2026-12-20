<script setup lang="ts">
import { jerseyExcluded } from "#shared/player-number";
import { Hash } from "@lucide/vue";
const props = defineProps<{
  modelValue?: string;
  players: { number: string; name: string; position?: string; bio?: string }[];
  label: string;
  exclude?: string | string[];
  disabled?: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const { t } = useMidfieldI18n();
const open = ref(false);
const numbers = computed(() => props.players.filter((p) => !jerseyExcluded(p.number, props.exclude))
  .sort((a, b) => Number(a.number) - Number(b.number)));
function choose(number: string) {
  emit("update:modelValue", number);
  open.value = false;
}
</script>

<template>
  <div class="jersey-select">
    <label>
      {{ label }}
      <select :value="modelValue || ''" :disabled="disabled" @change="choose(($event.target as HTMLSelectElement).value)">
        <option value="">{{ t("Offen") }}</option>
        <option v-if="modelValue && !numbers.some(p => p.number === modelValue)" :value="modelValue">#{{ modelValue }}</option>
        <option v-for="player in numbers" :key="player.number" :value="player.number">#{{ player.number }} {{ player.name }}</option>
      </select>
    </label>
    <button type="button" class="enter-number" :disabled="disabled" aria-haspopup="dialog"
      :aria-label="t('Nummer eingeben · {label}', { label })" @click="open = true">
      <Hash :size="20" />
    </button>
    <JerseyPicker v-if="open" :title="label" :number="modelValue" :players="players" :exclude="exclude"
      @close="open = false" @choose="choose" />
  </div>
</template>

<style scoped>
.jersey-select { display: grid; grid-template-columns: minmax(0, 1fr) 48px; gap: 6px; align-items: end; min-width: 0; }
.jersey-select label { display: grid; gap: 6px; min-width: 0; font-size: 14px; font-weight: 650; color: var(--ink); }
.jersey-select select, .jersey-select .enter-number {
  display: block; min-width: 0; width: 100%; min-height: 48px; margin: 0;
  background: var(--surface); color: var(--ink); border: 1px solid var(--line); border-radius: 8px;
  font-size: 16px; padding: 8px;
}
.jersey-select .enter-number { display: grid; place-items: center; background: var(--surface-soft); }
</style>

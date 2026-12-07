<script setup lang="ts">
import { spotLabel } from "#shared/game";
const props = withDefaults(
  defineProps<{
    modelValue?: number;
    label: string;
    min?: number;
    max?: number;
    slider?: boolean;
  }>(),
  { min: 1, max: 99 },
);
const emit = defineEmits<{ "update:modelValue": [spot: number] }>();
const { t } = useMidfieldI18n();
const spot = computed(() => props.modelValue ?? 25);
const atMidfieldSide = ref<"OWN" | "OPP">("OWN");
const side = computed(() =>
  spot.value === 50 ? atMidfieldSide.value : spot.value < 50 ? "OWN" : "OPP",
);
const yards = computed(() => Math.min(spot.value, 100 - spot.value));
const preview = ref<number | null>(null);
function setSide(next: "OWN" | "OPP") {
  atMidfieldSide.value = next;
  emit(
    "update:modelValue",
    Math.max(
      props.min,
      Math.min(props.max, next === "OWN" ? yards.value : 100 - yards.value),
    ),
  );
}
function setYards(value: number) {
  atMidfieldSide.value = side.value;
  emit("update:modelValue", side.value === "OWN" ? value : 100 - value);
}
</script>
<template>
  <div class="ball-spot-input" role="group" :aria-label="label">
    <div class="ball-spot-controls">
      <SituationStepper
        :label="label"
        :model-value="yards"
        :min="side === 'OWN' ? min : 100 - max"
        :max="50"
        @update:model-value="setYards"
      />
      <div class="ball-side" :aria-label="t('Feldhälfte')" role="group">
        <button
          v-for="half in ['OWN', 'OPP'] as const"
          :key="half"
          type="button"
          :aria-pressed="side === half"
          :aria-label="
            t(half === 'OWN' ? 'Eigene Feldhälfte' : 'Gegnerische Feldhälfte')
          "
          @click="setSide(half)"
        >
          {{ half }}
        </button>
      </div>
    </div>
    <label v-if="slider" class="spot-slider">
      <span>OWN</span>
      <input
        type="range"
        :min="min"
        :max="max"
        :value="preview ?? spot"
        :aria-label="t('Ballspot korrigieren')"
        :aria-valuetext="spotLabel(preview ?? spot)"
        @input="preview = Number(($event.target as HTMLInputElement).value)"
        @change="
          emit(
            'update:modelValue',
            Number(($event.target as HTMLInputElement).value),
          );
          preview = null;
        "
      />
      <output>{{ spotLabel(preview ?? spot) }}</output
      ><span>OPP</span>
    </label>
  </div>
</template>
<style scoped>
.ball-spot-controls,
.ball-side,
.spot-slider {
  display: flex;
  align-items: end;
  gap: 6px;
  flex-wrap: wrap;
}
.ball-side button {
  min-height: 44px;
  border-radius: 6px;
  padding: 0 9px;
  border: 1px solid var(--line);
  font: inherit;
  font-size: 0.83rem;
  font-weight: 700;
  color: var(--ink);
  background: var(--surface);
}
.ball-side button[aria-pressed="true"] {
  background: var(--club-primary);
  color: var(--on-primary);
}
.spot-slider {
  align-items: center;
  flex-wrap: nowrap;
  gap: 8px;
  padding: 4px 0;
  font-size: 0.7rem;
  font-weight: 700;
}
.spot-slider input {
  flex: 1;
  min-width: 50px;
  min-height: 42px;
  accent-color: var(--club-primary);
}
.spot-slider output {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
</style>

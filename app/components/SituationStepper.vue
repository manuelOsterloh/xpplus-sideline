<script setup lang="ts">
import { clockLabel } from "#shared/game";
const props = withDefaults(
  defineProps<{
    label: string;
    modelValue: number;
    min: number;
    max: number;
    clock?: boolean;
    increments?: number[];
  }>(),
  { increments: () => [1] },
);
const emit = defineEmits<{ "update:modelValue": [value: number] }>();
const { t } = useMidfieldI18n();
const formatted = computed(() =>
  props.clock ? clockLabel(props.modelValue) : String(props.modelValue),
);
function enter(event: Event) {
  const input = event.target as HTMLInputElement;
  const raw = input.value.trim();
  const match = /^(\d{1,2}):([0-5]\d)$/.exec(raw);
  const value = props.clock
    ? match
      ? Number(match[1]) * 60 + Number(match[2])
      : NaN
    : /^\d+$/.test(raw)
      ? Number(raw)
      : NaN;
  if (Number.isInteger(value) && value >= props.min && value <= props.max) {
    emit("update:modelValue", value);
    return;
  }
  input.setCustomValidity(
    props.clock
      ? t("Uhrzeit als MM:SS eingeben.")
      : t("Gültiger Bereich: {min} bis {max}", {
          min: props.min,
          max: props.max,
        }),
  );
  input.reportValidity();
  input.value = formatted.value;
  input.setCustomValidity("");
}
</script>
<template>
  <fieldset class="situation-stepper">
    <legend>{{ label }}</legend>
    <div>
      <button
        type="button"
        :aria-label="label + ' −1'"
        :disabled="modelValue <= min"
        @click="emit('update:modelValue', modelValue - 1)"
      >
        −1
      </button>
      <input
        :type="clock ? 'text' : 'number'"
        :inputmode="clock ? 'text' : 'numeric'"
        :min="min"
        :max="max"
        :value="formatted"
        :aria-label="label"
        @change="enter"
        @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
      />
      <button
        v-for="step in increments"
        :key="step"
        type="button"
        :aria-label="label + ' +' + step"
        :disabled="modelValue + step > max"
        @click="emit('update:modelValue', modelValue + step)"
      >
        +{{ step }}
      </button>
    </div>
  </fieldset>
</template>
<style scoped>
.situation-stepper {
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
}
legend {
  padding: 0;
  margin-bottom: 5px;
  font-size: 0.82rem;
  font-weight: 700;
}
.situation-stepper div {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}
.situation-stepper button,
.situation-stepper input {
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  min-width: 38px;
  min-height: 44px;
  border-radius: 6px;
  padding: 0 6px;
  font: inherit;
  font-weight: 650;
}
.situation-stepper input {
  width: 4.3em;
  text-align: center;
  font-variant-numeric: tabular-nums;
  appearance: textfield;
}
.situation-stepper input::-webkit-inner-spin-button {
  appearance: none;
}
</style>

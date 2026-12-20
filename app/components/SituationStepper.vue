<script setup lang="ts">
import { clockLabel, parseClockInput } from "#shared/game";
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
  const value = props.clock
    ? parseClockInput(raw)
    : /^-?\d+$/.test(raw)
      ? Number(raw)
      : NaN;
  if (value !== null && Number.isInteger(value) && value >= props.min && value <= props.max) {
    input.value = props.clock ? clockLabel(value) : String(value);
    emit("update:modelValue", value);
    return;
  }
  input.setCustomValidity(
    props.clock
      ? t("Zeit bis {max} eingeben, z. B. 412 für 04:12.", { max: clockLabel(props.max) })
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
        inputmode="numeric"
        enterkeyhint="done"
        :min="min"
        :max="max"
        :value="formatted"
        :aria-label="label"
        @focus="($event.target as HTMLInputElement).select()"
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
  font-size: 14px;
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
  min-width: 44px;
  min-height: 44px;
  border-radius: 6px;
  padding: 0 6px;
  font: inherit;
  font-size: 16px;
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

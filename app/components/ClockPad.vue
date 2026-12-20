<script setup lang="ts">
import { ArrowRight, Delete, Equal } from "@lucide/vue";
import { clockLabel, parseClockInput } from "#shared/game";
const props = defineProps<{ clock: number; elapsed?: number; locked: boolean }>();
const emit = defineEmits<{ close: []; set: [duration: number, save: boolean] }>();
const { t } = useMidfieldI18n();
const digits = ref("");
const display = ref<HTMLElement>();
const clockText = computed(() => {
  if (!digits.value) return props.elapsed == null ? "– – : – –" : clockLabel(props.clock - props.elapsed);
  return digits.value.padStart(4, "0").replace(/^(\d\d)/, "$1:");
});
const end = computed(() => parseClockInput(clockText.value));
const error = computed(() => {
  if (end.value === null) return digits.value ? "Sekunden müssen zwischen 00 und 59 liegen." : "";
  if (end.value > props.clock) return "Endzeit muss vor der aktuellen Uhrzeit liegen.";
  return "";
});
const duration = computed(() => end.value !== null && !error.value ? props.clock - end.value : null);
const previous = computed(() => !digits.value && props.elapsed != null);

function digit(key: string) {
  if (digits.value.length < 4) digits.value += key;
}
function apply(save: boolean) {
  if (duration.value == null || (save && props.locked)) return;
  emit("set", duration.value, save);
}
function keyboard(event: KeyboardEvent) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  if (/^[0-9]$/.test(event.key)) digit(event.key);
  else if (event.key === "Backspace") digits.value = digits.value.slice(0, -1);
  else if (event.key === "Enter" && event.target === display.value) apply(false);
  else return;
  event.preventDefault();
  display.value?.focus({ preventScroll: true });
}
</script>

<template>
  <FieldlineDialog class="clock-pad" :title="t('Uhr nach dem Spielzug')" @close="emit('close')" @keydown="keyboard">
    <div ref="display" class="clock-readout" role="status" tabindex="-1" aria-atomic="true">
      <div>
        <span>{{ clockLabel(clock) }}</span>
        <ArrowRight :size="22" />
        <strong :class="{ previous }">{{ clockText }}</strong>
      </div>
      <span>{{ error ? t(error) : duration == null ? t("Für 04:12 tippe 412.") : t("{seconds} s Spielzeit", { seconds: duration }) }}</span>
    </div>
    <div class="clock-keys">
      <button v-for="i in 9" :key="i" type="button" :disabled="digits.length === 4" @click="digit(String(i))">{{ i }}</button>
      <button type="button" class="unchanged" :aria-label="t('Unverändert')" @click="digits = clockLabel(clock).replace(':', '')">
        <Equal :size="18" /> 0 s
      </button>
      <button type="button" :disabled="digits.length === 4" @click="digit('0')">0</button>
      <button type="button" :aria-label="t('Letzte Ziffer löschen')" :disabled="!digits" @click="digits = digits.slice(0, -1)">
        <Delete :size="24" />
      </button>
    </div>
    <div class="clock-actions">
      <button type="button" class="button light" :disabled="duration == null" @click="apply(false)">{{ t("Zeit setzen") }}</button>
      <button type="button" class="button primary" :disabled="locked || duration == null" @click="apply(true)">
        {{ t("Play speichern") }}
      </button>
    </div>
  </FieldlineDialog>
</template>

<style scoped>
.clock-pad.fl-dialog { width: min(415px, calc(100vw - 24px)); }
.clock-readout {
  display: grid;
  place-items: center;
  min-height: 99px;
  padding: 8px;
  border-radius: 10px;
  text-align: center;
  color: var(--on-primary);
  background: var(--club-primary);
  font-weight: 650;
  font-size: 15px;
}
.clock-readout > div {
  display: flex;
  align-items: center;
  gap: 14px;
  font: 600 26px/1 var(--sport-type);
  font-variant-numeric: tabular-nums;
}
.clock-readout strong { font-size: 46px; }
.clock-readout .previous { text-decoration: underline dotted 2px; text-underline-offset: 3px; }
.clock-keys, .clock-actions {
  display: grid;
  gap: 7px;
  margin-top: 12px;
}
.clock-keys { grid-template-columns: repeat(3, 1fr); }
.clock-keys button {
  min-height: clamp(48px, 8dvh, 68px);
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 5px;
  color: var(--ink);
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 9px;
  font: 700 30px/1 var(--sport-type);
}
.clock-keys button:active { background: var(--surface-soft); }
.clock-keys .unchanged { font-family: inherit; font-size: 18px; }
.clock-actions { grid-template-columns: 1fr 1.25fr; }
.clock-actions .button { min-height: 52px; padding-inline: 5px; font-size: 15px; }
@media (max-height: 520px) and (min-width: 550px) {
  .clock-pad.fl-dialog { width: min(660px, calc(100vw - 24px)); }
  .clock-pad :deep(.fl-dialog-body) { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .clock-pad :deep(header) { grid-column: 1/-1; }
  .clock-keys { grid-column: 2; grid-row: 2 / span 2; margin-top: 0; }
}
</style>

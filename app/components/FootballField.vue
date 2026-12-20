<script setup lang="ts">
import { ArrowLeft, ArrowRight, Check, Minus, Plus } from "@lucide/vue";
import type { FieldDirection } from "#shared/field";
import { spotLabel, type State } from "#shared/game";
const { t } = useMidfieldI18n();
const props = defineProps<{
  state: State;
  team: string;
  opponent: string;
  direction: FieldDirection;
  gain: number;
  interactive: boolean;
  minimum: number;
  maximum: number;
  pending?: boolean;
}>();
const emit = defineEmits<{ spot: [number]; face: [FieldDirection]; close: [] }>();
const first = computed(() => props.state.phase === "scrimmage"
  ? Math.min(100, props.state.ball + props.state.distance) : null);
const limit = (yard: number) => Math.max(props.minimum, Math.min(props.maximum, yard));
const preview = ref<number>();
const committed = computed(() => limit(props.state.ball + (props.interactive ? Number(props.gain) || 0 : 0)));
const end = computed(() => preview.value ?? committed.value);
const yards = computed(() => end.value - props.state.ball);
const signed = computed(() => (yards.value > 0 ? "+" : "") + yards.value);
const label = computed(() => end.value === 100
  ? t("Gegnerische Goalline") : end.value === 0 ? t("Eigene Goalline") : spotLabel(end.value));
const modes = ["fixed", "left", "right"] as const;
function modeLabel(mode: FieldDirection) {
  if (mode === "fixed") return t("Angriff immer nach rechts");
  return t(mode === "left" ? "{team} spielt nach links" : "{team} spielt nach rechts", { team: props.team });
}
function change(spot: number) {
  if (props.interactive) emit("spot", limit(spot));
}
</script>

<template>
  <div class="expanded-field">
    <div class="field-actions">
      <div class="segmented field-direction" role="group" :aria-label="t('Angriffsrichtung')">
        <button v-for="mode in modes" :key="mode" type="button" :class="{ selected: direction === mode }"
          :aria-pressed="direction === mode" :aria-label="modeLabel(mode)" @click="emit('face', mode)">
          <ArrowLeft v-if="mode === 'left'" :size="17" />
          {{ mode === "fixed" ? t("Immer") : team }}
          <ArrowRight v-if="mode !== 'left'" :size="17" />
        </button>
      </div>
      <div v-if="interactive" class="field-distance">
        <button type="button" :aria-label="t('Endpunkt ein Yard zurück')" :disabled="end <= minimum" @click="change(end - 1)">
          <Minus :size="20" />
        </button>
        <output>{{ label }} · {{ signed }} Yds</output>
        <button type="button" :aria-label="t('Endpunkt ein Yard vor')" :disabled="end >= maximum" @click="change(end + 1)">
          <Plus :size="20" />
        </button>
      </div>
      <button type="button" class="button light finish-field" :aria-label="t('Fertig')" @click="emit('close')">
        <Check :size="18" /><span>{{ t("Fertig") }}</span>
      </button>
    </div>
    <FieldTrack :situation="state" :start="state.ball" :end="committed" :team="team" :opponent="opponent" :hashmark="state.hash"
      :first="first" :left="direction === 'left'" :interactive="interactive" :minimum="minimum" :maximum="maximum"
      @preview="preview = $event" @spot="change" />
    <div class="pitch-legend">
      <span>{{ t("Ball auf {spot}", { spot: spotLabel(state.ball) }) }}</span>
      <span v-if="first !== null">{{ first === 100 ? t("Gegnerische Goalline") : t("First Down auf {spot}", { spot: spotLabel(first) }) }}</span>
      <small v-if="direction !== 'fixed'">{{ t(state.overtime ? "Gleiche Richtung für beide Teams in dieser OT." : "Dreht bei Ball- und Seitenwechsel bis zur Pause.") }}</small>
      <small v-else-if="interactive">{{ t(pending ? "Endpunkt wählen und nach dem Speichern bestätigen." : "Endpunkt antippen → Yards übernehmen") }}</small>
    </div>
  </div>
</template>

<style scoped>
.expanded-field { padding-block: 4px 10px; scroll-margin-top: 74px; }
.field-actions, .field-direction, .field-distance, .pitch-legend {
  display: flex;
  align-items: center;
  gap: 8px;
}
.field-actions { justify-content: space-between; flex-wrap: wrap; margin-bottom: 10px; }
.field-direction { gap: 3px; }
.field-direction button, .field-distance button {
  min-width: 46px;
  min-height: 46px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-weight: 700;
}
.field-direction button { padding: 4px 12px; }
.field-direction button:not(.selected) { color: var(--ink); }
.field-distance button {
  color: var(--ink);
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 8px;
}
.field-distance output {
  text-align: center;
  min-width: 154px;
  font: 700 22px/1.1 var(--sport-type);
  font-variant-numeric: tabular-nums;
}
.pitch-legend { flex-wrap: wrap; margin-top: 8px; gap: 6px 16px; font-weight: 650; font-size: 14px; }
.pitch-legend span { display: flex; align-items: center; gap: 6px; }
.pitch-legend span::before { content: ""; display: inline-block; height: 13px; border-left: 3px solid var(--club-primary); }
.pitch-legend span + span::before { border-left: 3px dashed #a57700; }
.pitch-legend small { color: var(--muted); font-size: 13px; margin-left: auto; }
@media (max-width: 760px) {
  .field-direction { order: 2; }
  .field-direction button { padding-inline: 8px; }
  .field-distance { flex: 1; justify-content: space-between; }
  .field-distance output { min-width: 0; }
  .pitch-legend small { margin-left: 0; }
}
@media (max-width: 665px) {
  .field-distance { flex: 1 1 100%; }
  .field-direction { order: 0; flex: 1; }
  .field-direction button { padding-inline: 4px; gap: 2px; flex: 1; font-size: 13px; }
  .field-actions .finish-field { min-width: 46px; padding-inline: 10px; }
  .pitch-legend { font-size: 13px; }
}
@media (max-width: 415px) {
  .field-actions { display: grid; grid-template-columns: minmax(0, 1fr) 46px; }
  .field-distance { grid-column: 1/-1; grid-row: 2; }
  .field-direction { grid-column: 1; grid-row: 1; min-width: 0; }
  .field-actions .finish-field { grid-column: 2; grid-row: 1; }
  .finish-field span { display: none; }
  .field-direction.segmented button { padding-inline: 2px; min-width: 0; font-size: 13px; }
}
</style>

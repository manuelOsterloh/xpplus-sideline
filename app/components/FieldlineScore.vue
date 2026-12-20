<script setup lang="ts">
import { Check, ChevronDown, ChevronRight, ChevronLeft } from "@lucide/vue";
import { fieldX, hashPosition } from "#shared/field";
import { clockLabel, spotLabel, type State } from "#shared/game";
const { t } = useMidfieldI18n();

const props = defineProps<{
  state: State;
  left: boolean;
  pending?: boolean;
  notice?: string;
  endSpot?: number;
  expanded: "field" | "score" | "clock" | "controls" | null;
  club: {
    name: string;
    short: string;
    logo?: string;
    opponent: string;
    opponentShort: string;
  };
}>();
const emit = defineEmits<{
  settings: [section: "club" | "game"];
  situation: [section: "score" | "clock" | "field"];
  spot: [value: number];
}>();
const { position: ball, events: sliderEvents } = useSpotSlider(
  () => props.endSpot ?? props.state.ball, (spot) => emit("spot", spot),
);
const hashHeight = computed(() => hashPosition(props.state.hash, props.left));

const offense = computed(() =>
  props.state.possession === "home"
    ? props.club.short
    : props.club.opponentShort,
);
const period = computed(() =>
  props.state.overtime
    ? `OT${props.state.overtime.round}`
    : `Q${props.state.quarter}`,
);
const time = computed(() => {
  if (props.state.ended) return "FINAL";
  if (props.state.overtime)
    return t("Serie {series}/2", { series: props.state.overtime.series });
  if (props.state.untimed) return t("Ohne Uhr");
  return clockLabel(props.state.clock);
});
const possessionText = computed(() => {
  if (props.state.ended) return t("Spiel beendet");
  if (props.state.phase === "kickoff")
    return t("{team} kickt", { team: offense.value });
  if (props.state.phase === "try") return `${offense.value} · Conversion`;
  return t("{team} am Ball", { team: offense.value });
});

// The game engine measures spots from the team in possession's own goal line.
// The display can be mirrored independently of the stored spot.
const lineToGain = computed(() => {
  const { phase, ended, goalToGo, ball, distance } = props.state;
  if (phase !== "scrimmage" || ended) return null;
  return goalToGo ? 100 : Math.min(100, ball + distance);
});
const marks = Array.from({ length: 101 }, (_, yard) => yard);
function position(yard: number) {
  return 3 + fieldX(yard, props.left) * 0.94;
}
const fieldDescription = computed(() => {
  if (props.state.ended)
    return t("Letzte Feldposition: {spot}", {
      spot: spotLabel(props.state.ball),
    });
  const first = lineToGain.value;
  return [
    t(props.left ? "{team} spielt nach links" : "{team} spielt nach rechts", { team: offense.value }),
    t("Ball auf {spot}", { spot: spotLabel(props.state.ball) }),
    props.pending ? t("Endpunkt {spot}", { spot: spotLabel(ball.value) }) : "",
    first === null
      ? ""
      : first === 100
        ? t("Ziel: gegnerische Goalline")
        : t("First Down auf {spot}", { spot: spotLabel(first) }),
  ]
    .filter(Boolean)
    .join(". ");
});
</script>
<template>
  <section class="fl-score" :aria-label="t('Spielstand')">
    <div class="fl-match">
      <div class="fl-matchup">
        <img v-if="club.logo" :src="club.logo" alt="" />
        <span v-show="!notice">{{ t("{home} gegen {away}", { home: club.name, away: club.opponent }) }}</span>
        <span class="fl-confirm" role="status" aria-atomic="true">
          <template v-if="notice">
            <Check aria-hidden="true" :size="16" /><span>{{ notice }}</span>
          </template>
        </span>
      </div>
      <div class="fl-points">
        <button
          class="fl-team"
          :aria-label="t('{club} · Club bearbeiten', { club: club.name })"
          @click="emit('settings', 'club')"
        >
          {{ club.short }}
        </button>
        <button
          class="fl-value" :disabled="pending || state.ended"
          :aria-label="t('Heimspielstand bearbeiten')"
          :aria-expanded="expanded === 'score'"
          :aria-controls="expanded ? 'inline-situation' : undefined"
          @click="emit('situation', 'score')"
        >
          {{ state.home }}
        </button>
        <span class="fl-colon" aria-hidden="true">:</span>
        <button
          class="fl-value" :disabled="pending || state.ended"
          :aria-label="t('Gastspielstand bearbeiten')"
          :aria-expanded="expanded === 'score'"
          :aria-controls="expanded ? 'inline-situation' : undefined"
          @click="emit('situation', 'score')"
        >
          {{ state.away }}
        </button>
        <button
          class="fl-team"
          :aria-label="t('{club} · Gegner bearbeiten', { club: club.opponent })"
          @click="emit('settings', 'game')"
        >
          {{ club.opponentShort }}
        </button>
      </div>
      <div class="fl-status">
        <button
          class="fl-clock" :disabled="pending || state.ended"
          :aria-expanded="expanded === 'clock'"
          :aria-controls="expanded ? 'inline-situation' : undefined"
          @click="emit('situation', 'clock')"
        >
          <span>{{ period }}</span> <span aria-hidden="true">·</span> <span>{{ time }}</span>
          <ChevronDown v-if="!state.ended" :size="14" />
        </button>
        <button class="fl-possession" type="button" :disabled="pending || state.ended"
          :aria-expanded="expanded === 'field'" :aria-controls="expanded ? 'inline-situation' : undefined"
          @click="emit('situation', 'field')">
          {{ possessionText }} <ChevronDown v-if="!state.ended" :size="14" />
        </button>
      </div>
    </div>
    <div class="fl-pitch" role="group" :aria-label="fieldDescription">
      <span class="fl-pitch-label" aria-hidden="true">{{
        t(pending ? "Endpunkt {spot}" : "Ball auf {spot}", { spot: spotLabel(ball) })
      }}</span>
      <span
        v-for="yard in marks"
        :key="yard"
        class="fl-mark"
        :class="{ 'fl-major': yard % 10 === 0 }"
        :style="{ left: position(yard) + '%' }"
        aria-hidden="true"
      >
        <span v-if="yard % 10 === 0" class="fl-number">{{
          Math.min(yard, 100 - yard) || "G"
        }}</span>
      </span>
      <div
        v-if="lineToGain !== null"
        class="fl-gain"
        :style="{ left: position(lineToGain) + '%' }"
        aria-hidden="true"
      ></div>
      <div v-if="pending && ball !== state.ball" class="fl-path" aria-hidden="true"
        :style="{ left: Math.min(position(ball), position(state.ball)) + '%',
          width: Math.abs(ball - state.ball) * .94 + '%', top: hashHeight }"></div>
      <div
        class="fl-ball"
        :style="{ left: position(ball) + '%', '--hash-top': hashHeight }"
        aria-hidden="true"
      >
        <span><ChevronLeft v-if="left" :size="20" :stroke-width="4" /><ChevronRight v-else :size="20" :stroke-width="4" /></span>
      </div>
      <input
        v-if="!state.ended"
        class="field-position-slider"
        :dir="left ? 'rtl' : 'ltr'"
        type="range"
        min="1"
        max="99"
        :value="ball"
        :aria-label="t(pending ? 'Endpunkt verschieben' : 'Feldposition verschieben')"
        :aria-valuetext="spotLabel(ball)"
        v-on="sliderEvents"
      />
    </div>
  </section>
</template>
<style scoped>
.fl-score {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.04fr);
  overflow: hidden;
  border-radius: 14px;
  background: var(--club-primary);
  color: var(--on-primary);
  isolation: isolate;
}
.fl-match {
  min-width: 0;
  padding: 6px 18px 2px;
}
.fl-matchup,
.fl-pitch-label {
  font:
    700 11px/1.2 "DM Sans",
    sans-serif;
  text-transform: uppercase;
  letter-spacing: 0.105em;
}
.fl-matchup {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 19px;
}
.fl-matchup img {
  width: 22px;
  height: 22px;
  object-fit: contain;
  flex: none;
}
.fl-matchup span {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.fl-matchup .fl-confirm {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  letter-spacing: 0;
  font-size: 13px;
  text-transform: none;
}
.fl-matchup .fl-confirm:empty { position: absolute; }
.fl-confirm svg {
  background: var(--club-secondary);
  color: var(--on-secondary);
  border-radius: 50%;
  flex: none;
  padding: 1px;
  stroke-width: 3px;
}
.fl-score button {
  border: 0;
  background: transparent;
  color: inherit;
  border-radius: 5px;
  min-height: 44px;
  padding: 0;
}
.fl-score button:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: -2px;
}
@media (hover: hover) {
  .fl-score button:hover {
    background: color-mix(in srgb, currentColor 12%, transparent);
  }
}
.fl-points {
  display: flex;
  align-items: center;
  gap: 6px;
  width: max-content;
  max-width: 100%;
  font-family: "Barlow Condensed", sans-serif;
  font-weight: 700;
}
.fl-score .fl-team {
  min-width: 44px;
  font: inherit;
  font-size: clamp(21px, 2.9vw, 32px);
  white-space: nowrap;
}
.fl-score .fl-value {
  min-width: 44px;
  font: inherit;
  font-size: clamp(38px, 4.5vw, 50px);
  line-height: 1;
  font-variant-numeric: tabular-nums;
}
.fl-colon {
  font-size: 32px;
}
.fl-status,
.fl-clock,
.fl-possession {
  display: flex;
  align-items: center;
}
.fl-status {
  flex-wrap: wrap;
  gap: 0 9px;
  font-size: 13px;
  font-weight: 700;
}
.fl-score .fl-clock {
  font: inherit;
  gap: 5px;
}
.fl-clock span[aria-hidden] {
  opacity: 0.7;
}
.fl-score .fl-possession {
  gap: 4px;
  font: inherit;
}
.fl-status::before {
  content: "";
  height: 16px;
  width: 1px;
  background: currentColor;
  opacity: .6;
  order: 1;
}
.fl-possession { order: 2; }
.fl-score button:disabled {
  opacity: 1;
  cursor: default;
}
.fl-pitch {
  --five-yards: 4.7%;
  position: relative;
  min-width: 0;
  overflow: hidden;
  border-inline-start: 1px solid
    color-mix(in srgb, var(--on-primary) 35%, transparent);
  background: color-mix(in srgb, var(--club-primary) 91%, var(--on-primary));
}
.fl-pitch::before {
  content: "";
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(
    to right,
    transparent 0 var(--five-yards),
    color-mix(in srgb, var(--on-primary) 4%, transparent) var(--five-yards)
      calc(var(--five-yards) * 2)
  );
}
.fl-pitch-label {
  pointer-events: none;
  position: absolute;
  left: 14px;
  top: 7px;
  z-index: 1;
  text-shadow: 0 1px var(--club-primary);
}
.fl-mark {
  position: absolute;
  inset-block: 0;
  width: 1px;
}
.fl-mark::before,
.fl-mark::after {
  content: "";
  position: absolute;
  width: 1px;
  height: 6px;
  background: currentColor;
  opacity: 0.48;
}
.fl-mark::before {
  top: 37.5%;
  transform: translateY(-50%);
}
.fl-mark::after {
  bottom: 37.5%;
  transform: translateY(50%);
}
.fl-major {
  background: color-mix(in srgb, var(--on-primary) 36%, transparent);
}
.fl-number {
  position: absolute;
  bottom: 4px;
  left: 50%;
  transform: translateX(-50%);
  font:
    700 22px/1.1 "Barlow Condensed",
    sans-serif;
}
.fl-gain,
.fl-ball {
  position: absolute;
  inset-block: 0;
}
.fl-gain {
  border-left: 3px dashed #ffd36a;
  filter: drop-shadow(0 0 1px #29280d);
}
.fl-path {
  position: absolute;
  height: 7px;
  transform: translateY(-50%);
  background: var(--club-secondary);
  box-shadow: 0 0 0 1px var(--on-primary);
  border-radius: 6px;
}
.fl-ball {
  border-left: 2px solid var(--on-primary);
}
.fl-ball span {
  position: absolute;
  top: var(--hash-top);
  left: -1px;
  transform: translate(-50%, -50%);
  width: 26px;
  height: 26px;
  display: grid;
  place-items: center;
  border: 2px solid var(--club-primary);
  border-radius: 50%;
  background: var(--club-secondary);
  color: var(--on-secondary);
  box-shadow: 0 0 0 1px var(--on-primary);
}
.field-position-slider {
  position: absolute;
  inset: 0 3%;
  width: 94%;
  height: 100%;
  margin: 0;
  padding: 0;
  border: 0;
  appearance: none;
  opacity: 0;
  cursor: ew-resize;
  touch-action: pan-y;
}
/* The invisible thumb centers at the first and last playable yard lines. */
.field-position-slider::-webkit-slider-thumb {
  appearance: none;
  width: 2%;
  height: 44px;
}
.field-position-slider::-moz-range-thumb {
  width: 2%;
  height: 44px;
  border: 0;
}
.fl-pitch:focus-within {
  outline: 3px solid var(--on-primary);
  outline-offset: -4px;
}
@media (max-width: 680px) {
  .fl-score {
    grid-template-columns: minmax(0, 1.14fr) minmax(0, 1fr);
    border-radius: 10px;
  }
  .fl-match {
    padding: 7px 8px 4px;
  }
  .fl-score .fl-value {
    font-size: 36px;
  }
  .fl-points {
    gap: 2px;
  }
  .fl-status {
    font-size: 12px;
  }
}
@media (max-width: 540px) {
  .fl-score {
    grid-template-columns: 1fr;
  }
  .fl-match {
    padding: 8px 12px 0;
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: 1px 8px;
  }
  .fl-matchup {
    grid-column: 1/-1;
    font-size: 10px;
  }
  .fl-points {
    gap: 0;
  }
  .fl-status {
    justify-content: flex-end;
    gap: 0;
    flex-direction: column;
    align-items: flex-end;
  }
  .fl-status::before { display: none; }
  .fl-score .fl-possession {
    padding: 0 0 4px;
    border: 0;
    font-size: 11px;
  }
  .fl-pitch {
    min-height: 57px;
    border: 0;
    border-top: 1px solid color-mix(in srgb, var(--on-primary) 30%, transparent);
  }
  .fl-pitch-label {
    left: 7px;
    top: 3px;
    font-size: 9px;
  }
  .fl-number {
    font-size: 14px;
    bottom: 0;
  }
}
@media (max-width: 370px) {
  .fl-status {
    grid-column: 1/-1;
    flex-direction: row;
    justify-content: flex-start;
    align-items: center;
    gap: 10px;
  }
  .fl-score .fl-possession {
    padding: 0;
  }
}
@media (min-width: 800px) and (max-height: 730px) {
  .fl-score { grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); }
  .fl-match {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    padding: 2px 12px;
    gap: 0 8px;
  }
  .fl-matchup { align-self: end; min-width: 0; font-size: 10px; }
  .fl-points { align-self: start; gap: 2px; }
  .fl-status {
    grid-column: 2;
    grid-row: 1 / 3;
    flex-direction: column;
    align-items: flex-end;
  }
  .fl-status::before { display: none; }
  .fl-score .fl-team { font-size: clamp(20px, 2.45vw, 29px); }
  .fl-score .fl-value { font-size: clamp(32px, 4vw, 43px); }
}
@media (min-width: 371px) and (max-width: 540px) {
  .fl-match {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 1px 5px;
    padding: 4px 8px 0;
  }
  .fl-score .fl-team { font-size: 19px; }
  .fl-score .fl-value { font-size: 33px; }
  .fl-status {
    flex-direction: row;
    align-items: center;
    gap: 4px;
    flex-wrap: nowrap;
  }
  .fl-score .fl-clock, .fl-score .fl-possession {
    flex-direction: column;
    justify-content: center;
    min-width: 44px;
    gap: 0;
    padding: 0;
    max-width: 64px;
    font-size: 12px;
    text-wrap: balance;
  }
  .fl-clock span[aria-hidden], .fl-status svg { display: none; }
  .fl-score .fl-possession { border-left: 1px solid color-mix(in srgb, currentColor 28%, transparent); border-radius: 0; padding-left: 4px; }
}
@media (max-width: 540px) and (max-height: 900px) {
  .fl-pitch { min-height: 46px; }
  .fl-pitch-label { display: none; }
}
</style>

<script setup lang="ts">
import { Timer, Square, ArrowRight, Clock3, ChevronUp } from "@lucide/vue";
import { clockLabel, type PlayInput } from "#shared/game";
const { t } = useMidfieldI18n();
const props = defineProps<{
  draft: PlayInput;
  preview: string;
  summary: string;
  canAudible: boolean;
  current: string;
  showTimer: boolean;
  endClock: boolean;
  clock: number;
  untimed: boolean;
  ended: boolean;
  locked: boolean;
  error: string;
}>();
const emit = defineEmits<{ save: []; audible: [] }>();
const expanded = ref(false);
watch(() => props.locked, () => { expanded.value = false; });
const padOpen = ref(false);
const recorded = computed(() => !props.draft.timeEstimated && (props.draft.elapsed > 0 || props.draft.elapsedRecorded)
  ? props.draft.elapsed : undefined);
function setEndClock(duration: number, save: boolean) {
  padOpen.value = false;
  props.draft.elapsed = duration;
  props.draft.elapsedRecorded = true;
  props.draft.timeEstimated = false;
  if (save) emit("save");
}

const started = ref<number | null>(null);
const running = computed(() => started.value !== null);
const seconds = ref(0);
let ticker: ReturnType<typeof setInterval> | undefined;
let press: { pointerId: number; wasRunning: boolean } | null = null;
const disabled = computed(() => props.untimed || props.ended || !props.clock || !props.showTimer);
function elapsed() {
  if (started.value === null) return 0;
  return Math.min(props.clock, Math.round((performance.now() - started.value) / 1000));
}
function start() {
  if (running.value || disabled.value) return;
  started.value = performance.now();
  seconds.value = 0;
  ticker = setInterval(() => {
    seconds.value = elapsed();
    if (seconds.value >= props.clock) stop(true);
  }, 200);
}
function stop(commit: boolean) {
  press = null;
  if (!running.value) return;
  clearInterval(ticker);
  if (commit && !disabled.value) {
    props.draft.elapsed = Math.max(1, elapsed());
    props.draft.elapsedRecorded = true;
    props.draft.timeEstimated = true;
  }
  started.value = null;
}
// Tap to start and tap again to stop, or hold from snap to whistle.
// Keep the original timestamp in both modes, even if a frame is delayed.
function startPointer(event: PointerEvent) {
  if (event.button !== 0 || !event.isPrimary || press) return;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  press = { pointerId: event.pointerId, wasRunning: running.value };
  start();
}
function endPointer(event: PointerEvent) {
  if (press?.pointerId !== event.pointerId || started.value === null) return;
  const commit = press.wasRunning || performance.now() - started.value >= 400;
  press = null;
  if (commit) stop(true);
}
function cancelPointer(event: PointerEvent) {
  if (press?.pointerId !== event.pointerId) return;
  if (!press.wasRunning) stop(false);
  press = null;
}
function keyboardClick(event: MouseEvent) {
  // Native keyboard and accessibility activation have no pointer presses.
  if (!event.detail) running.value ? stop(true) : start();
}
function save() {
  stop(true);
  emit("save");
}
function hide() { stop(false); }
function checkVisibility() { if (document.hidden) hide(); }
watch([disabled, () => props.clock, () => props.endClock, () => props.draft.elapsed], () => {
  padOpen.value = false;
  hide();
});
onMounted(() => {
  document.addEventListener("visibilitychange", checkVisibility);
  window.addEventListener("pagehide", hide);
});
onBeforeUnmount(() => {
  hide();
  document.removeEventListener("visibilitychange", checkVisibility);
  window.removeEventListener("pagehide", hide);
});
</script>

<template>
  <section class="play-action-bar" :class="{ 'without-timer': !showTimer || untimed }" :aria-label="t('Spielzug abschließen')">
    <p v-if="error" role="alert" class="action-error">{{ t(error) }}</p>
    <button class="play-check" type="button" :aria-expanded="expanded" @click="expanded = !expanded">
      <span>{{ summary }}</span><ChevronUp :size="16" />
    </button>
    <div class="next-snap">
      <strong>{{ current }}</strong>
      <ArrowRight :size="18" />
      <div class="situation-values"><small>{{ t("Danach") }}</small><span aria-live="polite">{{ preview }}</span></div>
    </div>
    <label class="bar-note">
      <span>{{ t("Spielzugnotiz") }}</span>
      <input
        v-model="draft.note"
        maxlength="200"
        :placeholder="t('Notiz')"
      />
    </label>
    <button
      v-if="showTimer && !untimed && endClock" type="button" class="time-play clock-entry"
      aria-haspopup="dialog" :aria-expanded="padOpen" :disabled="disabled"
      :aria-label="t('Uhr nach dem Spielzug') + (recorded === undefined ? '' : ' · ' + clockLabel(clock - recorded))"
      @click="padOpen = true"
    >
      <Clock3 :size="18" />
      <span>{{ t("Endzeit") }}</span>
      <b>{{ recorded === undefined ? "–:–" : clockLabel(clock - recorded) }}</b>
    </button>
    <button
      v-else-if="showTimer && !untimed"
      class="time-play"
      type="button"
      :class="{ timing: running }"
      :disabled="disabled"
      :aria-pressed="running"
      :aria-label="t(running ? 'Playdauer stoppen' : 'Playdauer starten · tippen oder halten')"
      @pointerdown.prevent="startPointer"
      @pointerup="endPointer"
      @pointercancel="cancelPointer"
      @lostpointercapture="cancelPointer"
      @click="keyboardClick"
      @keydown.enter="($event.repeat && $event.preventDefault())"
    >
      <Square v-if="running" :size="16" fill="currentColor" />
      <Timer v-else :size="18" />
      <span>{{ t(running ? "Stopp" : "Start") }}</span>
      <b>{{ running ? seconds : draft.elapsed }} s</b>
    </button>
    <div class="save-controls">
    <button v-if="canAudible" class="audible-button" type="button" aria-haspopup="dialog"
      :aria-pressed="!!draft.audibleFrom" :disabled="ended || locked" @click="emit('audible')">Audible</button>
    <button
      class="save-play-action"
      :disabled="ended || locked"
      @click="save"
    >
      {{ t("Speichern") }} <ArrowRight :size="17" />
    </button>
    </div>
    <ClockPad v-if="padOpen" :clock="clock" :elapsed="recorded" :locked="locked || ended"
      @close="padOpen = false" @set="setEndClock" />
  </section>
</template>

<style scoped>
.play-action-bar {
  position: fixed;
  inset-inline: max(12px, calc((100% - 1184px) / 2));
  bottom: max(6px, env(safe-area-inset-bottom));
  z-index: 20;
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(120px, 1fr) auto auto;
  align-items: center;
  gap: 5px 10px;
  padding: 5px 12px 8px;
  background: var(--club-primary);
  color: var(--on-primary);
  border: 1px solid color-mix(in srgb, currentColor 25%, transparent);
  border-radius: 12px;
  box-shadow: 0 3px 14px #0003;
}
.play-action-bar.without-timer { grid-template-columns: minmax(0, 1fr) minmax(120px, 1fr) auto; }
.next-snap {
  display: flex;
  align-items: center;
  gap: 10px;
}
.next-snap svg {
  flex: none;
}
.bar-note {
  display: grid;
  gap: 3px;
  min-width: 0;
}
.next-snap small,
.bar-note span {
  font-size: 11px;
  font-weight: 700;
}
.next-snap strong {
  font: 700 clamp(21px, 2.7vw, 30px) / 1 var(--sport-type);
  white-space: nowrap;
}
.situation-values { display: grid; gap: 3px; }
.situation-values span { font-size: 14px; font-weight: 650; }
.bar-note input {
  width: 100%;
  min-width: 0;
  height: 44px;
  font-size: 16px;
  border: 1px solid var(--line);
  border-radius: 6px;
  padding-inline: 8px;
  color: var(--ink);
  background: var(--surface);
}
.time-play,
.save-play-action {
  min-height: 52px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 7px 12px;
  font-weight: 700;
  border-radius: 7px;
}
.time-play {
  border: 1px solid currentColor;
  color: inherit;
  background: transparent;
  touch-action: none;
  user-select: none;
  -webkit-touch-callout: none;
}
.time-play span { min-width: 46px; }
.clock-entry b { min-width: 5ch; }
.time-play.timing {
  background: var(--surface);
  color: var(--ink);
}
.time-play b {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.save-play-action {
  min-width: clamp(136px, 15vw, 186px);
  font-size: 17px;
  color: var(--on-secondary);
  background: var(--club-secondary);
}
.action-error {
  grid-column: 1/-1;
  margin: 0;
  font-weight: 700;
}
@media (max-width: 940px) {
  .time-play span { display: none; }
  .next-snap { gap: 6px; }
  .situation-values span { font-size: 13px; }
}
@media (max-width: 899px) {
  .play-action-bar {
    bottom: calc(76px + env(safe-area-inset-bottom));
    gap: 8px;
  }
}
@media (max-width: 650px) {
  .play-action-bar {
    grid-template-columns: minmax(0, 1fr) auto auto;
    inset-inline: 6px;
    gap: 5px 8px;
    padding: 7px 10px;
  }
  .play-action-bar.without-timer { grid-template-columns: minmax(0, 1fr) auto; }
  .next-snap {
    grid-column: 1/-1;
    display: flex;
    align-items: baseline;
    gap: 6px;
  }
  .next-snap strong {
    font-size: 20px;
  }
  .time-play span,
  .save-play-action svg {
    display: none;
  }
  .time-play,
  .save-play-action {
    min-width: 0;
    min-height: 46px;
    padding-inline: 9px;
    font-size: 15px;
  }
  .bar-note span {
    position: absolute;
    clip-path: inset(50%);
  }
  .next-snap { align-items: center; }
  .situation-values { display: flex; align-items: baseline; gap: 6px; }
  .situation-values span { font-size: 12px; font-weight: 650; }
  .bar-note input {
    height: 44px;
    font-size: 16px;
  }
}
@media (max-width: 640px) {
  .play-action-bar { bottom: calc(70px + env(safe-area-inset-bottom)); }
}
@media (min-width: 681px) and (max-height: 730px) {
  .play-action-bar {
    bottom: max(5px, env(safe-area-inset-bottom));
    padding-block: 6px;
  }
  .bar-note span { position: absolute; clip-path: inset(50%); }
  .time-play, .save-play-action { min-height: 48px; }
}
.save-controls { display: flex; gap: 7px; }
.audible-button { color: inherit; background: transparent; padding-inline: 12px; border: 1px solid currentColor; border-radius: 7px; min-height: 44px; font-weight: 700; }
.audible-button[aria-pressed=true] { color: var(--ink); background: var(--surface); }
.play-check { grid-column: 1/-1; display: flex; align-items: center; gap: 8px; min-width: 0; padding: 2px 0 5px; background: transparent; color: inherit; font-size: 14px; font-weight: 650; text-align: left; border-bottom: 1px solid color-mix(in srgb, currentColor 28%, transparent); }
.play-check svg { margin-inline-start: auto; }
.play-check[aria-expanded=true] svg { transform: rotate(180deg); }
.play-check span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.play-check[aria-expanded=true] span { white-space: normal; overflow-wrap: anywhere; max-height: 25dvh; overflow-y: auto; }
@media (max-width: 940px) {
  .save-play-action { min-width: 0; }
  .save-controls { gap: 5px; }
  .audible-button { padding-inline: 8px; font-size: 14px; }
}
@media (max-width: 740px) {
  .play-action-bar { grid-template-columns: minmax(0, 1fr) auto auto; }
  .play-action-bar.without-timer { grid-template-columns: minmax(0, 1fr) auto; }
  .next-snap { grid-column: 1/-1; }
  .situation-values { display: flex; align-items: baseline; gap: 6px; }
}
@media (max-width: 390px) {
  .play-action-bar { column-gap: 4px; padding-inline: 6px; }
  .save-controls button, .time-play { padding-inline: 6px; font-size: 13px; }
}
</style>

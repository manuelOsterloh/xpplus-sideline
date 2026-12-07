<script setup lang="ts">
import { Timer, ArrowRight } from "@lucide/vue";
import type { PlayInput } from "#shared/game";
const { t } = useMidfieldI18n();
const props = defineProps<{
  draft: PlayInput;
  preview: string;
  clock: number;
  untimed: boolean;
  ended: boolean;
  error: string;
}>();
const emit = defineEmits<{ save: [] }>();
const started = ref<number | null>(null);
const seconds = ref(0);
let ticker: ReturnType<typeof setInterval> | undefined;
function start() {
  if (started.value !== null || props.untimed || props.ended) return;
  started.value = performance.now();
  seconds.value = 0;
  ticker = setInterval(() => {
    seconds.value = Math.min(
      props.clock,
      Math.round((performance.now() - started.value!) / 1000),
    );
  }, 100);
}
function stop(commit: boolean) {
  if (started.value === null) return;
  if (commit) {
    props.draft.elapsed = Math.min(
      props.clock,
      Math.max(1, Math.round((performance.now() - started.value) / 1000)),
    );
    props.draft.timeEstimated = true;
  }
  clearInterval(ticker);
  started.value = null;
}
function startPointer(event: PointerEvent) {
  if (event.button !== 0 || !event.isPrimary) return;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  start();
}
watch(
  () => [props.untimed, props.ended, props.clock],
  () => stop(false),
);
onBeforeUnmount(() => stop(false));
</script>

<template>
  <section class="play-action-bar" :aria-label="t('Spielzug abschließen')">
    <p v-if="error" role="alert" class="action-error">{{ t(error) }}</p>
    <div class="next-snap">
      <small>{{ t("Danach") }}</small>
      <strong>{{ preview }}</strong>
    </div>
    <label class="bar-note">
      <span>{{ t("Spielzugnotiz") }}</span>
      <input
        v-model="draft.note"
        maxlength="200"
        :placeholder="t('Notiz hinzufügen')"
      />
    </label>
    <button
      class="time-play"
      :class="{ timing: started !== null }"
      :disabled="ended || untimed || !clock"
      :aria-label="t('Playdauer halten')"
      @pointerdown.prevent="startPointer"
      @pointerup="stop(true)"
      @pointercancel="stop(false)"
      @lostpointercapture="stop(false)"
      @blur="stop(false)"
      @keydown.space.prevent="start"
      @keyup.space.prevent="stop(true)"
      @keydown.enter.prevent="start"
      @keyup.enter.prevent="stop(true)"
    >
      <Timer :size="18" />
      <span>{{ t("Playdauer halten") }}</span>
      <b>{{ started !== null ? seconds : draft.elapsed }} s</b>
    </button>
    <button
      class="save-play-action"
      :disabled="ended || started !== null"
      @click="emit('save')"
    >
      {{ t("Speichern") }} <ArrowRight :size="17" />
    </button>
  </section>
</template>

<style scoped>
.play-action-bar {
  position: fixed;
  inset-inline: max(12px, calc((100% - 1184px) / 2));
  bottom: max(6px, env(safe-area-inset-bottom));
  z-index: 20;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(120px, 1fr) auto auto;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  background: var(--club-primary);
  color: var(--on-primary);
  border: 1px solid color-mix(in srgb, currentColor 25%, transparent);
  border-radius: 12px;
  box-shadow: 0 3px 14px #0003;
}
.next-snap,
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
  font: 700 clamp(19px, 2.4vw, 26px) / 1.05 var(--sport-type);
}
.bar-note input {
  width: 100%;
  min-width: 0;
  height: 36px;
  border: 1px solid var(--line);
  border-radius: 6px;
  padding-inline: 8px;
  color: var(--ink);
  background: var(--surface);
}
.time-play,
.save-play-action {
  min-height: 48px;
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
.time-play.timing {
  background: var(--surface);
  color: var(--ink);
}
.time-play b {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.save-play-action {
  color: var(--on-secondary);
  background: var(--club-secondary);
}
.action-error {
  grid-column: 1/-1;
  margin: 0;
  font-weight: 700;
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
  .next-snap {
    grid-column: 1/-1;
    display: flex;
    align-items: baseline;
    gap: 6px;
  }
  .next-snap strong {
    font-size: 17px;
  }
  .time-play span,
  .save-play-action svg {
    display: none;
  }
  .time-play,
  .save-play-action {
    padding-inline: 9px;
  }
  .bar-note span {
    position: absolute;
    clip-path: inset(50%);
  }
  .bar-note input {
    height: 44px;
    font-size: 16px;
  }
}
</style>

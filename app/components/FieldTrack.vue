<script setup lang="ts">
import { ArrowLeft, ArrowRight } from "@lucide/vue";
import { fieldX, hashPosition } from "#shared/field";
import { spotLabel, type State } from "#shared/game";
const { t } = useMidfieldI18n();
const props = withDefaults(defineProps<{
  situation: State;
  start: number;
  end: number;
  team: string;
  opponent: string;
  first?: number | null;
  hashmark?: State["hash"];
  editStart?: boolean;
  left: boolean;
  interactive: boolean;
  minimum: number;
  maximum: number;
  label?: string;
}>(), { first: null });

const emit = defineEmits<{ spot: [value: number, pointer: boolean]; preview: [value: number | undefined] }>();
const x = (spot: number) => fieldX(spot, props.left);
const hash = computed(() => hashPosition(props.hashmark, props.left));
const limit = (yard: number) => Math.max(props.minimum, Math.min(props.maximum, yard));
const preview = ref<number>();
const from = computed(() => props.editStart ? preview.value ?? props.start : props.start);
const to = computed(() => props.editStart ? props.end : preview.value ?? props.end);
const current = computed(() => props.editStart ? from.value : to.value);
const yards = computed(() => to.value - from.value);
const signed = computed(() => (yards.value > 0 ? "+" : "") + yards.value);
const location = computed(() => current.value === 100
  ? t("Gegnerische Goalline") : current.value === 0 ? t("Eigene Goalline") : spotLabel(current.value));
const lines = Array.from({ length: 19 }, (_, i) => (i + 1) * 5);
function change(spot: number, pointer = false) {
  if (props.interactive) emit("spot", limit(spot), pointer);
}
// Show a temporary endpoint while pressing. A vertical swipe, lost capture,
// interrupted touch or changed snap must never change the recorded gain.
let pointer: { id: number; x: number; y: number; start: number; width: number } | null = null;
function cancel(event?: PointerEvent) {
  if (event && event.pointerId !== pointer?.id) return;
  if (preview.value !== undefined) emit("preview", undefined);
  preview.value = undefined;
  pointer = null;
}
function move(event: PointerEvent) {
  if (!pointer || event.pointerId !== pointer.id) return;
  const dy = Math.abs(event.clientY - pointer.y);
  if (dy > 8 && dy > Math.abs(event.clientX - pointer.x)) {
    cancel(event);
    return;
  }
  preview.value = limit(Math.round(x(100 * (event.clientX - pointer.start) / pointer.width)));
  emit("preview", preview.value);
}
function press(event: PointerEvent) {
  if (!props.interactive || event.button !== 0 || !event.isPrimary || pointer) return;
  const node = event.currentTarget as HTMLElement;
  const rect = node.getBoundingClientRect();
  node.setPointerCapture(event.pointerId);
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, start: rect.left, width: rect.width };
  move(event);
}
function release(event: PointerEvent) {
  if (event.pointerId !== pointer?.id) return;
  move(event);
  const target = preview.value;
  cancel(event);
  if (target !== undefined) change(target, true);
}
watch([() => props.situation, () => props.start, () => props.end, () => props.editStart, () => props.left,
  () => props.interactive, () => props.minimum, () => props.maximum, () => props.hashmark], () => cancel());
function key(event: KeyboardEvent) {
  if (!props.interactive || event.altKey || event.ctrlKey || event.metaKey) return;
  const steps: Record<string, number> = {
    ArrowLeft: props.left ? 1 : -1, ArrowRight: props.left ? -1 : 1,
    ArrowUp: 1, ArrowDown: -1, PageUp: 10, PageDown: -10,
  };
  if (event.key === "Home") change(props.minimum);
  else if (event.key === "End") change(props.maximum);
  else if (Object.hasOwn(steps, event.key)) change(current.value + steps[event.key]!);
  else return;
  event.preventDefault();
}
</script>

<template>
  <div class="football-field">
    <div class="end-zone" :class="{ own: !left }"><span>{{ left ? opponent : team }}</span></div>
    <div class="playing-field" :class="{ editable: interactive }"
      :role="interactive ? 'slider' : 'img'" :tabindex="interactive ? 0 : undefined"
      :aria-label="interactive ? label || t('Spielzug-Endpunkt in Yards ab eigener Goalline') : t('Ball auf {spot}', { spot: spotLabel(from) })"
      :aria-valuenow="interactive ? current : undefined" :aria-valuemin="interactive ? minimum : undefined" :aria-valuemax="interactive ? maximum : undefined"
      :aria-valuetext="interactive ? t('{spot}, {gain} Yards', { spot: location, gain: signed }) : undefined"
      @keydown="key" @pointerdown="press" @pointermove="move" @pointerup="release" @pointercancel="cancel" @lostpointercapture="cancel">
      <div v-for="n in lines" :key="n" class="grid-line" :class="{ major: !(n % 10) }" :style="{ left: n + '%' }">
        <template v-if="!(n % 10)">
          <span>{{ Math.min(n, 100 - n) }}</span>
          <span>{{ Math.min(n, 100 - n) }}</span>
        </template>
      </div>
      <div class="ticks" style="top: 37.5%"></div><div class="ticks" style="top: 62.5%"></div>
      <div v-if="first !== null" class="line-to-gain" :style="{ left: x(first) + '%' }"></div>
      <div v-if="interactive && yards" class="yard-path" :style="{
        left: Math.min(x(to), x(from)) + '%', width: Math.abs(yards) + '%', top: hash,
      }"></div>
      <div class="line-of-scrimmage" :class="{ choosing: editStart }" :style="{ left: x(from) + '%' }">
        <span :style="{ top: hash }">
          <ArrowLeft v-if="left" :size="18" :stroke-width="3" /><ArrowRight v-else :size="18" :stroke-width="3" />
        </span>
      </div>
      <div v-if="interactive && yards" class="endpoint" :style="{ left: x(to) + '%' }"></div>
    </div>
    <div class="end-zone" :class="{ own: left }"><span>{{ left ? team : opponent }}</span></div>
  </div>
</template>

<style scoped>
.football-field {
  height: var(--pitch-height, clamp(134px, 20dvh, 194px));
  display: flex;
  color: var(--on-primary);
  background: var(--club-primary);
  border-radius: 10px;
  overflow: hidden;
  touch-action: pan-y pinch-zoom;
  user-select: none;
  -webkit-touch-callout: none;
}
.end-zone {
  width: clamp(24px, 4vw, 46px);
  display: grid;
  place-items: center;
  background: color-mix(in srgb, currentColor 12%, transparent);
}
.end-zone span { writing-mode: vertical-rl; letter-spacing: 3px; font: 700 20px/1 var(--sport-type); }
.end-zone:first-child span { transform: rotate(180deg); }
.end-zone.own { background: var(--club-secondary); color: var(--on-secondary); }
.playing-field {
  position: relative;
  flex: 1;
  background: repeating-linear-gradient(to right, transparent 0 5%, color-mix(in srgb, currentColor 5%, transparent) 5% 10%);
}
.playing-field.editable { cursor: crosshair; }
.playing-field:focus-visible { outline: 3px solid currentColor; outline-offset: -4px; }
.grid-line, .line-to-gain, .line-of-scrimmage, .endpoint {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  background: currentColor;
  pointer-events: none;
}
.grid-line { background: color-mix(in srgb, currentColor 27%, transparent); }
.grid-line.major { background: color-mix(in srgb, currentColor 49%, transparent); }
.grid-line span {
  position: absolute;
  top: 6px;
  transform: translateX(-50%) rotate(180deg);
  padding: 1px 3px;
  background: var(--club-primary);
  font: 700 clamp(16px, 2.25vw, 23px)/1 var(--sport-type);
}
.grid-line span + span { top: auto; bottom: 6px; transform: translateX(-50%); }
.ticks {
  position: absolute;
  width: 100%;
  height: 7px;
  transform: translateY(-50%);
  background: repeating-linear-gradient(to right, transparent 0 calc(1% - 1px), currentColor calc(1% - 1px) 1%);
  opacity: .48;
}
.line-to-gain { width: 0; border-left: 3px dashed #ffd36a; filter: drop-shadow(0 0 1px #34310e); }
.line-of-scrimmage { width: 2px; }
.line-of-scrimmage span {
  position: absolute;
  left: 1px;
  transform: translate(-50%, -50%);
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  color: var(--on-secondary);
  background: var(--club-secondary);
  box-shadow: 0 0 0 2px var(--club-primary);
}
.yard-path {
  position: absolute;
  transform: translateY(-50%);
  height: 9px;
  background: var(--club-secondary);
  box-shadow: 0 0 0 1px var(--on-primary);
}
.endpoint { inset-block: 23%; width: 4px; transform: translateX(-2px); background: var(--club-secondary); box-shadow: 0 0 0 1px var(--on-primary); }
.line-of-scrimmage.choosing span { box-shadow: 0 0 0 3px var(--on-primary), 0 0 0 5px var(--club-primary); }
</style>

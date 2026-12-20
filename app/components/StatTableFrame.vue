<script setup lang="ts">
import { ChevronLeft, ChevronRight } from "@lucide/vue";

defineProps<{ title: string; empty?: string }>();
const { t } = useMidfieldI18n();
const viewport = ref<HTMLDivElement>();
const id = useId();
const previous = ref(false);
const next = ref(false);

function measure() {
  const box = viewport.value;
  previous.value = !!box && box.scrollLeft > 1;
  next.value = !!box && box.scrollWidth - box.clientWidth - box.scrollLeft > 1;
}
watch(viewport, (box, _, clear) => {
  measure();
  if (!box || typeof ResizeObserver === "undefined") return;
  const observer = new ResizeObserver(measure);
  observer.observe(box);
  const table = box.querySelector("table");
  if (table) observer.observe(table);
  clear(() => observer.disconnect());
}, { flush: "post" });

function bounds() {
  const box = viewport.value;
  if (!box) return;
  const [sticky, ...values] = box.querySelectorAll("thead th");
  if (!sticky) return;
  const right = box.getBoundingClientRect().right;
  const left = sticky.getBoundingClientRect().right;
  return { box, left, right, width: Math.max(1, right - left), values };
}

// Align the next full column directly behind the fixed name. Also works
// if the previous movement was a partial swipe instead of a button press.
function step(forward: boolean) {
  const frame = bounds();
  if (!frame) return;
  const { box, left, right, width, values } = frame;
  const edge = values.map((value) => value.getBoundingClientRect()).find((cell) =>
    forward ? cell.left > left + 1 && cell.right > right + 1
      : cell.left >= left - width - 1 && cell.left < left - 1);
  box.scrollLeft += edge ? edge.left - left : (forward ? width : -width);
  measure();
}
function reveal(event: FocusEvent) {
  const cell = event.target instanceof Element && event.target.closest("th[scope=col]");
  if (!cell || !cell.previousElementSibling) return;
  const frame = bounds();
  if (!frame) return;
  const rect = cell.getBoundingClientRect();
  if (rect.left < frame.left) frame.box.scrollLeft += rect.left - frame.left;
  else if (rect.right > frame.right) frame.box.scrollLeft += rect.right - frame.right;
}
function focusRow(event: MouseEvent) {
  // Native dialogs return focus to the opener. Touching a cell in WebKit
  // would otherwise leave focus on a previous search field or on the body.
  if (!(event.target instanceof Element)) return;
  event.target.closest("tbody tr")?.querySelector("button")?.focus({ preventScroll: true });
}
</script>

<template>
  <header>
    <h2>{{ title }}</h2>
    <div v-if="$slots.actions || next || previous" class="table-actions">
      <slot name="actions" />
      <div v-if="next || previous" class="table-pager" role="group" :aria-label="title">
        <button type="button" class="button light" :aria-controls="id" :aria-label="t('Vorige Spalten')"
          :disabled="!previous" @click="step(false)"><ChevronLeft :size="21" /></button>
        <button type="button" class="button light" :aria-controls="id" :aria-label="t('Weitere Spalten')"
          :disabled="!next" @click="step(true)"><ChevronRight :size="21" /></button>
      </div>
    </div>
  </header>
  <slot name="before" />
  <div v-if="!empty" :id="id" ref="viewport" class="report-scroll" @scroll.passive="measure"
    @focusin="reveal" @click.capture="focusRow">
    <slot />
  </div>
  <p v-else class="report-empty">{{ empty }}</p>
</template>

<style scoped>
.table-actions, .table-pager { display: flex; align-items: center; gap: 8px; }
.table-actions { flex-wrap: wrap; }
.table-pager { gap: 4px; }
.table-pager .button { padding: 0; width: 46px; height: 46px; }
</style>

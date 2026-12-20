<script setup lang="ts">
import { X } from "@lucide/vue";

const props = defineProps<{ title: string }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useMidfieldI18n();
const modal = ref<HTMLDialogElement>();
const panel = ref<HTMLElement>();
const heading = useId();
const offset = ref(0);
let touch: { id: number; x: number; y: number } | null = null;

function scrollToTop() { panel.value?.scrollTo({ top: 0 }); }
defineExpose({ scrollToTop });
onMounted(() => modal.value?.showModal());
onBeforeUnmount(() => modal.value?.close());
watch(() => props.title, async () => {
  await nextTick();
  panel.value?.focus({ preventScroll: true });
  scrollToTop();
});

// Only the heading drags. A swipe on a field, switch or color picker must
// never close the panel. Escape, the close button and backdrop also work.
function begin(event: PointerEvent) {
  if (event.pointerType !== "touch" || !event.isPrimary ||
    (event.target as Element).closest("button")) return;
  touch = { id: event.pointerId, x: event.clientX, y: event.clientY };
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}
function move(event: PointerEvent) {
  if (touch?.id !== event.pointerId) return;
  const dx = event.clientX - touch.x;
  if (dx > Math.abs(event.clientY - touch.y) * 1.5) offset.value = Math.max(0, dx - 8);
  else offset.value = 0;
}
function finish(event: PointerEvent, commit = false) {
  if (touch?.id !== event.pointerId) return;
  if (commit && offset.value > Math.min(110, (panel.value?.offsetWidth ?? 420) * .26)) emit("close");
  touch = null;
  offset.value = 0;
}
</script>

<template>
  <dialog ref="modal" class="drawer-backdrop" :aria-labelledby="heading"
    @cancel.prevent="emit('close')" @click.self="emit('close')">
    <section ref="panel" class="drawer" tabindex="-1"
      :style="offset ? { transform: 'translateX(' + offset + 'px)' } : undefined">
      <div class="drawer-heading" @pointerdown="begin" @pointermove="move"
        @pointerup="finish($event, true)" @pointercancel="finish" @lostpointercapture="finish">
        <h2 :id="heading">{{ title }}</h2>
        <button type="button" class="icon-button" :aria-label="t('Schließen')" @click="emit('close')">
          <X :size="22" />
        </button>
      </div>
      <slot />
    </section>
    <slot name="notice" />
  </dialog>
</template>

<style scoped>
dialog.drawer-backdrop {
  max-width: none;
  max-height: none;
  width: 100%;
  height: 100dvh;
  border: 0;
  color: var(--ink);
  overflow: hidden;
  padding: 0;
  margin: 0;
  background: transparent;
  backdrop-filter: none;
}
dialog.drawer-backdrop:not([open]) { display: none; }
dialog.drawer-backdrop::backdrop { background: #13231b66; backdrop-filter: blur(2px); }
.drawer-heading { touch-action: pan-y pinch-zoom; user-select: none; }
.drawer:focus { outline: none; }
</style>

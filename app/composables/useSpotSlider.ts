// WebKit can fire input without change after a touch on a range. Preview
// during the gesture and commit once on release. Keyboard and accessibility
// input works without a pointer and has to take effect immediately.
export function useSpotSlider(current: () => number, set: (spot: number) => void) {
  const preview = ref<number>();
  const position = computed(() => preview.value ?? current());
  let held: { id: number; x: number; y: number; cancelled: boolean } | null = null;
  let committed: number | undefined;
  function apply(value: number) {
    if (value !== current() && value !== committed) {
      committed = value;
      set(value);
      void nextTick(() => { committed = undefined; });
    }
    preview.value = undefined;
  }
  function pointerdown(event: PointerEvent) {
    if (event.isPrimary && event.button === 0)
      held = { id: event.pointerId, x: event.clientX, y: event.clientY, cancelled: false };
  }
  function pointermove(event: PointerEvent) {
    if (!held || event.pointerId !== held.id) return;
    const dy = Math.abs(event.clientY - held.y);
    if (dy > 8 && dy > Math.abs(event.clientX - held.x)) held.cancelled = true;
  }
  function input(event: Event) {
    const node = event.currentTarget as HTMLInputElement;
    if (!held) apply(node.valueAsNumber);
    else if (!held.cancelled) preview.value = node.valueAsNumber;
    else node.value = String(current());
  }
  function cancel(event: PointerEvent) {
    if (held?.id !== event.pointerId) return;
    held = null;
    preview.value = undefined;
    (event.currentTarget as HTMLInputElement).value = String(current());
  }
  function pointerup(event: PointerEvent) {
    if (held?.id !== event.pointerId) return;
    pointermove(event);
    if (held.cancelled) return cancel(event);
    held = null;
    if (preview.value != null) apply(preview.value);
  }
  watch(current, () => {
    if (held) held.cancelled = true;
    preview.value = undefined;
  });
  return {
    position,
    events: { pointerdown, pointermove, pointerup, input, change: input, pointercancel: cancel, lostpointercapture: cancel },
  };
}

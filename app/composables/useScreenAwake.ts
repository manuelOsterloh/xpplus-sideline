import type { Ref } from "vue";

// Preference belongs to this tablet, never to a game imported from another device.
const PREFERENCE = "midfield-keep-awake";
export function useScreenAwake(capturing: Ref<boolean>) {
  const enabled = ref(false);
  const supported = ref(false);
  const active = ref(false);
  const unavailable = ref(false);
  let lock: WakeLockSentinel | null = null;
  let requesting = false;
  let mounted = false;
  let visible = false;

  function needed() {
    return mounted && visible && supported.value && enabled.value && capturing.value;
  }
  async function update() {
    if (!needed()) {
      const current = lock;
      lock = null;
      active.value = unavailable.value = false;
      await current?.release().catch(() => {});
      return;
    }
    if (lock || requesting) return;
    requesting = true;
    unavailable.value = false;
    try {
      const acquired = await navigator.wakeLock.request("screen");
      if (!needed()) {
        await acquired.release();
        return;
      }
      if (acquired.released) {
        unavailable.value = true;
        return;
      }
      lock = acquired;
      active.value = true;
      acquired.addEventListener("release", () => {
        if (lock !== acquired) return;
        lock = null;
        active.value = false;
        // A power-saving decision by the OS should not start a retry loop.
        unavailable.value = needed();
      }, { once: true });
    } catch { unavailable.value = needed(); }
    finally { requesting = false; }
  }
  function visibility() {
    visible = document.visibilityState === "visible";
    void update();
  }
  function hide() { visible = false; void update(); }
  function toggle() {
    enabled.value = !enabled.value;
    try { localStorage.setItem(PREFERENCE, enabled.value ? "1" : "0"); } catch { /* session only */ }
    void update();
  }
  onMounted(() => {
    mounted = true;
    supported.value = !!navigator.wakeLock?.request;
    try { enabled.value = localStorage.getItem(PREFERENCE) === "1"; } catch { /* leave off */ }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", visibility);
    visibility();
  });
  watch(capturing, update);
  onBeforeUnmount(() => {
    mounted = false;
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("pagehide", hide);
    window.removeEventListener("pageshow", visibility);
    void update();
  });
  return { enabled, active, supported, unavailable, toggle, retry: update };
}

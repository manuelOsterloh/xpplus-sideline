export default defineNuxtPlugin((nuxtApp) => {
  const offline = useOffline();
  const events = new AbortController();
  const { signal } = events;
  nuxtApp.vueApp.onUnmount(() => events.abort());
  offline.online.value = navigator.onLine;
  if (import.meta.dev) return;
  if (!("serviceWorker" in navigator)) {
    offline.failure.value = "Offline nicht verfügbar";
    return;
  }
  const service = navigator.serviceWorker;
  // Only a freshly loaded, already controlled page can release older bundles.
  // On controllerchange another open tab may still be running the previous UI.
  service.controller?.postMessage("CLEAN_PREVIOUS");
  let registration: ServiceWorkerRegistration | undefined;
  function check() {
    // At first install, an installed worker briefly appears in waiting even
    // though there is no previous version to update.
    offline.update.value = !!(registration?.active && registration.waiting);
    (service.controller || registration?.active)?.postMessage("CHECK_READY");
  }
  service.addEventListener("message", (event) => {
    if (event.data?.type !== "OFFLINE_READY") return;
    if (service.controller && event.source !== service.controller) return;
    const ready = event.data.ready === true;
    offline.available.value = ready;
    offline.checkedAt.value = Date.now();
    offline.files.value = Number.isInteger(event.data.files) ? event.data.files : 0;
    offline.phase.value = ready ? "Vollständig" : "Unvollständig";
    offline.failure.value = ready ? "" : "Offline-Paket unvollständig";
  }, { signal });
  service.addEventListener("controllerchange", check, { signal });
  const watching = new WeakSet<ServiceWorker>();
  function watchWorker(reg: ServiceWorkerRegistration) {
    const worker = reg.installing || reg.waiting;
    if (!worker || watching.has(worker)) return;
    watching.add(worker);
    worker.addEventListener("statechange", () => {
      if (worker.state === "redundant" && !reg.active)
        offline.failure.value = "Offline-Setup fehlgeschlagen";
      if (worker.state === "installed") offline.update.value = !!(reg.active && reg.waiting);
      if (worker.state === "activated" || worker.state === "redundant") check();
    }, { signal });
  }
  async function setup() {
    offline.phase.value = "App-Paket anfordern";
    try {
      const reg = await service.register("/sw.js", { updateViaCache: "imports" });
      registration = reg;
      offline.phase.value = reg.installing ? "App-Paket laden" : "App-Paket prüfen";
      watchWorker(reg);
      reg.addEventListener("updatefound", () => watchWorker(reg), { signal });
      check();
    } catch {
      offline.failure.value = "Offline-Setup fehlgeschlagen";
    }
  }
  window.addEventListener("midfield:check-offline", () => {
    if (registration?.active || service.controller) {
      check();
      // An unreachable update server does not invalidate a working local bundle.
      if (navigator.onLine && registration && !registration.waiting && !registration.installing)
        void registration.update().catch(() => undefined);
    } else void setup();
  }, { signal });
  window.addEventListener("online", () => {
    offline.online.value = true;
    if (registration) check();
    else void setup();
  }, { signal });
  window.addEventListener("offline", () => { offline.online.value = false; }, { signal });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) check();
  }, { signal });
  void setup();
});

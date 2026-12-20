<script setup lang="ts">
import { playerDefaults, type PlayerDefaults } from "#shared/player-number";
import { Check, CircleHelp, HardDriveDownload, RefreshCw, WifiOff } from "@lucide/vue";
const props = defineProps<{
  settings: { showYardCounter: boolean; showPlayTimer: boolean; endClockEntry: boolean; playerDefaults?: PlayerDefaults };
  demo: boolean;
  screen: ReturnType<typeof useScreenAwake>;
  canUpdate: boolean;
}>();
const emit = defineEmits<{ help: [] }>();
const { t, locale } = useMidfieldI18n();
const offline = useOffline();
const selection = computed(() => playerDefaults(props.settings.playerDefaults, props.demo));
const modes = { off: "Aus", qb: "Nur QB", recent: "Alle Rollen" } as const;
const modeHint = computed(() => {
  if (selection.value === "off") return "Jede Nummer bleibt offen, bis du sie auswählst.";
  if (props.demo && props.settings.playerDefaults == null)
    return "Die Demo nutzt Beispielspieler. In echten Spielen ist zunächst nur der zuletzt erfasste QB vorausgewählt.";
  return selection.value === "qb"
    ? "Übernimmt bei Pass und Sack den letzten Quarterback dieses Teams."
    : "Übernimmt die zuletzt erfasste Nummer pro Team und Rolle. Prüfe sie vor dem Speichern.";
});
const screenHint = computed(() => {
  const { active, enabled, unavailable } = props.screen;
  if (!enabled.value) return "";
  if (unavailable.value) return "Das Gerät erlaubt aktuell kein dauerhaft aktives Display.";
  return active.value ? "Das Display bleibt bei der Erfassung an." : "Aktiv, sobald du einen Spielzug erfasst.";
});
const canCheck = computed(() => import.meta.client && !import.meta.dev && "serviceWorker" in navigator);
const time = computed(() => new Intl.DateTimeFormat(locale.value, {
  hour: "2-digit", minute: "2-digit", second: "2-digit",
}).format(offline.checkedAt.value));
const checking = ref(false);
let timeout: ReturnType<typeof setTimeout>;
function retry() {
  clearTimeout(timeout);
  checking.value = true;
  window.dispatchEvent(new Event("midfield:check-offline"));
  timeout = setTimeout(() => { checking.value = false; }, 2500);
}
watch(offline.checkedAt, () => { checking.value = false; clearTimeout(timeout); });
onBeforeUnmount(() => clearTimeout(timeout));
</script>
<template>
  <section id="tablet-preferences" class="drawer-section preferences" tabindex="-1">
    <h3>{{ t("Auf dem Tablet") }}</h3>
    <label class="tablet-toggle">
      <input v-model="settings.showPlayTimer" type="checkbox" />
      {{ t("Zeiteingabe anzeigen") }}
    </label>
    <div v-if="settings.showPlayTimer" class="clock-options" role="group" :aria-label="t('Zeiteingabe')">
      <div class="segmented">
        <button v-for="end in [false, true]" :key="String(end)" type="button" :aria-pressed="settings.endClockEntry === end"
          :class="{ selected: settings.endClockEntry === end }" @click="settings.endClockEntry = end">
          {{ t(end ? "Endzeit" : "Stoppuhr") }}
        </button>
      </div>
      <p>{{ t(settings.endClockEntry
        ? "Gib die Restzeit der Stadionuhr direkt vor dem Speichern ein."
        : "Tippen oder halten. Die gemessene Zeit zählt als Schätzung.") }}</p>
    </div>
    <label class="tablet-toggle">
      <input v-model="settings.showYardCounter" type="checkbox" />
      {{ t("Raumgewinn direkt eingeben") }}
    </label>
    <p v-if="!settings.showYardCounter">{{ t("Der Raumgewinn wird aus der nächsten Ballposition berechnet.") }}</p>
    <div class="player-defaults" role="group" :aria-label="t('Spieler vorauswählen')">
      <strong>{{ t("Spieler vorauswählen") }}</strong>
      <div class="segmented">
        <button v-for="(label, value) in modes" :key="value" type="button" :aria-pressed="selection === value"
          :class="{ selected: selection === value }" @click="settings.playerDefaults = value">
          {{ t(label) }}
        </button>
      </div>
      <p>{{ t(modeHint) }}</p>
    </div>
    <label v-if="screen.supported.value" class="tablet-toggle">
      <input type="checkbox" :checked="screen.enabled.value" @change="screen.toggle()" />
      {{ t("Display beim Erfassen aktiv halten") }}
    </label>
    <p v-if="screenHint" role="status">{{ t(screenHint) }}</p>
    <button v-if="screen.unavailable.value" type="button" class="button light" @click="screen.retry()">{{ t("Erneut") }}</button>
    <div class="offline-info">
      <h3 aria-live="polite">
        <Check v-if="offline.available.value && !offline.failure.value" :size="22" />
        <WifiOff v-else-if="!offline.online.value" :size="22" />
        <HardDriveDownload v-else :size="22" />
        {{ t(offline.label.value) }}
      </h3>
      <p>{{ t(offline.available.value
        ? "Die App ist auf diesem Gerät zum Start ohne Netz vorbereitet."
        : "Öffne die App einmal online und warte auf „Offline bereit“.") }}</p>
      <div v-if="canCheck" class="package-check">
        <button type="button" class="button light" :disabled="checking || offline.busy.value" @click="retry">
          <RefreshCw :size="18" />{{ t(checking ? "Prüfung läuft" : offline.failure.value ? "Erneut prüfen" : "Paket prüfen") }}
        </button>
        <span v-if="offline.available.value && offline.files.value && offline.checkedAt.value" role="status">
          {{ t("{count} Dateien geprüft · {time}", { count: offline.files.value, time }) }}
        </span>
      </div>
      <template v-if="offline.update.value">
        <p>{{ t("Aktualisiere in einer Spielpause. Der gespeicherte Entwurf bleibt erhalten.") }}</p>
        <button class="button primary" :disabled="offline.busy.value || !canUpdate" @click="offline.activate">
          {{ t("Update laden") }}
        </button>
      </template>
      <p>{{ t("Für den Start über das App-Symbol wähle in Safari „Teilen“ und „Zum Home-Bildschirm“ oder in Chrome „App installieren“. Öffne die installierte App einmal online.") }}</p>
      <StorageProtection />
    </div>
    <button class="button light" type="button" @click="emit('help')"><CircleHelp :size="18" />{{ t("Anleitung") }}</button>
  </section>
</template>
<style scoped>
.player-defaults { margin-block: 14px; }
.player-defaults .segmented { display: grid; grid-template-columns: 3fr 4fr 5fr; margin-top: 8px; }
.clock-options .segmented { display: grid; grid-template-columns: repeat(2, 1fr); }
.clock-options p { margin: 8px 0; }
.clock-options button, .player-defaults button { min-height: 46px; padding-inline: 5px; font-size: 15px; }
:is(.player-defaults, .clock-options) .segmented button:not(.selected) { color: var(--ink); }
.player-defaults p { margin: 8px 0; }
.package-check { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; }
.package-check span { color: var(--ink); font-size: 13px; font-weight: 650; }
.preferences .offline-info { margin: 18px 0; padding: 18px; border-radius: 12px; background: var(--surface-soft); }
.preferences .offline-info h3 { display: flex; align-items: center; gap: 8px; }
.preferences .offline-info p { margin: 10px 0; }
.preferences .offline-info p:last-child { margin-bottom: 0; }
</style>

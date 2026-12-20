<script setup lang="ts">
import { Archive, Check, Download, FileCheck } from "@lucide/vue";
import { backupName } from "#shared/backup-receipt";
import { gameScore } from "#shared/season";
import type { ArchivedGame } from "#shared/storage";
import { downloadText } from "~/utils/download";

const props = defineProps<{
  games: ArchivedGame[];
  season: string;
  transfer: Pick<ReturnType<typeof useGame>, "exportArchive" | "offloadArchive" | "externalUpdate">;
}>();
const emit = defineEmits<{ close: []; done: [count: number] }>();
const { t, locale, playCount } = useMidfieldI18n();
const selection = ref<string[]>([]);
const file = ref<HTMLInputElement>();
const busy = ref(false);
const sent = ref("");
const verified = shallowRef("");
const error = ref("");
const all = computed(() => selection.value.length === props.games.length);
const selected = computed(() => props.games.filter((game) => selection.value.includes(game.id)));
const calendar = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: "medium", timeZone: "UTC" }));
let operation = 0;
function reset() {
  operation++;
  sent.value = verified.value = error.value = "";
  busy.value = false;
}
onBeforeUnmount(reset);
watch(props.transfer.externalUpdate, () => {
  reset();
  selection.value = [];
  error.value = "Die Daten auf dem Tablet haben sich geändert. Datei erneut wählen.";
});
function toggle(id: string) {
  selection.value = selection.value.includes(id)
    ? selection.value.filter((key) => key !== id)
    : [...selection.value, id];
}
function download() {
  reset();
  try {
    const raw = props.transfer.exportArchive(selection.value);
    const name = backupName(props.season, new Date()).replace("midfield-", "midfield-archive-");
    downloadText(raw, name);
    sent.value = name;
  } catch (e) { error.value = (e as Error).message; }
}
async function check(event: Event) {
  const input = event.target as HTMLInputElement;
  const copy = input.files?.[0];
  input.value = "";
  if (!copy) return;
  const token = ++operation;
  busy.value = true;
  error.value = verified.value = "";
  try {
    const expected = props.transfer.exportArchive(selection.value);
    const read = copy.size === new Blob([expected]).size ? await copy.text() : "";
    if (token !== operation) return;
    if (read !== expected) error.value = "Die Datei passt nicht zu den ausgewählten Spielen. Archiv unverändert.";
    else verified.value = read;
  } catch (e) {
    if (token === operation) error.value = e instanceof DOMException
      ? "Die Datei konnte nicht gelesen werden." : (e as Error).message;
  } finally { if (token === operation) busy.value = false; }
}
function confirm() {
  if (!verified.value || busy.value) return;
  try {
    props.transfer.offloadArchive(selection.value, verified.value);
    emit("done", selection.value.length);
  } catch (e) { error.value = (e as Error).message; }
}
</script>

<template>
  <FieldlineDialog class="offload-dialog" :title="t('Archiv auslagern')" @close="emit('close')">
    <div class="offload">
      <div class="offload-head">
        <strong>{{ t("Saison") }} {{ season }} · {{ selected.length }} / {{ games.length }}</strong>
        <button v-if="!sent" type="button" class="button light" @click="selection = all ? [] : games.map(g => g.id)">
          {{ t(all ? "Auswahl aufheben" : "Alle auswählen") }}
        </button>
      </div>
      <p v-if="!sent">{{ t("Wähle archivierte Spiele aus. Die Datei enthält Kader, Playbooks und Notizen. Offene Einladungen und das laufende Spiel bleiben hier.") }}</p>
      <div v-if="sent" class="offload-status" role="status">
        <strong v-if="verified"><FileCheck :size="19" /> {{ t("Datei stimmt mit der Auswahl überein.") }}</strong>
        <strong v-else>{{ t("Wähle den gespeicherten Download zur Prüfung.") }}</strong>
        <span>{{ sent }}</span>
      </div>
      <div class="offload-list">
        <button v-for="match in sent ? selected : games" :key="match.id" type="button"
          :aria-pressed="selection.includes(match.id)" :disabled="!!sent" @click="toggle(match.id)">
          <span class="mark"><Check v-if="selection.includes(match.id)" :size="18" /></span>
          <span>
            <strong>{{ match.game.club.short }} vs. {{ match.game.club.opponent }}</strong>
            <small>
              <template v-if="match.game.playedOn">{{ calendar.format(new Date(match.game.playedOn + 'T12:00:00Z')) }} · </template>
              {{ playCount(match.game.plays.length) }} · {{ t(gameScore(match.game)?.ended ? "Spiel beendet" : "Zwischenstand") }}
            </small>
          </span>
          <b>{{ gameScore(match.game)?.home ?? 0 }} : {{ gameScore(match.game)?.away ?? 0 }}</b>
        </button>
      </div>
      <p v-if="verified">{{ t("Jetzt aus der Saisonbilanz und dem Archiv nehmen? Bewahre die Datei sicher auf. Über „Übertragen“ kannst du die Spiele zurückholen. Die vorherige Sicherung bleibt erhalten.") }}</p>
      <p v-if="error" class="error-message" role="alert">{{ t(error) }}</p>
      <footer>
        <button type="button" class="button light" @click="sent && !verified ? reset() : emit('close')">
          {{ t(sent && !verified ? "Zurück" : "Abbrechen") }}
        </button>
        <button v-if="!sent" type="button" class="button primary" :disabled="!selection.length" @click="download">
          <Download :size="19" /> {{ t("Archiv-JSON") }}
        </button>
        <template v-else-if="!verified">
          <input ref="file" type="file" hidden accept=".json,application/json" :aria-label="t('Archivdatei prüfen')" @change="check" />
          <button type="button" class="button primary" :disabled="busy" @click="file?.click()">
            <FileCheck :size="19" /> {{ t(busy ? "Prüfung läuft" : "Datei prüfen") }}
          </button>
        </template>
        <button v-else type="button" class="button primary" @click="confirm">
          <Archive :size="18" /> {{ t("{count} auslagern", { count: selected.length }) }}
        </button>
      </footer>
    </div>
  </FieldlineDialog>
</template>

<style scoped>
.offload { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; overflow-wrap: anywhere; }
.offload-head, .offload footer { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; }
.offload p { margin: 0; font-size: 15px; line-height: 1.45; }
.offload-status { display: grid; gap: 4px; padding: 14px; background: var(--surface-soft); border-radius: 10px; }
.offload-status strong { display: flex; align-items: center; gap: 6px; }
.offload-status span { font-size: 14px; }
.offload-list { display: grid; gap: 6px; max-height: 40dvh; overflow-y: auto; overscroll-behavior: contain; }
.offload-list button {
  display: grid;
  align-items: center;
  grid-template-columns: 24px minmax(0, 1fr) auto;
  gap: 10px;
  min-height: 64px;
  padding: 12px;
  text-align: left;
  background: var(--surface);
  color: var(--ink);
  border: 1px solid var(--line);
  border-radius: 10px;
}
.offload-list button:disabled { opacity: 1; }
.offload-list .mark { width: 23px; height: 23px; border-radius: 6px; border: 1px solid var(--muted); display: grid; place-items: center; }
.offload-list button[aria-pressed=true] .mark { color: var(--on-primary); background: var(--club-primary); }
.offload-list button[aria-pressed=true] { border-color: var(--ink); }
.offload-list small { display: block; color: var(--muted); font-size: 14px; margin-top: 3px; }
.offload-list b { font: 700 24px/1 var(--sport-type); }
.offload footer .button { flex: 1 1 auto; min-height: 48px; }
</style>

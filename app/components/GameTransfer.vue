<script setup lang="ts">
import { Check, Download, FileUp, Plus } from "@lucide/vue";
import { backupName } from "#shared/backup-receipt";
import { gameScore, type SeasonGame } from "#shared/season";
import { MAX_BACKUP_BYTES, type ArchivedGame } from "#shared/storage";
import type { MatchChoice } from "#shared/archive-transfer";
import { downloadText } from "~/utils/download";

const props = defineProps<{
  transfer: Pick<ReturnType<typeof useGame>, "inspectArchive" | "importMatches" | "exportMatch" | "externalUpdate">;
  current: SeasonGame;
  entry?: ArchivedGame;
  draft: () => string;
}>();
const emit = defineEmits<{ close: []; imported: [matches: ArchivedGame[]] }>();
const { t, playCount, locale } = useMidfieldI18n();
const outgoing = computed(() => props.entry?.game ?? props.current);
const score = computed(() => gameScore(outgoing.value));
const file = ref<HTMLInputElement>();
const filename = ref("");
const raw = ref("");
const busy = ref(false);
const sent = ref(false);
const error = ref("");
const choices = shallowRef<MatchChoice[]>([]);
const selection = ref<string[]>([]);
const otherClub = computed(() => choices.value.some((c) => c.differentClub && selection.value.includes(c.key)));
const dateFormat = computed(() => new Intl.DateTimeFormat(locale.value, {
  dateStyle: "medium", timeZone: "UTC",
}));

let sequence = 0;
function reset() {
  sequence++;
  raw.value = filename.value = error.value = "";
  busy.value = sent.value = false;
  choices.value = [];
  selection.value = [];
}
onBeforeUnmount(reset);
watch(props.transfer.externalUpdate, () => {
  if (!raw.value && !busy.value) return;
  reset();
  error.value = "Die Daten auf dem Tablet haben sich geändert. Datei erneut wählen.";
});

function saveFile() {
  error.value = "";
  try {
    const data = props.transfer.exportMatch(props.draft(), props.entry);
    const team = outgoing.value.club;
    const name = backupName(team.short + "-" + team.opponentShort, new Date());
    downloadText(data, name.replace("midfield-", "midfield-game-"));
    sent.value = true;
  } catch (e) {
    error.value = (e as Error).message;
  }
}

async function readFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const selected = input.files?.[0];
  input.value = "";
  if (!selected) return;
  reset();
  const id = sequence;
  busy.value = true;
  try {
    if (selected.size > MAX_BACKUP_BYTES)
      throw new Error("Datei zu groß. Eine MIDFIELD-JSON-Datei bis 32 MB wählen.");
    const text = await selected.text();
    if (sequence !== id) return;
    choices.value = props.transfer.inspectArchive(text);
    filename.value = selected.name;
    raw.value = text;
  } catch (e) {
    if (sequence === id) error.value = e instanceof DOMException
      ? "Die Datei konnte nicht gelesen werden." : (e as Error).message;
  } finally {
    if (sequence === id) busy.value = false;
  }
}

function toggle(key: string) {
  selection.value = selection.value.includes(key)
    ? selection.value.filter((id) => id !== key) : [...selection.value, key];
}

function commit() {
  if (!selection.value.length || busy.value) return;
  try {
    emit("imported", props.transfer.importMatches(raw.value, selection.value));
  } catch (e) {
    error.value = (e as Error).message;
  }
}
</script>

<template>
  <FieldlineDialog :title="t('Spiele übertragen')" @close="emit('close')">
    <div class="game-transfer">
      <section v-if="!outgoing.isDemo && !filename">
        <h3>{{ t("Nur dieses Spiel") }}</h3>
        <div class="outgoing">
          <strong>{{ outgoing.club.short }} {{ score?.home ?? 0 }} : {{ score?.away ?? 0 }} {{ outgoing.club.opponentShort }}</strong>
          <span>{{ playCount(outgoing.plays.length) }}</span>
        </div>
        <p>{{ t("Enthält Kader, Playbook und Notizen. Andere Spiele und offene Einladungen bleiben auf diesem Tablet.") }}</p>
        <button type="button" class="button light" @click="saveFile">
          <Download :size="19" /> {{ t("Spiel-JSON") }}
        </button>
        <p v-if="sent" role="status">{{ t("{format}-Download gestartet", { format: "JSON" }) }}</p>
      </section>
      <section>
        <h3>{{ t("Archiv ergänzen") }}</h3>
        <p>{{ t("Wähle eine Spiel-JSON, Archivdatei oder Sicherung. Das laufende Spiel und der Entwurf bleiben unverändert.") }}</p>
        <input ref="file" type="file" hidden accept=".json,application/json" :aria-label="t('MIDFIELD-Sicherung auswählen')" @change="readFile" />
        <div class="select-file">
          <button type="button" class="button" :class="filename ? 'light' : 'primary'" @click="file?.click()">
            <FileUp :size="19" /> {{ t(filename ? "Andere Datei" : "Datei wählen") }}
          </button>
          <span v-if="busy" role="status">{{ t("Prüfung läuft") }}</span>
          <span v-else-if="filename">{{ filename }}</span>
        </div>
        <template v-if="filename">
          <p v-if="!choices.length" role="status">{{ t("Die Datei enthält nur Beispieldaten oder kein Spiel.") }}</p>
          <p v-else-if="choices.every(item => item.duplicate)" role="status">{{ t("Alle Spiele sind bereits auf diesem Tablet.") }}</p>
          <p v-else>{{ t("Tippe auf die Spiele, die du hinzufügen möchtest.") }}</p>
          <div class="match-choices">
            <button v-for="match in choices" :key="match.key" type="button"
              :disabled="match.duplicate" :aria-pressed="selection.includes(match.key)" @click="toggle(match.key)">
              <span class="selector"><Check v-if="selection.includes(match.key) || match.duplicate" :size="19" /><Plus v-else :size="19" /></span>
              <span>
                <strong>{{ match.name }} vs. {{ match.opponent }}</strong>
                <small>
                  {{ t("Saison") }} {{ match.season }} ·
                  <template v-if="match.playedOn">{{ dateFormat.format(new Date(match.playedOn + 'T12:00:00Z')) }} · </template>
                  {{ playCount(match.plays) }}
                </small>
                <small>{{ t(match.duplicate ? "Bereits vorhanden" : match.ended ? "Spiel beendet" : "Zwischenstand") }}</small>
              </span>
              <b>{{ match.home }} : {{ match.away }}</b>
            </button>
          </div>
        </template>
      </section>
      <footer v-if="filename || error">
        <p v-if="error" class="error-message" role="alert">{{ t(error) }}</p>
        <p v-if="otherClub" role="status">{{ t("Abweichendes Clubkürzel. Diese Spiele zählen zur Saisonbilanz deines Teams.") }}</p>
        <div v-if="filename">
          <button type="button" class="button light" @click="reset">{{ t("Zurück") }}</button>
          <button v-if="choices.some(item => !item.duplicate)" type="button" class="button primary"
            :disabled="!selection.length" @click="commit">{{ t("{count} hinzufügen", { count: selection.length }) }}</button>
          <button v-else type="button" class="button primary" @click="emit('close')">{{ t("Fertig") }}</button>
        </div>
      </footer>
    </div>
  </FieldlineDialog>
</template>

<style scoped>
.game-transfer { display: grid; gap: 18px; grid-template-columns: minmax(0, 1fr); overflow-wrap: anywhere; }
.game-transfer section { display: grid; gap: 12px; grid-template-columns: minmax(0, 1fr); }
.game-transfer section + section { padding-top: 16px; border-top: 1px solid var(--line); }
.game-transfer h3 { margin: 0; color: var(--ink); font: 700 23px/1.1 var(--sport-type); }
.game-transfer p { margin: 0; font-size: 15px; line-height: 1.4; }
.game-transfer .button { min-height: 48px; }
.outgoing, .select-file, footer div { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.outgoing strong { font: 700 23px/1 var(--sport-type); }
.select-file span { flex: 1 1 156px; font-size: 14px; color: var(--muted); }
.select-file .button { flex: 1 1 auto; }
.match-choices { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
.match-choices button {
  display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; align-items: center; gap: 10px;
  padding: 12px; border-radius: 10px; text-align: left; background: var(--surface);
  color: var(--ink); border: 1px solid var(--line); font-size: 16px;
}
.match-choices button:disabled { opacity: 1; background: var(--surface-soft); color: var(--muted); }
.match-choices button[aria-pressed=true] { border-color: var(--ink); box-shadow: inset 0 0 0 1px var(--ink); }
.selector { display: grid; place-items: center; width: 30px; height: 30px; background: var(--surface-soft); border-radius: 6px; }
button[aria-pressed=true] .selector { background: var(--club-primary); color: var(--on-primary); }
.match-choices small { display: block; margin-top: 3px; font-size: 14px; color: var(--muted); }
.match-choices b { font: 700 24px/1 var(--sport-type); white-space: nowrap; }
footer { position: sticky; bottom: -1px; display: grid; gap: 10px; padding-block: 10px; background: var(--canvas); border-top: 1px solid var(--line); }
footer .button { flex: 1 1 auto; }
@media (max-width: 420px) {
  .match-choices button { grid-template-columns: 26px minmax(0, 1fr) auto; padding: 9px; gap: 8px; }
  .selector { width: 26px; height: 26px; }
}
</style>

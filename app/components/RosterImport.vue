<script setup lang="ts">
import { ArrowDownToLine, FileUp, FileSpreadsheet, Check, CircleAlert } from "@lucide/vue";
import { MAX_ROSTER_BYTES, buildRosterCsv, previewRosterCsv } from "#shared/roster";
import type { GameSnapshot, StoredPlayer } from "#shared/storage";
import type { Team } from "#shared/game";
import { playerPositions } from "#shared/profiles";

const props = defineProps<{
  club: GameSnapshot["club"];
  roster: StoredPlayer[];
  initialTeam: Team;
  save: (team: Team, players: StoredPlayer[]) => Promise<void>;
}>();
const emit = defineEmits<{ close: []; saved: [count: number, team: Team] }>();
const { t, locale } = useMidfieldI18n();
const team = ref<Team>(props.initialTeam);
const fileInput = ref<HTMLInputElement>();
const filename = ref("");
const text = ref("");
const error = ref("");
const busy = ref(false);
const teamName = computed(() => team.value === "home" ? props.club.name : props.club.opponent);
const current = computed(() => props.roster.filter((p) => p.team === team.value));
const preview = computed(() => {
  if (!text.value.trim()) return { rows: [], error: "" };
  try { return { rows: previewRosterCsv(text.value, props.roster, team.value), error: "" }; }
  catch (e) { return { rows: [], error: (e as Error).message }; }
});
const valid = computed(() => preview.value.rows.filter((row) => !row.issue).map((row) => row.player));
const skipped = computed(() => preview.value.rows.length - valid.value.length);
function download(template: boolean) {
  const csv = buildRosterCsv(template ? [] : current.value, locale.value);
  const code = team.value === "home" ? props.club.short : props.club.opponentShort;
  downloadText(csv, "midfield-roster-" + (template ? "template" : code.toLowerCase().replace(/[^a-z0-9]/g, "") || team.value) + ".csv");
}
async function readFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  busy.value = true;
  error.value = text.value = filename.value = "";
  try {
    if (file.size > MAX_ROSTER_BYTES) throw new Error("CSV zu groß. Maximal 512 KB.");
    text.value = await file.text();
    if (!text.value.trim()) throw new Error("Die Datei ist leer.");
    filename.value = file.name;
  } catch (e) {
    error.value = e instanceof DOMException ? "Datei konnte nicht gelesen werden." : (e as Error).message;
  } finally { input.value = ""; busy.value = false; }
}
async function submit() {
  if (busy.value || !valid.value.length) return;
  const rows = valid.value;
  busy.value = true;
  try {
    await props.save(team.value, rows);
    emit("saved", rows.length, team.value);
  } catch (e) { error.value = (e as Error).message; }
  finally { busy.value = false; }
}
</script>
<template>
  <FieldlineDialog :title="t('Kader als CSV')" @close="!busy && emit('close')">
    <div class="roster-upload">
      <label>{{ t("Team") }}
        <select v-model="team" :disabled="busy" @change="error = ''">
          <option value="home">{{ club.short }} · {{ club.name }}</option>
          <option value="away">{{ club.opponentShort }} · {{ club.opponent }}</option>
        </select>
      </label>
      <div class="csv-sources">
        <input ref="fileInput" type="file" hidden accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values" :aria-label="t('Kaderdatei')" @change="readFile" />
        <button type="button" class="button primary" :disabled="busy" @click="fileInput?.click()"><FileUp :size="19" />{{ t("Datei wählen") }}</button>
        <button type="button" class="button light" @click="download(true)"><FileSpreadsheet :size="18" />{{ t("Vorlage") }}</button>
        <button type="button" class="button light" :disabled="!current.length" @click="download(false)"><ArrowDownToLine :size="19" />{{ t("Export") }} ({{ current.length }})</button>
      </div>
      <p v-if="filename" class="filename">{{ filename }}</p>
      <label>{{ t("Oder aus einer Tabelle einfügen") }}
        <textarea v-model="text" :disabled="busy" rows="3" maxlength="524288"
          :placeholder="locale === 'de' ? 'Nummer;Name;Position;Kurzprofil' : 'Number,Name,Position,Bio'"
          spellcheck="false" @input="filename = error = ''" />
      </label>
      <p class="hint">{{ t("Eine Zeile pro Spieler. Das Kurzprofil ist optional. Vorhandene Nummern bleiben unverändert.") }}</p>
      <details>
        <summary>{{ t("Spalten und Positionen") }}</summary>
        <p>{{ t("Nummer 0–99, Name bis 60 Zeichen, Position und Kurzprofil bis 240 Zeichen. Trennzeichen sind Komma, Semikolon oder Tab.") }}</p>
        <p>{{ playerPositions.join(" · ") }}</p>
      </details>
      <div v-if="preview.rows.length" class="preview">
        <div class="import-count" role="status">{{ t("{count} neu", { count: valid.length }) }} · {{ t("{count} übersprungen", { count: skipped }) }}</div>
        <div class="import-rows">
          <div v-for="({ player, issue }, index) in preview.rows" :key="index" class="import-row" :class="{ invalid: !!issue }">
            <CircleAlert v-if="issue" :size="18" /><Check v-else :size="18" />
            <strong>#{{ player.number || "—" }}</strong>
            <span>{{ player.name || "—" }}</span>
            <span>{{ player.position }}</span>
            <small v-if="issue">{{ t(issue) }}</small>
          </div>
        </div>
      </div>
      <p v-if="error || preview.error" class="error-message" role="alert">{{ t(error || preview.error) }}</p>
      <footer v-if="preview.rows.length">
        <span>{{ teamName }}</span>
        <button type="button" class="button primary" :disabled="busy || !valid.length" @click="submit">{{ t("{count} hinzufügen", { count: valid.length }) }}</button>
      </footer>
    </div>
  </FieldlineDialog>
</template>
<style scoped>
.roster-upload { display: grid; gap: 12px; font-size: 15px; line-height: 1.4; }
.roster-upload > *, .roster-upload label { min-width: 0; overflow-wrap: anywhere; }
.roster-upload label { display: grid; gap: 6px; font-weight: 700; }
.roster-upload :is(textarea, select) {
  width: 100%; min-width: 0; min-height: 48px; font-size: 16px; padding: 10px 12px;
  color: var(--ink); background: var(--surface); border-radius: 8px; border: 1px solid var(--line);
}
.roster-upload textarea { resize: vertical; font-weight: 500; }
.roster-upload :is(.filename, .hint, details p) { color: var(--muted); margin: 0; }
.roster-upload summary { padding: 12px 0; cursor: pointer; font-weight: 650; }
.roster-upload .button { min-height: 48px; }
.csv-sources, .roster-upload footer { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.csv-sources button { flex: auto; }
.import-count { font-weight: 700; }
.import-rows { max-height: 32dvh; overflow-y: auto; margin-block: 8px; }
.import-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; padding: 9px; border-bottom: 1px solid var(--line); }
.import-row strong { min-width: 40px; }
.import-row span:first-of-type { flex: 1 1 120px; }
.import-row.invalid { background: var(--surface-soft); }
.import-row small { font-size: 14px; font-weight: 700; }
.roster-upload footer {
  position: sticky; bottom: -1px; border-top: 1px solid var(--line);
  padding-block: 12px; justify-content: space-between; background: var(--canvas);
}
.roster-upload footer span { flex: 1 1 140px; font-weight: 700; }
</style>

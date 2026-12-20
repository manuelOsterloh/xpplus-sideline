<script setup lang="ts">
import { Archive, ArrowDownToLine, ArrowLeft, ArrowLeftRight, CalendarDays, Check, ChevronRight, Printer } from "@lucide/vue";
import { hasOpeningInput } from "#shared/draft";
import { teamStats } from "#shared/game";
import { gameScore, seasonRecord, seasonStats, type SeasonGame } from "#shared/season";
import { seasonPlayers } from "#shared/season-players";
import { buildSeasonPlayerCsv, buildSeasonCsv } from "#shared/export-csv";
import { downloadText } from "~/utils/download";
import type { ArchivedGame } from "#shared/storage";

const props = defineProps<{
  archive: ArchivedGame[];
  season: string;
  current: SeasonGame;
  transfer: Pick<ReturnType<typeof useGame>, "inspectArchive" | "importMatches" | "exportMatch" | "externalUpdate" | "exportArchive" | "offloadArchive">;
  draft: () => string;
}>();
const emit = defineEmits<{
  "update:season": [season: string];
  export: [entry: ArchivedGame];
  report: [entry: ArchivedGame];
  continueGame: [entry: ArchivedGame];
  resume: [];
  analysis: [];
  notice: [message: string];
}>();
const { t, locale, playCount } = useMidfieldI18n();
const selectedSeason = ref(props.season);
const selectedId = ref("");
const showAnalysis = ref(false);
const view = ref<"games" | "teams" | "players">("games");
const seasonInput = ref(props.season);
const invalid = ref(false);
const transferring = ref(false);
const offloading = ref(false);
const seasonSelect = ref<HTMLSelectElement>();
function offloaded(count: number) {
  offloading.value = false;
  emit("notice", t(count === 1 ? "Spiel ausgelagert" : "{count} Spiele ausgelagert", { count }));
  nextTick(() => seasonSelect.value?.focus({ preventScroll: true }));
}
function imported(items: ArchivedGame[]) {
  const first = items[0]!;
  transferring.value = false;
  view.value = "games";
  selectedSeason.value = first.season;
  void inspect(items.length === 1 ? first.id : "");
  emit("notice", t(items.length === 1 ? "Spiel zum Archiv hinzugefügt" : "{count} Spiele zum Archiv hinzugefügt", { count: items.length }));
}
const heading = ref<HTMLElement>();
const seasons = computed(() => [...new Set([props.season, ...props.archive.map((item) => item.season)])].sort().reverse());
const games = computed(() => props.archive.filter((item) => item.season === selectedSeason.value && !item.game.isDemo)
  .sort((a, b) => (b.game.playedOn ?? b.archivedAt).localeCompare(a.game.playedOn ?? a.archivedAt) ||
    b.archivedAt.localeCompare(a.archivedAt)));
const currentGame = computed(() => !props.current.isDemo && selectedSeason.value === props.season ? props.current : null);
const currentScore = computed(() => currentGame.value && gameScore(currentGame.value));
const matches = computed(() => currentGame.value ? [{ game: currentGame.value }, ...games.value] : games.value);
const selected = computed(() => games.value.find((item) => item.id === selectedId.value));
const record = computed(() => seasonRecord(matches.value));
const report = computed(() => seasonStats(matches.value));
watch(selectedSeason, () => { view.value = "games"; });
const players = computed(() => seasonPlayers(matches.value));
function exportSeason() {
  const year = selectedSeason.value;
  const isPlayers = view.value === "players";
  const data = isPlayers ? buildSeasonPlayerCsv(year, players.value, locale.value) : buildSeasonCsv(year, report.value, locale.value);
  downloadText(data, "midfield-" + year + (isPlayers ? "-season-players.csv" : "-season.csv"));
  emit("notice", t("{format}-Download gestartet", { format: "CSV" }));
}
const comparison = computed(() => {
  if (!selected.value) return [];
  const { plays } = selected.value.game;
  const home = teamStats(plays, "home");
  const away = teamStats(plays, "away");
  return [
    { label: "Plays", home: home.plays, away: away.plays },
    { label: "Total Yards", home: home.yards, away: away.yards },
    { label: "Passing", home: home.passYards, away: away.passYards },
    { label: "Rushing", home: home.rushYards, away: away.rushYards },
    { label: "First Downs", home: home.firstDowns, away: away.firstDowns },
    { label: "Turnovers", home: home.turnovers, away: away.turnovers },
  ];
});
watch(() => props.season, (value) => { seasonInput.value = value; });
watch(seasons, (values) => {
  if (!values.includes(selectedSeason.value)) selectedSeason.value = props.season;
});
function setCurrentSeason() {
  invalid.value = !/^\d{4}$/.test(seasonInput.value);
  if (invalid.value) return;
  emit("update:season", seasonInput.value);
  selectedSeason.value = seasonInput.value;
}
async function inspect(id: string) {
  const previous = selectedId.value;
  selectedId.value = id;
  showAnalysis.value = false;
  await nextTick();
  if (id) {
    window.scrollTo({ top: 0 });
    heading.value?.focus({ preventScroll: true });
  } else {
    document.getElementById("archived-" + previous)?.focus();
  }
}
function date(playedOn?: string, archivedAt?: string) {
  if (playedOn) return new Intl.DateTimeFormat(locale.value, { dateStyle: "medium", timeZone: "UTC" })
    .format(new Date(playedOn + "T12:00:00Z"));
  if (!archivedAt) return "";
  const value = new Date(archivedAt);
  const label = Number.isNaN(value.getTime()) ? archivedAt : new Intl.DateTimeFormat(locale.value, { dateStyle: "medium" }).format(value);
  return t("Archiviert am") + " " + label;
}
function archiveLabel(item: ArchivedGame) {
  if (gameScore(item.game)?.ended) return t("Spiel beendet");
  if (!item.game.plays.length && item.game.draft && hasOpeningInput(item.game.draft.input, item.game.draft.anchor))
    return t("Entwurf");
  return t("Zwischenstand");
}
function score(item: ArchivedGame) {
  const state = gameScore(item.game);
  return state ? state.home + " : " + state.away : "—";
}
</script>

<template>
  <div class="season-panel">
    <ArchiveOffload v-if="offloading" :games="games" :season="selectedSeason" :transfer="transfer"
      @close="offloading = false" @done="offloaded" />
    <GameTransfer v-if="transferring" :transfer="transfer" :entry="selected" :current="current" :draft="draft"
      @close="transferring = false" @imported="imported" />
    <template v-if="!selected">
      <div class="season-controls">
        <label>{{ t("Saison anzeigen") }}
          <select ref="seasonSelect" v-model="selectedSeason" @change="selectedId = ''">
            <option v-for="year in seasons" :key="year" :value="year">{{ year }}</option>
          </select>
        </label>
        <form @submit.prevent="setCurrentSeason">
          <label>{{ t("Saison des aktuellen Spiels") }}
            <input v-model="seasonInput" :aria-invalid="invalid" inputmode="numeric" maxlength="4" @input="invalid = false" />
          </label>
          <button type="submit" class="button primary" :disabled="seasonInput === season" :aria-label="t('Saison übernehmen')">
            <Check :size="20" />
          </button>
        </form>
        <button type="button" class="button light" aria-haspopup="dialog" @click="transferring = true">
          <ArrowLeftRight :size="18" /> {{ t("Übertragen") }}
        </button>
        <button v-if="games.length" type="button" class="button light" aria-haspopup="dialog" @click="offloading = true">
          <Archive :size="18" /> {{ t("Auslagern") }}
        </button>
      </div>
      <p v-if="invalid" class="error-message" role="alert">{{ t("Die Saison braucht vier Ziffern.") }}</p>
      <div v-if="!matches.length" class="season-empty">
        <CalendarDays :size="30" />
        <h2>{{ t("Noch keine Spiele für {year}", { year: selectedSeason }) }}</h2>
        <p>{{ t("Spiele werden beim Start eines neuen Spiels auf diesem Gerät archiviert.") }}</p>
        <button type="button" class="button primary" @click="emit('resume')">
          {{ t("Aktuelles Spiel") }} <ChevronRight :size="18" />
        </button>
      </div>
      <template v-else>
        <div class="season-summary">
          <div><small>{{ t("Spiele") }}</small><strong>{{ matches.length }}</strong></div>
          <div><small>{{ t("Beendet") }}</small><strong>{{ record.final }}</strong></div>
          <div>
            <small>{{ t(record.draws ? "Siege · Niederlagen · Remis" : "Siege · Niederlagen") }}</small>
            <strong>{{ record.final ? [record.wins, record.losses, ...(record.draws ? [record.draws] : [])].join(" – ") : "—" }}</strong>
          </div>
          <div><small>{{ t("Punkte in beendeten Spielen") }}</small><strong>{{ record.final ? record.pointsFor + " : " + record.pointsAgainst : "—" }}</strong></div>
        </div>
        <div v-if="record.final" class="season-toolbar">
          <div class="season-tabs" role="group" :aria-label="t('Saisonübersicht')">
            <button type="button" :aria-pressed="view === 'games'" @click="view = 'games'">{{ t("Spiele") }}</button>
            <button type="button" :aria-pressed="view === 'teams'" @click="view = 'teams'">{{ t("Teamvergleich") }}</button>
            <button type="button" :aria-pressed="view === 'players'" @click="view = 'players'">{{ t("Players") }}</button>
          </div>
          <button type="button" class="button light season-csv" :disabled="view === 'players' && !players.length"
            :aria-label="t(view === 'players' ? 'Saisonspieler als CSV' : 'Saison als CSV')" @click="exportSeason">
            <ArrowDownToLine :size="18" /> CSV
          </button>
        </div>
        <SeasonPlayers v-if="view === 'players' && record.final" :players="players" />
        <SeasonComparison v-else-if="view === 'teams' && record.final" :report="report" />
        <div v-else class="season-games">
          <button v-if="currentGame" type="button" class="season-game current-game"
            @click="currentScore?.ended ? emit('analysis') : emit('resume')">
            <span class="game-title">
              <strong>{{ currentGame.club.name }} vs. {{ currentGame.club.opponent }}</strong>
              <small>{{ t("Aktuelles Spiel") }} · <template v-if="currentGame.playedOn">{{ date(currentGame.playedOn) }} · </template>{{ playCount(currentGame.plays.length) }}</small>
            </span>
            <span class="archive-status">{{ t(currentScore?.ended ? "Spiel beendet" : "Erfassen") }}</span>
            <b>{{ currentScore?.home ?? 0 }} : {{ currentScore?.away ?? 0 }}</b><ChevronRight :size="21" />
          </button>
          <button v-for="item in games" :id="'archived-' + item.id" :key="item.id" class="season-game" type="button" @click="inspect(item.id)">
            <span class="game-title">
              <strong>{{ item.game.club.name }} vs. {{ item.game.club.opponent }}</strong>
              <small>{{ date(item.game.playedOn, item.archivedAt) }} · {{ playCount(item.game.plays.length) }}</small>
            </span>
            <span class="archive-status">{{ archiveLabel(item) }}</span>
            <b>{{ score(item) }}</b><ChevronRight :size="21" />
          </button>
        </div>
      </template>
    </template>
    <template v-else>
      <div class="archive-actions">
        <button class="button light" type="button" @click="inspect('')">
          <ArrowLeft :size="18" /> {{ t("Saison") }} {{ selected.season }}
        </button>
        <button v-if="!selected.game.isDemo && !gameScore(selected.game)?.ended" type="button"
          class="button primary resume-archive" aria-haspopup="dialog" @click="emit('continueGame', selected)">
          {{ t("Fortsetzen") }} <ChevronRight :size="18" />
        </button>
        <button class="button light" type="button" @click="showAnalysis = !showAnalysis">
          {{ t(showAnalysis ? "Verlauf" : "Analyse") }}
        </button>
        <button class="button light" type="button" aria-haspopup="dialog" @click="emit('report', selected)">
          <Printer :size="18" /> {{ t("Spielbericht") }}
        </button>
        <button class="button light" type="button" @click="emit('export', selected)">
          <ArrowDownToLine :size="18" /> {{ t("Spiel als CSV") }}
        </button>
        <button type="button" class="button light" aria-haspopup="dialog" @click="transferring = true">
          <ArrowLeftRight :size="18" /> {{ t("Übertragen") }}
        </button>
      </div>
      <div class="archive-match">
        <div>
          <h2 ref="heading" tabindex="-1">{{ selected.game.club.name }} vs. {{ selected.game.club.opponent }}</h2>
          <p>{{ t(gameScore(selected.game)?.ended ? "Spiel beendet" : "Spielstand beim Archivieren") }} · {{ date(selected.game.playedOn, selected.archivedAt) }}</p>
        </div>
        <strong>{{ score(selected) }}</strong>
      </div>
      <GameAnalysis v-if="showAnalysis" :state="gameScore(selected.game)" :plays="selected.game.plays" :club="selected.game.club" :roster="selected.game.roster" />
      <div v-else class="archive-comparison">
        <div v-for="stat in comparison" :key="stat.label">
          <small>{{ t(stat.label) }}</small>
          <b>{{ stat.home }} <span>/</span> {{ stat.away }}</b>
        </div>
      </div>
      <GameLog v-if="!showAnalysis" :key="selected.id" :plays="selected.game.plays" :adjustments="selected.game.adjustments" :roster="selected.game.roster" :club="selected.game.club" />
    </template>
  </div>
</template>

<style scoped>
.season-panel {
  display: grid;
  gap: 16px;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
}
.season-controls, .archive-actions, .season-controls form, .archive-match {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}
.season-controls { align-items: flex-end; justify-content: flex-start; }
.season-controls > .button:first-of-type { margin-left: auto; }
.season-controls form { align-items: flex-end; gap: 6px; }
.season-controls label { display: grid; gap: 5px; font-size: 13px; font-weight: 650; color: var(--muted); }
.season-controls select, .season-controls input {
  min-height: 46px;
  border: 1px solid var(--line);
  padding: 8px 12px;
  font-size: 16px;
  font-weight: 650;
  min-width: 120px;
  max-width: 184px;
  border-radius: 8px;
}
.season-controls .button { min-height: 46px; }
.season-summary, .archive-match {
  background: var(--club-primary);
  color: var(--on-primary);
  padding: clamp(16px, 2vw, 24px);
  border-radius: 14px;
}
.season-summary, .archive-comparison {
  display: grid;
  grid-template-columns: 1fr 1fr 1.3fr 1.3fr;
  gap: 15px;
}
.season-summary div, .archive-comparison div {
  display: grid;
  align-content: space-between;
  gap: 5px;
}
.season-summary small, .archive-comparison small, .season-game small { font-size: 13px; font-weight: 600; }
.season-summary strong, .archive-match strong {
  font: 700 clamp(32px, 4vw, 46px)/1 var(--sport-type);
  white-space: nowrap;
}
.season-games { display: grid; gap: 10px; }
.season-toolbar, .season-tabs { display: flex; align-items: center; gap: 8px; }
.season-toolbar { justify-content: space-between; flex-wrap: wrap; }
.season-tabs { gap: 2px; padding: 3px; border-radius: 10px; background: var(--surface-soft); }
.season-tabs button {
  min-height: 46px; padding: 0 clamp(10px, 2vw, 22px); border-radius: 8px;
  color: var(--ink); font-size: 15px; font-weight: 650;
}
.season-tabs button[aria-pressed="true"] { background: var(--club-primary); color: var(--on-primary); }
.season-toolbar .button { min-height: 48px; }
.season-game.current-game { box-shadow: inset 5px 0 var(--club-primary); }
.season-game {
  display: grid;
  grid-template-columns: 1fr auto minmax(95px, auto) auto;
  align-items: center;
  gap: 15px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
  color: var(--ink);
  text-align: left;
  scroll-margin-top: 85px;
}
.season-game .game-title, .archive-match div {
  min-width: 0;
  overflow-wrap: anywhere;
}
.season-game .game-title { display: grid; gap: 5px; font-size: 17px; }
.season-game small, .archive-status, .archive-comparison small { color: var(--muted); }
.archive-status { font-weight: 600; font-size: 14px; }
.season-game b, .archive-comparison b {
  font: 700 28px/1 var(--sport-type);
  white-space: nowrap;
}
.season-game b { text-align: end; }
.archive-match h2 { margin: 0; font: 700 clamp(24px, 3vw, 36px)/1.1 var(--sport-type); color: inherit; }
.archive-match p { margin: 8px 0 0; }
.archive-comparison {
  grid-template-columns: repeat(6, minmax(0, 1fr));
  border: 1px solid var(--line);
  background: var(--surface);
  border-radius: 12px;
  padding: 16px;
}
.archive-comparison b span { font-size: .75em; color: var(--muted); }
.season-empty {
  display: grid;
  justify-items: center;
  gap: 12px;
  padding: clamp(20px, 5vw, 56px) 15px;
  border: 1px solid var(--line);
  background: var(--surface);
  border-radius: 14px;
  text-align: center;
}
.season-empty h2 { margin: 0; font: 700 30px/1.1 var(--sport-type); }
.season-empty p { max-width: 44ch; color: var(--muted); margin: 0 0 12px; }
@media (max-width: 860px) {
  .archive-comparison { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .season-summary { grid-template-columns: 1fr 1fr; }
}
@media (max-width: 650px) {
  .season-controls > .button:first-of-type, .season-controls > .button { margin-left: 0; flex: 1 1 auto; }
  .season-game {
    grid-template-columns: minmax(0, 1fr) auto 18px;
    grid-template-areas: "title points icon" "status points icon";
    padding: 12px;
    gap: 6px;
  }
  .season-game .game-title { grid-area: title; font-size: 15px; }
  .season-game b { grid-area: points; }
  .season-game svg { grid-area: icon; }
  .archive-status { grid-area: status; font-size: 13px; }
  .archive-comparison { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 520px) {
  .season-tabs { flex: 1 1 288px; display: grid; grid-template-columns: 1fr auto 1fr; }
  .season-tabs button { font-size: 14px; padding-inline: 5px; }
}
</style>

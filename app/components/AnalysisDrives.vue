<script setup lang="ts">
import { ChevronRight, ListOrdered } from "@lucide/vue";
import { clockLabel, spotLabel, type Play, type Team, type State } from "#shared/game";
import type { AnalysisPeriod } from "#shared/analysis";
import { gameDrives, scoringSummary, type Drive } from "#shared/drives";
import { periodText } from "#shared/play-report";
import type { GameSnapshot } from "#shared/storage";

const props = defineProps<{
  club: GameSnapshot["club"];
  plays: Play[];
  events: Play[];
  state?: State;
  period: AnalysisPeriod;
}>();
const emit = defineEmits<{ inspect: [title: string, group: Play[]] }>();
const { t, playCount } = useMidfieldI18n();
const filter = defineModel<Team | "all">("team", { required: true });
const scores = computed(() => scoringSummary(props.plays, props.state, props.period));
const selected = computed(() => new Set(props.events.map((play) => play.id)));
const included = computed(() => gameDrives(props.plays, props.state)
  .filter((drive) => drive.group.some((play) => selected.value.has(play.id))).reverse());
const drives = computed(() => included.value.filter((drive) => filter.value === "all" || drive.team === filter.value));
const spanning = computed(() => drives.value.some((drive) => drive.group.some((play) => !selected.value.has(play.id))));
// On a narrow display, start at the latest overtime rather than hiding
// the most recent scoring round beyond the fold.
const strip = ref<HTMLElement>();
function showLatestPeriod() {
  const box = strip.value;
  if (box) box.scrollLeft = box.scrollWidth - box.clientWidth;
}
onMounted(showLatestPeriod);
watch(() => scores.value.columns.length, showLatestPeriod, { flush: "post" });
const teamName = (side: Team) => side === "home" ? props.club.short : props.club.opponentShort;
const signed = (value: number) => value > 0 ? "+" + value : String(value);
function title(drive: Drive) {
  return teamName(drive.team) + " · " + (drive.shootout
    ? periodText(drive.first.before) + " · 2-Point" : "Drive " + drive.number);
}
function when(drive: Drive) {
  const { before } = drive.first;
  return periodText(before) + (before.overtime || before.untimed ? "" : " · " + clockLabel(before.clock));
}
function elapsed(drive: Drive) {
  if (drive.seconds === null) return drive.first.before.overtime ? t("Ohne Uhr") : "—";
  return (drive.estimated ? "≈ " : "") + clockLabel(drive.seconds);
}
</script>

<template>
  <section class="report-section period-board" :aria-label="t('Punkte nach Quarter')">
    <div class="score-grid">
      <div class="score-column score-teams">
        <small>{{ t("Team") }}</small>
        <b>{{ club.short }}</b>
        <b>{{ club.opponentShort }}</b>
      </div>
      <div ref="strip" class="score-periods">
        <button v-for="column in scores.columns" :key="column.label" type="button" class="score-column"
          :aria-label="column.label + ' · ' + club.short + ' ' + column.home + ' · ' + club.opponentShort + ' ' + column.away"
          :disabled="!column.scoring.length" aria-haspopup="dialog"
          @click="emit('inspect', t('Scores') + ' · ' + column.label, column.scoring)">
          <small>{{ column.label }}</small>
          <b>{{ column.started ? column.home : "–" }}</b>
          <b>{{ column.started ? column.away : "–" }}</b>
        </button>
      </div>
      <button type="button" class="score-column score-total"
        :disabled="!scores.scoring.length" aria-haspopup="dialog"
        :aria-label="t('Punktespielzüge anzeigen')" @click="emit('inspect', t('Scores'), scores.scoring)">
        <small>{{ t("Summe") }} <ListOrdered :size="14" /></small>
        <b>{{ scores.total.home }}</b>
        <b>{{ scores.total.away }}</b>
      </button>
    </div>
    <p v-if="scores.adjustment.home || scores.adjustment.away" class="report-note">
      {{ t("Punkte ohne Spielzug") }} · {{ club.short }} {{ signed(scores.adjustment.home) }} ·
      {{ club.opponentShort }} {{ signed(scores.adjustment.away) }}
    </p>
  </section>
  <section class="report-section drive-report">
    <header>
      <h2>Drives · {{ drives.length }}</h2>
      <div class="team-filter" role="group" :aria-label="t('Drives filtern')">
        <button v-for="side in ['all', 'home', 'away'] as const" :key="side" type="button"
          :aria-pressed="filter === side" @click="filter = side">
          {{ side === "all" ? t("Alle") : teamName(side) }}
        </button>
      </div>
    </header>
    <p v-if="spanning" class="report-note">{{ t("Drives über mehrere Quarter werden vollständig angezeigt.") }}</p>
    <ol v-if="drives.length" class="drive-list">
      <li v-for="drive in drives" :key="drive.first.id">
        <button type="button" class="drive-row" aria-haspopup="dialog"
          @click="emit('inspect', title(drive), drive.group)">
          <span class="drive-name">
            <b>{{ title(drive) }}</b>
            <small>{{ when(drive) }}</small>
          </span>
          <span v-if="!drive.shootout" class="drive-map">
            <span class="drive-track" aria-hidden="true">
              <i :class="{ backwards: drive.yards < 0 }"
                :style="{ left: Math.min(drive.start, drive.end) + '%', width: Math.abs(drive.yards) + '%' }" />
            </span>
            <small>{{ spotLabel(drive.start) }} → {{ drive.end === 100 ? "TD" : spotLabel(drive.end) }}</small>
          </span>
          <span v-else class="drive-map"><small>{{ t("Serie {series}/2", { series: drive.first.before.overtime?.series ?? 1 }) }}</small></span>
          <span class="drive-numbers">
            <b>{{ drive.shootout ? "2-Point" : drive.yards + " Yds" }}</b>
            <small v-if="!drive.shootout">{{ playCount(drive.plays) }} · {{ elapsed(drive) }}</small>
          </span>
          <b class="drive-result" :class="{ scored: drive.scored, current: drive.result === 'Läuft' }">
            {{ t(drive.result) }}
          </b>
          <ChevronRight class="open-drive" :size="18" />
        </button>
      </li>
    </ol>
    <p v-else class="report-note">{{ t("Noch kein Drive für diese Auswahl.") }}</p>
  </section>
</template>

<style scoped>
.score-grid {
  display: grid;
  grid-template-columns: minmax(50px, max-content) minmax(0, 1fr) max-content;
  gap: 8px;
}
.score-periods { display: flex; gap: 5px; overflow-x: auto; }
.score-column {
  flex: 1;
  display: grid;
  grid-template-rows: 18px 30px 30px;
  justify-items: center;
  align-items: center;
  gap: 2px;
  min-width: 46px;
  padding: 6px 10px;
  background: var(--surface-soft);
  color: var(--ink);
  border-radius: 8px;
  font: 700 25px/1 var(--sport-type);
}
.score-column small {
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--muted);
  font: 700 13px/1 "DM Sans", sans-serif;
}
.score-column b { font-weight: inherit; }
.score-teams { padding-left: 0; justify-items: start; background: transparent; }
.score-total { min-width: 108px; color: var(--on-primary); background: var(--club-primary); }
.score-total small { color: inherit; }
.app-shell .period-board .score-column:disabled { opacity: 1; background: transparent; color: var(--muted); cursor: default; }
.period-board .report-note { margin: 12px 0 0; }
.team-filter { display: flex; gap: 4px; flex-wrap: wrap; }
.team-filter button {
  min-height: 44px;
  min-width: 64px;
  border-radius: 8px;
  background: var(--surface-soft);
  color: var(--ink);
  font: 700 14px/1 "DM Sans", sans-serif;
  padding: 0 14px;
}
.team-filter button[aria-pressed="true"], .drive-result.scored {
  background: var(--club-primary);
  color: var(--on-primary);
}
.drive-list { list-style: none; padding: 0; margin: 0; }
.drive-list li + li { border-top: 1px solid var(--line); }
.drive-row {
  display: grid;
  width: 100%;
  grid-template-columns: 1.1fr minmax(90px, 2fr) 1.25fr 1.12fr auto;
  align-items: center;
  min-height: 74px;
  gap: clamp(8px, 2vw, 36px);
  padding: 12px 0;
  color: var(--ink);
  text-align: left;
  background: transparent;
  font-size: 16px;
}
.drive-row:active, .drive-row:focus-visible { background: var(--surface-soft); }
.drive-name, .drive-numbers, .drive-map { display: grid; gap: 5px; }
.drive-row small { font-size: 13px; font-weight: 600; color: var(--muted); }
.drive-map { gap: 8px; }
.drive-track {
  position: relative;
  height: 12px;
  border-radius: 2px;
  background: repeating-linear-gradient(to right, var(--line) 0 1px, transparent 1px 10%), var(--surface-soft);
  border-right: 1px solid var(--line);
}
.drive-track::before {
  content: "";
  position: absolute;
  left: 50%;
  height: 100%;
  width: 1px;
  background: var(--muted);
}
.drive-track i {
  position: absolute;
  height: 100%;
  min-width: 1px;
  border: 1px solid var(--ink);
  border-radius: 3px;
  background: var(--club-secondary);
}
.drive-track i.backwards { background: var(--ink); }
.drive-result {
  border-radius: 7px;
  justify-self: end;
  font-size: 14px;
  color: var(--ink);
  background: var(--surface-soft);
  padding: 8px 11px;
  text-align: center;
}
.drive-result.current { background: var(--club-secondary); color: var(--on-secondary); }
@media (max-width: 820px) {
  .drive-row { font-size: 15px; grid-template-columns: 1fr 1.4fr 1.05fr 1fr auto; gap: 9px; }
  .drive-result { padding: 7px; }
}
@media (max-width: 640px) {
  .score-grid { gap: 5px; grid-template-columns: minmax(40px, max-content) minmax(0, 1fr) max-content; }
  .score-periods { gap: 3px; }
  .score-column { min-width: 44px; padding-inline: 3px; font-size: 22px; }
  .score-total { min-width: 64px; }
  .score-total svg { display: none; }
  .drive-row {
    grid-template-columns: 1fr auto auto;
    grid-template-areas: "team outcome icon" "map gain icon";
    gap: 14px 8px;
  }
  .drive-name { grid-area: team; }
  .drive-numbers { grid-area: gain; text-align: right; }
  .drive-map { grid-area: map; }
  .drive-result { grid-area: outcome; }
  .open-drive { grid-area: icon; }
}
@media (max-width: 390px) {
  .period-board { padding: 9px 6px; }
  .score-column { padding-inline: 1px; }
  .score-grid, .score-periods { gap: 2px; }
  .score-total { min-width: 50px; }
  .score-column small { font-size: 12px; }
  .drive-row { font-size: 14px; gap: 10px 6px; }
  .drive-row small { font-size: 12px; }
}
</style>

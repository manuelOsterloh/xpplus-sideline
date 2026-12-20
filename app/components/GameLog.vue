<script setup lang="ts">
import { ChevronDown, ListChecks, Pencil, RotateCcw, Search, X } from "@lucide/vue";
import { checkAreas, followUp, reviewQueue, type ReviewQueue, type ReviewSection } from "#shared/checklist";
import { logFilters, type LogFilters } from "~/utils/match-filters";
import type { Play } from "#shared/game";
import type { GameSnapshot, StoredPlayer } from "#shared/storage";
import { filterPlayLog, playLog, type GameAdjustment } from "#shared/play-log";
import { describeEntries, matchesEntry } from "#shared/play-report";

const props = defineProps<{
  plays: Play[];
  adjustments: GameAdjustment[];
  club: GameSnapshot["club"];
  roster: StoredPlayer[];
  editable?: boolean;
  subset?: boolean;
  filters?: LogFilters;
}>();
const emit = defineEmits<{ review: [play: Play, section?: ReviewSection, queue?: ReviewQueue]; resume: [] }>();
const { t, locale } = useMidfieldI18n();
const controls = props.filters ?? reactive(logFilters());
const { checking, area, filter, period, search, limit } = toRefs(controls);
const checkId = useId();
const narrowed = computed(() => filter.value !== "all" || !!period.value || !!search.value || checking.value);
const entries = computed(() => playLog(props.plays, props.adjustments));
const hasChallenges = computed(() => entries.value.some((entry) => entry.type === "challenge"));
const rows = computed(() => describeEntries(entries.value, props.club, props.roster, locale.value));
const periods = computed(() => [...new Set(rows.value.map((row) => row.period))].reverse());
const pending = computed(() => !!props.plays.at(-1)?.autoYardsPending);
const filtered = computed(() => {
  const relevant = new Set(filterPlayLog(entries.value, filter.value));
  return rows.value.filter((row) => relevant.has(row.entry) &&
    (!period.value || row.period === period.value) && matchesEntry(row, search.value));
});
const checklist = computed(() => followUp(filtered.value.flatMap((row) => row.play ? [row.play] : [])));
function omissions(play: Play) {
  return (checklist.value.rows.get(play.id) ?? []).filter((item) => area.value === "all" || item.area === area.value);
}
const matched = computed(() => checking.value
  ? filtered.value.filter((row) => row.play && omissions(row.play).length) : filtered.value);
function review(play: Play) {
  if (!checking.value) return emit("review", play);
  const plays = matched.value.flatMap(row => row.play ? [row.play] : []);
  emit("review", play, omissions(play)[0]?.section, reviewQueue(plays, play.id, area.value));
}
function toggleCheck() {
  checking.value = !checking.value;
  area.value = "all";
}
watch([filter, period, search, checking, area], () => { limit.value = 40; });
watch(hasChallenges, (available) => {
  if (!available && filter.value === "challenges") filter.value = "all";
}, { immediate: true });
watch(periods, (values) => {
  if (period.value && !values.includes(period.value)) period.value = "";
}, { immediate: true });
function clear() {
  Object.assign(controls, logFilters());
}
</script>

<template>
  <section class="panel history-panel" :aria-label="t('Play-by-Play')">
    <div v-if="!subset" class="log-head">
      <h2>{{ t("Play-by-Play") }} <span aria-live="polite">{{ matched.length }} / {{ entries.length }}</span></h2>
      <div class="log-actions">
        <button v-if="plays.length" type="button" class="button light log-check"
          :aria-expanded="checking" :aria-controls="checkId" @click="toggleCheck">
          <ListChecks :size="19" /> {{ t("Prüfliste") }} · {{ checklist.rows.size }}
        </button>
        <button v-if="narrowed && (matched.length || checking)" class="button light" type="button" @click="clear">
          <RotateCcw :size="17" /> {{ t("Filter löschen") }}
        </button>
        <slot name="history" />
      </div>
    </div>
    <div v-if="!subset" class="log-controls">
      <div class="log-filters" role="group" :aria-label="t('Spielzüge filtern')">
        <button
          v-for="item in [
            { id: 'all', name: t('Alle') },
            { id: 'home', name: club.short },
            { id: 'away', name: club.opponentShort },
            { id: 'scoring', name: t('Scores') },
            { id: 'timeouts', name: t('Timeouts') },
            ...(hasChallenges ? [{ id: 'challenges', name: 'Challenges' }] : []),
          ]"
          :key="item.id"
          type="button"
          :aria-pressed="filter === item.id"
          @click="filter = item.id"
        >{{ item.name }}</button>
      </div>
      <select v-if="periods.length > 1" v-model="period" :aria-label="t('Quarter')">
        <option value="">{{ t("Alle Quarter") }}</option>
        <option v-for="value in periods" :key="value" :value="value">{{ value }}</option>
      </select>
      <div class="log-search">
        <Search :size="18" />
        <input v-model="search" type="search" :aria-label="t('Spielzüge suchen')" :placeholder="t('#Nr., Name, Call oder Notiz')" />
        <button v-if="search" type="button" :aria-label="t('Suche löschen')" @click="search = ''"><X :size="18" /></button>
      </div>
    </div>
    <div v-if="!subset" v-show="checking" :id="checkId" class="log-checks">
      <div class="log-filters" role="group" :aria-label="t('Offene Angaben für dieses Spiel')">
        <button type="button" :aria-pressed="area === 'all'" @click="area = 'all'">{{ t("Alle offenen Angaben") }}</button>
        <button v-for="(label, key) in checkAreas" v-show="checklist.counts[key] || area === key" :key="key"
          type="button" :aria-pressed="area === key" @click="area = key">
          {{ t(label) }} · {{ checklist.counts[key] }}
        </button>
      </div>
      <p v-if="editable && matched.length">{{ t("Die Prüfliste ist optional. Du kannst unvollständige Spielzüge jederzeit ergänzen.") }}</p>
    </div>
    <div v-if="!matched.length && checking && filtered.length" class="log-empty">
      <p role="status">{{ t("Erledigt. Für diesen Bereich sind alle Angaben vollständig.") }}</p>
      <button type="button" class="button light" @click="toggleCheck">{{ t("Play-by-Play") }}</button>
    </div>
    <div v-else-if="!matched.length" class="log-empty">
      <p>{{ t(entries.length ? "Keine Spielzüge für diesen Filter." : "Dein erster Spielzug startet hier.") }}</p>
      <button v-if="entries.length && !checking" type="button" class="button light" @click="clear">{{ t("Filter löschen") }}</button>
      <button v-else-if="editable && !entries.length" type="button" class="button primary" @click="emit('resume')">{{ t("Erfassen") }}</button>
    </div>
    <ol v-else class="log-list">
      <li v-for="row in matched.slice(0, limit)" :key="row.id" :class="{ 'can-edit': editable }">
        <div class="log-when"><b>{{ row.period }}</b> {{ row.time }}</div>
        <strong class="log-team">{{ row.team }}</strong>
        <div class="log-situation">{{ row.situation }}<small>{{ row.spot }}</small></div>
        <div class="log-main">
          <strong>{{ row.title }}</strong>
          <span v-if="row.facts">{{ row.facts }}</span>
          <small v-if="checking && row.play" class="log-gaps">
            {{ t("Noch offen") }} · {{ omissions(row.play).map((item) => t(item.label)).join(" · ") }}
          </small>
          <small v-for="(fact, index) in row.detail" :key="index">{{ fact }}</small>
        </div>
        <strong class="log-gain">{{ row.yards }} <small v-if="row.yards !== '—'">Yds</small></strong>
        <div class="log-outcome">
          <span :class="{ significant: row.score || row.play?.autoYardsPending || row.play?.turnover || row.play?.firstDown }">{{ row.outcome }}</span>
          <b v-if="row.score">{{ row.score }}</b>
        </div>
        <div v-if="editable" class="log-edit">
          <button v-if="row.play?.autoYardsPending" type="button" class="button primary" @click="emit('resume')">
            {{ t("Spot") }}
          </button>
          <button v-else-if="row.play" type="button" class="button light review-play" :disabled="pending" @click="review(row.play)">
            <Pencil :size="15" /><span>{{ t("Prüfen") }}</span>
          </button>
        </div>
      </li>
    </ol>
    <button v-if="matched.length > limit" class="show-more" type="button" @click="limit += 40">
      {{ t("Mehr anzeigen") }} <ChevronDown :size="18" />
    </button>
  </section>
</template>

<style scoped>
.app-shell .history-panel {
  background: var(--surface);
  color: var(--ink);
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 14px;
}
.log-head, .log-controls, .log-filters, .log-search, .log-empty {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.log-head {
  justify-content: space-between;
  padding: 14px 18px 6px;
}
.log-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.log-actions .button { min-height: 46px; gap: 6px; padding-inline: 12px; }
.log-head .log-check[aria-expanded="true"] { color: var(--on-primary); background: var(--club-primary); }
.log-checks { margin: 0 18px 14px; padding-top: 12px; border-top: 1px solid var(--line); }
.log-checks p { color: var(--muted); font-size: 14px; line-height: 1.4; margin: 10px 0 0; }
.log-main small.log-gaps { display: block; color: var(--ink); font-weight: 700; }
.log-head h2 {
  display: flex;
  align-items: center;
  gap: 10px;
  font: 700 27px/1.1 var(--sport-type);
  margin: 0;
}
.log-head h2 span {
  color: var(--muted);
  font: 650 14px "DM Sans", sans-serif;
  white-space: nowrap;
}
.log-controls {
  padding: 10px 18px 16px;
  gap: 10px;
}
.log-filters {
  gap: 5px;
}
.log-filters button, .log-controls select, .log-search {
  border-radius: 8px;
  background: var(--canvas);
  color: var(--ink);
  border: 1px solid var(--line);
  font-weight: 650;
  min-height: 46px;
  padding: 8px 14px;
  font-size: 14px;
}
.log-filters button[aria-pressed="true"] {
  color: var(--on-primary);
  background: var(--club-primary);
  border-color: var(--club-primary);
}
.log-controls select {
  max-width: 144px;
}
.log-search {
  margin-left: auto;
  flex: 1 1 235px;
  max-width: 360px;
  min-width: 0;
  padding: 0 0 0 12px;
  flex-wrap: nowrap;
  color: var(--muted);
  background: var(--surface);
}
.log-search input {
  flex: 1;
  min-width: 0;
  height: 44px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--ink);
  font-size: 16px;
}
.log-search input::-webkit-search-cancel-button { display: none; }
.log-search button {
  width: 44px;
  height: 44px;
  color: var(--ink);
}
.log-list {
  list-style: none;
  margin: 0;
  padding: 0;
}
.log-list li {
  border-top: 1px solid var(--line);
  display: grid;
  gap: 12px;
  align-items: center;
  grid-template-columns: 76px 56px 86px minmax(0, 1fr) 76px minmax(106px, 16%);
  padding: 14px 18px;
  font-size: 14px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.log-list li.can-edit {
  grid-template-columns: 76px 56px 86px minmax(0, 1fr) 76px minmax(106px, 16%) 100px;
}
.log-list li:nth-child(even) { background: color-mix(in srgb, var(--canvas) 56%, var(--surface)); }
.log-list small, .log-when, .log-main span {
  display: block;
  font-size: 13px;
  color: var(--muted);
}
.log-when, .log-situation, .log-outcome { font-variant-numeric: tabular-nums; }
.log-when b, .log-team, .log-gain, .log-outcome b {
  display: block;
  color: var(--ink);
  font: 700 22px/1.1 var(--sport-type);
}
.log-situation { font-weight: 600; }
.log-main strong { font-size: 15px; }
.log-main small, .log-main span { margin-top: 3px; }
.log-gain { white-space: nowrap; text-align: right; }
.log-gain small { display: inline; font: 600 12px "DM Sans", sans-serif; }
.log-outcome {
  display: grid;
  gap: 3px;
  justify-items: start;
  font-weight: 650;
  font-size: 13px;
}
.log-outcome .significant {
  padding: 5px 8px;
  border-radius: 6px;
  background: var(--surface-soft);
}
.log-outcome b { padding-left: 8px; }
.log-edit { text-align: right; }
.log-edit .button { min-width: 48px; min-height: 46px; gap: 6px; padding-inline: 12px; }
.log-empty { justify-content: center; padding: 24px; }
.show-more {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--ink);
  background: var(--surface-soft);
  width: 100%;
  min-height: 52px;
  font-weight: 650;
}
@media (max-width: 899px) {
  .log-list li, .log-list li.can-edit {
    grid-template-columns: 58px 44px minmax(0, 1fr) 1.2fr 68px auto;
    grid-template-areas: "time team situation outcome gain edit" "main main main main main main";
    gap: 8px;
    padding: 14px;
  }
  .log-when { grid-area: time; }
  .log-team { grid-area: team; }
  .log-situation { grid-area: situation; }
  .log-main { grid-area: main; }
  .log-gain { grid-area: gain; }
  .log-outcome { grid-area: outcome; }
  .log-edit { grid-area: edit; }
  .log-main > span { display: inline; margin-left: 8px; }
  .log-controls { gap: 8px; }
  .log-controls select { max-width: 135px; }
  .log-search { max-width: none; }
}
@media (max-width: 620px) {
  .log-controls, .log-head { padding-inline: 10px; }
  .log-head h2 { font-size: 24px; }
  .log-actions { flex: 1 1 100%; }
  .log-actions .button { flex: 1 1 auto; padding-inline: 8px; }
  .log-checks { margin-inline: 10px; }
  .log-filters { width: 100%; }
  .log-filters button { flex: 1 0 auto; padding: 6px 9px; }
  .log-list li, .log-list li.can-edit {
    grid-template-columns: 50px 42px minmax(0, 1fr) auto;
    grid-template-areas: "time team situation gain" "main main main main" "outcome outcome outcome edit";
    gap: 8px;
    padding: 12px;
  }
  .log-outcome { display: flex; align-items: center; flex-wrap: wrap; }
  .log-edit .button { min-height: 44px; }
}
</style>

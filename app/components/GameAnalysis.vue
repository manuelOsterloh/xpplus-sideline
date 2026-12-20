<script setup lang="ts">
import { ChartNoAxesCombined, BookOpen, Users, Goal, Route, ListFilter, Clock3 } from "@lucide/vue";
import { periodEvents, type AnalysisPeriod, type AnalysisView, type AnalysisSide } from "#shared/analysis";
import { statisticalPlays, teamStats, type Play, type State } from "#shared/game";
import { analysisFilters, type AnalysisFilters } from "~/utils/match-filters";
import type { GameSnapshot, StoredPlayer } from "#shared/storage";

const props = defineProps<{
  club: GameSnapshot["club"];
  plays: Play[];
  state?: State;
  roster: StoredPlayer[];
  editable?: boolean;
  filters?: AnalysisFilters;
}>();
const emit = defineEmits<{ review: [play: Play]; resume: [] }>();
const { t } = useMidfieldI18n();
const controls = props.filters ?? reactive(analysisFilters());
const view = defineModel<AnalysisView>("view", { default: "overview" });
const side = defineModel<AnalysisSide>("side", { default: "offense" });
const period = defineModel<AnalysisPeriod>("period", { default: "all" });
const tabs = [
  { id: "overview", label: "Übersicht", icon: ChartNoAxesCombined },
  { id: "calls", label: "Playcalls", icon: BookOpen },
  { id: "players", label: "Players", icon: Users },
  { id: "drives", label: "Drives", icon: Route },
  { id: "special", label: "Specials", icon: Goal },
] as const;
const periods = [
  ["all", "Gesamtes Spiel"], ["first", "1. Halbzeit"], ["second", "2. Halbzeit"],
  ["Q1", "Q1"], ["Q2", "Q2"], ["Q3", "Q3"], ["Q4", "Q4"], ["ot", "Overtime"],
] as const;
const events = computed(() => periodEvents(props.plays, period.value));
const counted = computed(() => statisticalPlays(events.value));
const team = computed(() => side.value === "offense" ? "home" : "away");
const home = computed(() => teamStats(events.value, "home"));
const away = computed(() => teamStats(events.value, "away"));
const pending = computed(() => !!props.plays.at(-1)?.autoYardsPending);
const detail = shallowRef<{ title: string; ids: Set<string> } | null>(null);
const detailPlays = computed(() => props.plays.filter((p) => detail.value?.ids.has(p.id)));
function inspect(title: string, group: Play[]) {
  if (!group.length) return;
  detail.value = { title, ids: new Set(group.map((p) => p.id)) };
}
function review(play: Play) {
  detail.value = null;
  emit("review", play);
}
</script>

<template>
  <div class="game-analysis">
    <div class="analysis-controls">
      <div class="report-tabs" role="group" :aria-label="t('Analysebereich')">
        <button v-for="tab in tabs" :key="tab.id" type="button" :aria-pressed="view === tab.id" @click="view = tab.id">
          <component :is="tab.icon" :size="19" />{{ t(tab.label) }}
        </button>
      </div>
      <label class="period-control">
        <Clock3 :size="19" />
        <select v-model="period" :aria-label="t('Zeitraum')">
          <option v-for="[key, label] in periods" :key="key" :value="key">{{ t(label) }}</option>
        </select>
      </label>
    </div>
    <div v-if="pending" class="report-pending" role="status">
      {{ t("Der letzte Spielzug zählt nach Bestätigung der Ballposition.") }}
      <button v-if="editable" type="button" class="button light" @click="emit('resume')">{{ t("Spot") }}</button>
    </div>
    <AnalysisDrives v-model:team="controls.driveTeam" v-if="view === 'drives' && (events.length || (period === 'all' && state && (state.home || state.away)))"
      :plays="plays" :events="events" :club="club" :state="state" :period="period" @inspect="inspect" />
    <div v-else-if="!events.some((p) => !p.autoYardsPending)" class="report-empty">
      <ListFilter :size="26" />
      <strong>{{ t(period === 'all' ? "Noch keine bestätigten Spielzüge." : "Keine Spielzüge in diesem Zeitraum.") }}</strong>
      <button v-if="period !== 'all'" class="button primary" type="button" @click="period = 'all'">{{ t("Gesamtes Spiel") }}</button>
      <button v-else-if="editable && !pending" class="button primary" type="button" @click="emit('resume')">{{ t("Erfassen") }}</button>
    </div>
    <template v-else>
      <div v-if="view !== 'special'" class="side-controls">
        <div class="report-side" role="group" :aria-label="t('Spielseite')">
          <button type="button" :aria-pressed="side === 'offense'" @click="side = 'offense'">Offense</button>
          <button type="button" :aria-pressed="side === 'defense'" @click="side = 'defense'">Defense</button>
        </div>
        <span>{{ side === "offense" ? club.short + " · Offense" :
          t("{home} Defense gegen {away}", { home: club.short, away: club.opponentShort }) }}</span>
      </div>
      <AnalysisOverview v-if="view === 'overview'" :plays="plays" :events="events" :home="home" :away="away"
        :club="club" :team="team" :period="period" @inspect="inspect" />
      <AnalysisCalls v-else-if="view === 'calls'" :key="team" :filters="controls[team].calls" :events="counted" :team="team" @inspect="inspect" />
      <AnalysisPlayers v-else-if="view === 'players'" :key="team" :filters="controls[team].players" :events="counted" :club="club" :roster="roster"
        :team="team" :period="period" @inspect="inspect" />
      <AnalysisSpecial v-else :events="counted" :club="club" :roster="roster" :home="home" :away="away" @inspect="inspect" />
    </template>
    <FieldlineDialog v-if="detail" wide :title="detail.title + ' · ' + detailPlays.length" @close="detail = null">
      <GameLog :plays="detailPlays" :adjustments="[]" :club="club" :roster="roster" subset
        :editable="editable && !pending" @review="review" />
    </FieldlineDialog>
  </div>
</template>

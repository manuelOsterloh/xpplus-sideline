<script setup lang="ts">
import { ArrowDownToLine } from "@lucide/vue";
import { defenseBox, offenseBox, type AnalysisPeriod } from "#shared/analysis";
import { buildPlayerCsv } from "#shared/export-csv";
import { findPlayers } from "#shared/roster";
import type { GameSnapshot, StoredPlayer } from "#shared/storage";
import { other, type Play, type Team } from "#shared/game";
import type { SideFilters } from "~/utils/match-filters";
import { defenseTable, offenseTable } from "#shared/player-table";

const props = defineProps<{
  club: GameSnapshot["club"];
  events: Play[];
  roster: StoredPlayer[];
  team: Team;
  period: AnalysisPeriod;
  filters: SideFilters["players"];
}>();
const emit = defineEmits<{ inspect: [title: string, group: Play[]] }>();
const { locale, t } = useMidfieldI18n();
const { showAll, query, offenseSort, defenseSort } = toRefs(props.filters);
const exported = ref(false);
function matches<T extends StoredPlayer & { group: Play[] }>(players: T[]) {
  const relevant = showAll.value ? players : players.filter((p) => p.group.length);
  return query.value ? findPlayers(relevant, query.value) : relevant;
}
const offense = computed(() => matches(offenseBox(props.events, props.roster, props.team)));
const defense = computed(() => matches(defenseBox(props.events, props.roster, other(props.team))));
const tables = computed(() => {
  const home = props.team === "home";
  const offenseStats = {
    section: "offense" as const, title: (home ? props.club.short : props.club.opponentShort) + " · Offense",
    sort: offenseSort, table: offenseTable(offense.value, offenseSort.value, locale.value),
    empty: t(query.value ? "Keine Spieler gefunden." : "Noch keine Offense-Werte erfasst."),
  };
  const defenseStats = {
    section: "defense" as const, title: (home ? props.club.opponentShort : props.club.short) + " · Defense",
    sort: defenseSort, table: defenseTable(defense.value, defenseSort.value, locale.value),
    empty: t(query.value ? "Keine Spieler gefunden." : "Noch keine Defense-Credits erfasst."),
  };
  return home ? [offenseStats, defenseStats] : [defenseStats, offenseStats];
});
const exportPlayers = () => {
  const code = [props.club.short, props.club.opponentShort, props.period].join("-").toLowerCase().replace(/[^a-z0-9_-]/g, "");
  downloadText(buildPlayerCsv(props.events, props.roster, props.club, locale.value), "midfield-players-" + code + ".csv");
  exported.value = true;
};
watch([() => props.team, () => props.period], () => { query.value = ""; exported.value = false; });
</script>
<template>
  <div class="report-search">
    <input v-model="query" type="search" :aria-label="t('Spieler suchen')" :placeholder="t('Nummer, Name oder Position')" />
    <label><input v-model="showAll" type="checkbox" />{{ t("Auch ohne Einsatz") }}</label>
    <button class="button light" type="button" :aria-label="t('Spielerstatistik als CSV')" @click="exportPlayers">
      <ArrowDownToLine :size="18" />{{ t("Spieler-CSV") }}
    </button>
  </div>
  <p v-if="exported" class="report-note" role="status">{{ t("CSV-Download für beide Teams im gewählten Zeitraum gestartet.") }}</p>
  <PlayerStatsTable v-for="box in tables" :key="box.section" :title="box.title" :section="box.section"
    :table="box.table" :empty="box.empty" v-model:sort="box.sort.value"
    @inspect="(title, group) => emit('inspect', title, group)" />
  <p class="report-note">{{ t("Die Spieler-CSV enthält beide Teams im gewählten Zeitraum. Spieler ohne erfasste Werte werden ausgelassen.") }}</p>
</template>

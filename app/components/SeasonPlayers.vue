<script setup lang="ts">
import { defenseTable, offenseTable, specialTable, type BoxPlayer, type StatSort } from "#shared/player-table";
import type { Unit } from "#shared/player-lines";
import { findPlayers } from "#shared/roster";
import { unitRows, type SeasonPlayer } from "#shared/season-players";

const props = defineProps<{ players: SeasonPlayer[] }>();
const { t, locale } = useMidfieldI18n();
const query = ref("");
const order = reactive<Record<Unit, StatSort | null>>({ offense: null, defense: null, special: null });
const byGame = ref<StatSort | null>(null);
const detail = shallowRef<{ player: SeasonPlayer; unit: Unit }>();
const gameIndex = ref<number>();
const units = ["offense", "defense", "special"] as const;
const tables = { offense: offenseTable, defense: defenseTable, special: specialTable };
const titles = { offense: "Offense", defense: "Defense", special: "Kicks, Returns und Zusatzversuche" };

function date(day?: string) {
  return day ? new Intl.DateTimeFormat(locale.value, { timeZone: "UTC", dateStyle: "medium" })
    .format(new Date(day + "T12:00:00Z")) : t("Ohne Spieldatum");
}
const visible = computed(() => {
  if (!query.value.trim()) return props.players;
  // Include earlier names, positions and jersey numbers in a season search.
  return props.players.filter((p) => findPlayers(p.records.map((r) => r.line), query.value).length);
});
const boxes = computed(() => {
  const hints = new Map(visible.value.map((p) => {
    const { game } = p.records[0]!;
    return [p.key, !p.linked
      ? [t("Einzelspiel"), game.club.opponentShort, date(game.playedOn)].join(" · ")
      : p.numbers.length > 1 ? p.numbers.map((number) => "#" + number).join(" / ") : ""];
  }));
  return units.flatMap((unit) => {
    const rows = unitRows(visible.value, unit).map((row) => ({ ...row, caption: hints.get(row.statKey) }));
    return rows.length ? [{ unit, table: tables[unit](rows, order[unit], locale.value) }] : [];
  });
});
function showGames(unit: Unit, row: BoxPlayer) {
  const player = visible.value.find((p) => p.key === row.statKey);
  if (!player) return;
  byGame.value = null;
  detail.value = { player, unit };
}
const breakdown = computed(() => {
  if (!detail.value) return;
  const { player, unit } = detail.value;
  const rows = player.records.flatMap(({ game, line }, index) => line.groups[unit].length ? [{
    ...line.stats, number: line.number, position: line.position, team: line.team, group: line.groups[unit],
    statKey: String(index), name: game.club.opponent, playedOn: game.playedOn ?? "", caption: date(game.playedOn),
  }] : []);
  return tables[unit](rows, byGame.value, locale.value);
});
const match = computed(() => {
  if (!detail.value || gameIndex.value === undefined) return;
  return detail.value.player.records[gameIndex.value];
});
function close() {
  gameIndex.value = undefined;
  detail.value = undefined;
}
watch(() => props.players, close);
</script>

<template>
  <div class="game-analysis season-players">
    <div v-if="players.length" class="report-search">
      <input v-model="query" type="search" :aria-label="t('Spieler suchen')" :placeholder="t('Nummer, Name oder Position')" />
      <span class="report-note">{{ t("Eigener Kader · Beendete Spiele") }}</span>
    </div>
    <p v-if="!boxes.length" class="report-empty">{{ t(query.trim() ? "Keine Spieler gefunden." : "In den beendeten Spielen sind noch keine eigenen Spielernummern erfasst.") }}</p>
    <PlayerStatsTable v-for="box in boxes" :key="box.unit" :title="t(titles[box.unit])" :section="box.unit"
      :table="box.table" empty="" v-model:sort="order[box.unit]"
      @inspect="(_title, _group, row) => showGames(box.unit, row)" />
    <p class="report-note">{{ t("Sp. zählt Spiele mit Werten im jeweiligen Bereich. Tippe auf einen Spieler für die einzelnen Spiele.") }}</p>
    <p class="report-note">{{ t("Übernommene Profile bleiben bei Nummernwechseln verbunden. Nummern ohne Profil und ältere Einträge ohne Kennung erscheinen pro Spiel. Teamwerte und Spielzüge ohne Nummer stehen in der Spielanalyse.") }}</p>
    <FieldlineDialog v-if="detail && breakdown" wide
      :title="'#' + detail.player.number + ' ' + (detail.player.name || t('Spieler offen'))" @close="close">
      <PlayerStatsTable :section="detail.unit" :title="t(titles[detail.unit])" :table="breakdown"
        empty="" v-model:sort="byGame" @inspect="(_title, _group, row) => gameIndex = Number(row.statKey)" />
      <p class="report-note">{{ t("Tippe auf einen Gegner für die zugehörigen Spielzüge.") }}</p>
      <FieldlineDialog v-if="match" wide
        :title="match.game.club.opponent + ' · ' + date(match.game.playedOn)" @close="gameIndex = undefined">
        <GameLog subset :plays="match.line.groups[detail.unit]" :club="match.game.club" :roster="match.game.roster ?? []" :adjustments="[]" />
      </FieldlineDialog>
    </FieldlineDialog>
  </div>
</template>

<style scoped>
.season-players .report-note { margin: 0; }
.season-players .report-search input { margin: 0; }
</style>

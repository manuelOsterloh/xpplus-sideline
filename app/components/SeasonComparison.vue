<script setup lang="ts">
import type { SeasonStats } from "#shared/season";

const props = defineProps<{ report: SeasonStats }>();
const { t, locale } = useMidfieldI18n();
const average = computed(() => new Intl.NumberFormat(locale.value, { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
function teamColumn(side: "home" | "away") {
  const { games, sums } = props.report;
  const stats = sums[side];
  const format = (n: number, divisor = games.length) => divisor ? average.value.format(n / divisor) : "—";
  const rate = (made: number, total: number) => total ? Math.round((100 * made) / total) + " %" : "—";
  return [
    format(games.reduce((points, game) => points + game.score[side], 0)),
    format(stats.yards),
    format(stats.rushYards),
    format(stats.passYards),
    format(stats.firstDowns),
    format(stats.turnovers),
    format(stats.penaltyYards),
    format(stats.yards, stats.plays),
    rate(stats.completions, stats.attempts),
    rate(stats.thirdMade, stats.thirdAttempts),
    rate(stats.fourthMade, stats.fourthAttempts),
    rate(stats.redzoneScored, stats.redzone),
  ];
}
const labels = [
  "Punkte pro Spiel", "Yards pro Spiel", "Lauf-Yards pro Spiel", "Pass-Yards pro Spiel", "First Downs pro Spiel",
  "Ballverluste pro Spiel", "Straf-Yards pro Spiel", "Yards pro Spielzug", "Passquote",
  "3rd Down Conversions", "4th Down Conversions", "Red Zone Scoring",
];
const rows = computed(() => {
  const home = teamColumn("home");
  const away = teamColumn("away");
  return labels.map((label, index) => ({ label, home: home[index], away: away[index] }));
});
</script>

<template>
  <div class="season-comparison">
    <table>
      <caption>{{ t("Nur beendete Spiele. Quoten basieren auf allen Versuchen der Saison.") }}</caption>
      <thead>
        <tr><th scope="col">{{ t("Teamvergleich") }}</th><th scope="col">{{ t("Eigenes Team") }}</th><th scope="col">{{ t("Gegner") }}</th></tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.label">
          <th scope="row">{{ t(row.label) }}</th><td>{{ row.home }}</td><td>{{ row.away }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.season-comparison {
  color: var(--ink);
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 12px;
  overflow: hidden;
}
.season-comparison table { border-collapse: collapse; width: 100%; table-layout: fixed; }
.season-comparison caption {
  padding: 14px;
  text-align: left;
  font-size: 15px;
  color: var(--muted);
  white-space: normal;
}
.season-comparison :is(th, td) {
  white-space: normal;
  padding: 10px clamp(8px, 2vw, 24px);
  text-align: end;
  border-top: 1px solid var(--line);
  color: var(--ink);
  font-size: clamp(14px, 2vw, 16px);
  font-weight: 600;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.season-comparison th:first-child { width: 49%; text-align: start; }
.season-comparison thead th { background: var(--surface-soft); font-weight: 700; }
.season-comparison td { font: 700 clamp(20px, 3vw, 24px)/1 var(--sport-type); font-variant-numeric: tabular-nums; }
</style>

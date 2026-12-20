<script setup lang="ts">
import { translate } from "#shared/i18n";
import type { MatchReportData } from "#shared/match-report";

const props = defineProps<{ report: MatchReportData; names: boolean }>();
const t = (name: string) => translate(props.report.locale, name);
const club = computed(() => props.report.club);
const hasLeaders = computed(() => props.report.leaders.some((row) => row.home || row.away));
const teams = ["home", "away"] as const;
</script>

<template>
  <article class="match-sheet" :lang="report.locale" :aria-label="t('Spielbericht')"
    :style="{ '--report-primary': club.primary, '--report-secondary': club.secondary, '--report-accent': club.accent }">
    <div class="paper-top">
      <img src="/midfield-logo-black.png" alt="MIDFIELD" />
      <div>
        <strong>{{ t("Spielbericht") }}</strong>
        <span>{{ t("Saison") }} {{ report.season }}<template v-if="report.date"> · {{ report.date }}</template></span>
      </div>
    </div>
    <div class="paper-rule" />
    <div class="score-title">
      <h3>{{ t("Punkte nach Vierteln") }}</h3>
      <span>{{ report.status }}</span>
    </div>
    <table class="score-table" :aria-label="t('Punkte nach Vierteln')">
      <thead>
        <tr>
          <th scope="col">Team</th>
          <th v-for="col in report.columns" :key="col.label" scope="col">{{ col.label }}</th>
          <th scope="col">{{ t("Summe") }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="team in teams" :key="team">
          <th scope="row">
            <div class="paper-team">
              <img v-if="team === 'home' && club.logo" alt="" :src="club.logo" />
              <div><b>{{ team === "home" ? club.short : club.opponentShort }}</b>
                <span>{{ team === "home" ? club.name : club.opponent }}</span></div>
            </div>
          </th>
          <td v-for="col in report.columns" :key="col.label">{{ col[team] }}</td>
          <td>{{ report.total[team] }}</td>
        </tr>
      </tbody>
    </table>

    <div class="report-tables">
      <table v-for="table in report.tables" :key="table.title" :aria-label="table.title">
        <thead>
          <tr>
            <th scope="col">{{ table.title }}</th>
            <th scope="col">{{ club.short }}</th>
            <th scope="col">{{ club.opponentShort }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in table.rows" :key="row.label">
            <th scope="row">{{ row.label }}</th>
            <td>{{ row.home }}</td>
            <td>{{ row.away }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <table v-if="hasLeaders" class="leader-table" :aria-label="t('Bestwerte')">
      <thead>
        <tr>
          <th scope="col">{{ t("Bestwerte") }}</th>
          <th scope="col">{{ club.short }}</th>
          <th scope="col">{{ club.opponentShort }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in report.leaders" :key="row.label">
          <th scope="row">{{ row.label }}</th>
          <td v-for="team in teams" :key="team">
            <template v-if="row[team]">
              <b>#{{ row[team].number }}{{ names && row[team].name ? " " + row[team].name : "" }}</b>
              <span>{{ row[team].line }}</span>
            </template>
            <template v-else>-</template>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-else class="paper-note">{{ t("Noch keine Spielerstatistiken erfasst.") }}</p>
    <footer>
      <p v-if="hasLeaders">{{ t("Spieler mit den meisten Yards je Kategorie und den meisten Tackles inklusive Assists.") }}</p>
      <p v-if="report.notes.length">{{ report.notes.join(" ") }}</p>
    </footer>
  </article>
</template>

<style scoped>
.match-sheet {
  --type: "Barlow Condensed", "Arial Narrow", sans-serif;
  --text: #132d25;
  --subtle: #45554d;
  --stroke: #c6d1ca;
  container-type: inline-size;
  background: #fff;
  color: var(--text);
  font: 500 14px/1.26 "DM Sans", sans-serif;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
  color-scheme: light;
}
.paper-top, .score-title, .paper-team {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.paper-top > img { width: min(30%, 122px); height: auto; }
.paper-top > div { text-align: right; }
.paper-top strong { display: block; font: 700 33px/1 var(--type); }
.paper-top span { display: block; margin-top: 5px; color: var(--subtle); }
.paper-rule {
  background: linear-gradient(90deg, var(--report-primary) 0 64%, var(--report-secondary) 64% 85%, var(--report-accent) 85%);
  height: 6px;
  margin: 14px 0 20px;
}
.score-title h3 { font: 700 25px/1 var(--type); margin: 0; color: var(--text); }
.score-title span { text-align: right; font-weight: 700; }
.match-sheet table {
  width: 100%;
  table-layout: fixed;
  white-space: normal;
  color: var(--text);
  font: inherit;
  font-variant-numeric: tabular-nums;
  border-collapse: collapse;
  border-spacing: 0;
  break-inside: avoid;
}
.match-sheet :is(td, th) {
  text-align: right;
  font: inherit;
  font-weight: 700;
  letter-spacing: 0;
  background: none;
  color: inherit;
  padding: 6px 5px;
  border: none;
  border-bottom: 1px solid var(--stroke);
}
.match-sheet th:first-child { text-align: left; padding-left: 0; }
.match-sheet th[scope="row"] { font-weight: 500; }
.match-sheet thead th {
  font-size: 13px;
  padding-block: 9px;
  border-bottom: 2px solid currentColor;
}
.match-sheet thead th:first-child { font: 700 23px/1 var(--type); }
.match-sheet .score-table { margin-block: 7px 15px; }
.score-table thead th:first-child { font: 700 13px/1.26 "DM Sans", sans-serif; width: 43%; }
.score-table thead th:last-child { width: 12%; }
.score-table td { font: 600 25px/1 var(--type); }
.score-table td:last-child {
  font: 700 44px/1 var(--type);
  padding-block: 7px;
  background: color-mix(in srgb, white 89%, var(--report-primary));
  padding-right: 10px;
}
.paper-team { justify-content: flex-start; gap: 8px; }
.paper-team img { width: 36px; height: 36px; object-fit: contain; }
.paper-team b { display: block; font: 700 24px/1.05 var(--type); }
.paper-team span { font-size: 13px; color: var(--subtle); }
.report-tables { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4%; }
.report-tables th:first-child { width: 48%; }
.match-sheet .leader-table { margin-top: 15px; }
.leader-table th:first-child { width: 20%; }
.leader-table td span { display: block; font-weight: 500; font-size: 13px; color: var(--subtle); }
.leader-table td b { font-size: 15px; font-weight: 700; }
.match-sheet footer, .paper-note {
  padding-top: 12px;
  font: 500 12px/1.4 "DM Sans", sans-serif;
  color: var(--subtle);
  break-inside: avoid;
}
.match-sheet footer p { margin: 0; }
@container (max-width: 615px) {
  .report-tables { grid-template-columns: 1fr; gap: 12px; }
  .score-title { flex-wrap: wrap; gap: 6px; }
  .score-table thead th:first-child { width: 33%; }
  .score-table thead th:last-child { width: 16%; }
  .score-table td:last-child { font-size: 32px; padding-right: 2px; }
  .paper-team img { display: none; }
  .paper-team span { font-size: 12px; }
}
@container (max-width: 420px) {
  .match-sheet :is(td, th) { padding-inline: 2px; }
  .match-sheet thead th { font-size: 12px; }
  .match-sheet thead th:first-child { font-size: 19px; }
  .match-sheet .score-table thead th { font-size: 11px; }
  .score-table td { font-size: 18px; }
  .score-table td:last-child { font-size: 26px; }
  .score-title span { text-align: left; font-size: 13px; }
  .score-table thead th:first-child { width: 28%; }
  .score-table thead th:last-child { width: 19%; }
  .score-table thead th { white-space: nowrap; }
  .paper-top strong { font-size: 27px; }
  .paper-top span { font-size: 12px; }
  .leader-table th:first-child { width: 27%; font-size: 12px; }
  .leader-table td b { font-size: 14px; }
  .leader-table td span { font-size: 12px; }
}
@media print {
  .match-sheet { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  .match-sheet :is(th,td) { padding-block: 5px; }
}
</style>

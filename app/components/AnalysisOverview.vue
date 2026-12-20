<script setup lang="ts">
import { ChevronRight } from "@lucide/vue";
import { acceptedPenalties, clockLabel, teamStats, filterHalf, possessionPlays, redZonePlays,
  statisticalPlays, timeRecorded, type Play, type Team } from "#shared/game";
import type { GameSnapshot } from "#shared/storage";
import { comparisonPlays, offensePlays, successes, rate, type AnalysisPeriod } from "#shared/analysis";

const props = defineProps<{
  club: GameSnapshot["club"];
  plays: Play[];
  events: Play[];
  home: ReturnType<typeof teamStats>;
  away: ReturnType<typeof teamStats>;
  team: Team;
  period: AnalysisPeriod;
}>();
const emit = defineEmits<{ inspect: [title: string, group: Play[]] }>();
const { locale, t, playCount } = useMidfieldI18n();
const stats = computed(() => props[props.team]);
const average = computed(() => new Intl.NumberFormat(locale.value, { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const attempts = (made: number, tries: number) => tries ? made + " / " + tries : "—";
const events = computed(() => offensePlays(props.events, props.team));
const rateLabel = computed(() => t(props.team === "home" ? "Success Rate" : "Stop Rate"));
function effective(p: Play) { return props.team === "home" ? p.success : !p.success; }
const keyStats = computed(() => {
  const s = stats.value;
  const passes = events.value.filter((p) => p.kind === "pass" || p.kind === "spike");
  const effectiveSnaps = events.value.filter(effective);
  const explosive = events.value.filter((p) => p.explosive);
  return [
    { name: t(props.team === "home" ? "Total Offense" : "Yards zugelassen"),
      value: s.plays ? s.yards : "—", unit: "YDS", group: events.value,
      detail: t("{plays} · {average} Yds / Play", { plays: playCount(s.plays), average: s.plays ? average.value.format(Number(s.ypp)) : "—" }) },
    { name: t("Pass Completions"), value: attempts(s.completions, s.attempts), unit: "", group: passes,
      detail: t("{yards} Passing Yards", { yards: s.passYards }) },
    { name: rateLabel.value, value: rate(effectiveSnaps.length, s.plays) ?? "—", unit: "%", group: effectiveSnaps,
      detail: t("{made} von {plays}", { made: effectiveSnaps.length, plays: playCount(s.plays) }) },
    { name: t("Explosive Plays"), value: s.explosive, unit: "", group: explosive,
      detail: t("Run ≥ 10 · Pass ≥ 20 Yards") },
  ];
});
const comparison = computed(() => {
  const groups = { home: comparisonPlays(props.events, "home"), away: comparisonPlays(props.events, "away") };
  const labels = [
    ["Total Yards", "yards"], ["Passing", "passYards"], ["Rushing", "rushYards"],
    ["First Downs", "firstDowns"], ["durch Lauf", "rushingFirstDowns"],
    ["durch Pass", "passingFirstDowns"], ["durch Strafe", "penaltyFirstDowns"],
    ["Turnovers", "turnovers"],
  ] as const;
  return labels.map(([label, key]) => {
    const part = key.endsWith("FirstDowns");
    const cells = (["home", "away"] as const).map((side) => {
      const team = side === "home" ? props.club.short : props.club.opponentShort;
      const title = team + " · " + (part ? "First Downs " : "") + t(label);
      return { side, title, value: props[side][key], group: groups[side][key] };
    });
    return { label: t(label), key, part, cells };
  });
});
function share(home: number, away: number) {
  return home + away > 0 ? 100 * home / (home + away) : 0;
}
const situations = computed(() => {
  const s = stats.value;
  const teamPlays = statisticalPlays(props.events).filter((p) => p.before.possession === props.team && p.before.phase !== "try");
  const fieldGoals = teamPlays.filter((p) => p.kind === "fieldgoal");
  const timed = possessionPlays(props.events, props.team);
  const zone = redZonePlays(props.events, props.team);
  const attemptsAt = (down: number) => events.value.filter((p) => p.before.down === down && p.conversionEligible !== false);
  return [
    ["3rd Down Conversions", attempts(s.thirdMade, s.thirdAttempts), attemptsAt(3)],
    ["4th Down Conversions", attempts(s.fourthMade, s.fourthAttempts), attemptsAt(4)],
    ["Red Zone Scoring", attempts(s.redzoneScored, s.redzone), zone],
    ["Strafen / Yards", s.penaltyCount + " / " + s.penaltyYards, props.events.filter((p) => acceptedPenalties(p, props.team).length)],
    ["NCAA Pass Efficiency", s.attempts ? average.value.format(Number(s.rating)) : "—",
      events.value.filter((p) => p.kind === "pass" || p.kind === "spike")],
    ["Erfasste Possession-Zeit", s.timeRecorded ? clockLabel(s.possession) : "—", timed.filter(timeRecorded)],
    ["Field Goals", attempts(fieldGoals.filter((p) => p.result === "good").length, fieldGoals.length), fieldGoals],
    ["Punts / Brutto-Yards", s.punts ? s.punts + " / " + (s.unmeasuredPunts ? "—" : s.puntYards) : "—",
      teamPlays.filter((p) => p.kind === "punt")],
  ] as const;
});
const missingTime = computed(() => possessionPlays(props.events, props.team).filter((p) => !timeRecorded(p)));
const halves = computed(() => (["first", "second"] as const).map((half) => {
  const snaps = filterHalf(props.plays, half);
  const stats = teamStats(snaps, props.team);
  const count = successes(offensePlays(snaps, props.team));
  return { half, stats, percent: rate(props.team === "home" ? count : stats.plays - count, stats.plays) };
}));
</script>
<template>
  <div class="report-metrics">
    <button v-for="metric in keyStats" :key="metric.name" type="button" class="report-metric"
      :disabled="!metric.group.length" @click="emit('inspect', metric.name, metric.group)">
      <span>{{ metric.name }} <ChevronRight v-if="metric.group.length" :size="17" /></span>
      <strong>{{ metric.value }}<small v-if="metric.value !== '—'">{{ metric.unit }}</small></strong>
      <span>{{ metric.detail }}</span>
    </button>
  </div>
  <div class="report-pair">
    <section class="report-section">
      <header><h2>{{ t("Teamvergleich") }}</h2></header>
      <div class="report-versus">
        <b>{{ club.short }}</b>
        <b>{{ club.opponentShort }}</b>
      </div>
      <div v-for="{ label, key, cells, part } in comparison" :key="key" class="report-compare" :class="{ part }">
        <div class="compare-cells">
          <button v-for="cell in cells" :key="cell.side" type="button" aria-haspopup="dialog"
            :disabled="!cell.group.length" :aria-label="cell.title + ' · ' + cell.value"
            @click="emit('inspect', cell.title, cell.group)">
            <b>{{ cell.value }}</b> <ChevronRight v-if="cell.group.length" :size="14" />
          </button>
          <span>{{ label }}</span>
        </div>
        <div v-if="!part" class="report-track" aria-hidden="true">
          <template v-if="home[key] >= 0 && away[key] >= 0 && home[key] + away[key] > 0">
            <i :style="{ width: share(home[key], away[key]) + '%' }"></i>
            <i :style="{ width: share(away[key], home[key]) + '%' }"></i>
          </template>
        </div>
      </div>
    </section>
    <section class="report-section">
      <header><h2>{{ t("Situational Football") }}</h2><b>{{ team === "home" ? club.short : club.opponentShort }}</b></header>
      <div class="report-situations">
        <button v-for="[label, value, group] in situations" :key="label" type="button" aria-haspopup="dialog"
          :disabled="!group.length" @click="emit('inspect', t(label), group)">
          <span>{{ t(label) }}</span><strong>{{ value }}</strong><ChevronRight v-if="group.length" :size="16" />
        </button>
      </div>
      <div v-if="stats.timePlays" class="time-coverage">
        <span>{{ t("Zeit erfasst · {count}/{total}", { count: stats.timeRecorded, total: stats.timePlays }) }}
          <small v-if="stats.timeEstimated">{{ t("{count} davon geschätzt", { count: stats.timeEstimated }) }}</small>
        </span>
        <button v-if="missingTime.length" type="button" class="button light" aria-haspopup="dialog"
          @click="emit('inspect', t('Fehlende Zeiten'), missingTime)">
          {{ t("Zeiten prüfen") }} <ChevronRight :size="15" />
        </button>
      </div>
    </section>
  </div>
  <section v-if="period === 'all'" class="report-section">
    <header><h2>{{ t("Halftime Adjustments") }}</h2><span>{{ rateLabel }}</span></header>
    <div class="report-halves">
      <div v-for="row in halves" :key="row.half">
        <b>{{ t(row.half === "first" ? "1. Halbzeit" : "2. Halbzeit") }}</b>
        <span>{{ playCount(row.stats.plays) }}</span>
        <span>{{ row.stats.plays ? average.format(Number(row.stats.ypp)) : "—" }} Yds / Play</span>
        <strong>{{ row.percent == null ? "—" : row.percent + " %" }}</strong>
      </div>
    </div>
  </section>
  <p class="report-note">{{ t("Erfolg ab 50 % der Distanz im ersten Down, 70 % im zweiten und 100 % im dritten oder vierten. Ein Ballverlust zählt als Misserfolg.") }}</p>
</template>

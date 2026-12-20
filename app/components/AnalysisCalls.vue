<script setup lang="ts">
import { ChevronRight, RotateCcw } from "@lucide/vue";
import { callBreakdown, passingDetails, rate, successes, sumYards } from "#shared/analysis";
import type { SideFilters } from "~/utils/match-filters";
import { categories } from "#shared/playbook";
import { downText } from "#shared/play-report";
import type { Play, Team } from "#shared/game";

const props = defineProps<{ events: Play[]; team: Team; filters: SideFilters["calls"] }>();
const emit = defineEmits<{ inspect: [title: string, group: Play[]] }>();
const { t, locale, playCount } = useMidfieldI18n();
const { category, term, byCall, down, distance } = toRefs(props.filters);
const average = computed(() => new Intl.NumberFormat(locale.value, { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const format = (n: number | null) => n === null ? "—" : average.value.format(n);
const callName = (name: string) => name === "Nicht erfasst" ? t(name) : name;
const all = computed(() => callBreakdown(props.events, props.team, category.value, down.value, distance.value, byCall.value));
const rows = computed(() => all.value.filter((row) => !term.value || row.name === term.value));
const group = computed(() => rows.value.flatMap((row) => row.group));
const air = computed(() => passingDetails(group.value));
const resultLabel = computed(() => t(props.team === "home" ? "Success Rate" : "Stop Rate"));
function percent(made: number, tries: number) {
  const value = rate(props.team === "home" ? made : tries - made, tries);
  return value == null ? "—" : value + " %";
}
const directions = computed(() => ["Links", "Mitte", "Rechts"].map((direction) => {
  const snaps = group.value.filter((p) => p.direction === direction);
  return { direction, snaps, yards: sumYards(snaps), percent: percent(successes(snaps), snaps.length) };
}));
const missing = computed(() => group.value.length - directions.value.reduce((n, d) => n + d.snaps.length, 0));
function reset() {
  category.value = props.team === "home" ? "formation" : "alignment";
  term.value = "";
  down.value = 0;
  distance.value = "all";
}
watch(category, () => { term.value = ""; });
watch(all, (rows) => { if (!rows.some((row) => row.name === term.value)) term.value = ""; }, { immediate: true });
</script>
<template>
  <section class="report-section">
    <StatTableFrame :title="t('Playcall-Analyse') + ' · ' + playCount(group.length)"
      :empty="rows.length ? undefined : t('Keine Spielzüge für diesen Filter.')">
      <template #actions>
        <button type="button" class="button light" @click="reset"><RotateCcw :size="17" />{{ t("Filter löschen") }}</button>
      </template>
      <template #before>
        <div class="report-filters">
          <label>{{ t("Auswerten nach") }}
            <select v-model="category">
              <option v-for="item in categories" :key="item.id" :value="item.id">{{ t(item.name) }}</option>
              <option value="coverageType">{{ t("Coverage-Typ") }}</option>
            </select>
          </label>
          <label>{{ t("Begriff auswählen") }}
            <select v-model="term">
              <option value="">{{ t("Alle Begriffe") }}</option>
              <option v-for="row in all" :key="row.name" :value="row.name">{{ callName(row.name) }}</option>
            </select>
          </label>
          <label>{{ t("Down") }}
            <select v-model="down">
              <option :value="0">{{ t("Alle Downs") }}</option>
              <option v-for="n in 4" :key="n" :value="n">{{ downText(n, locale) }} Down</option>
            </select>
          </label>
          <label>{{ t("Distanz") }}
            <select v-model="distance">
              <option value="all">{{ t("Alle Distanzen") }}</option>
              <option value="short">{{ t("Short · 1–3 Yds") }}</option>
              <option value="medium">{{ t("Medium · 4–6 Yds") }}</option>
              <option value="long">{{ t("Long · 7+ Yds") }}</option>
            </select>
          </label>
        </div>
        <div class="call-counting">
          <div class="report-side" role="group" :aria-label="t('Wertung')">
            <button type="button" :aria-pressed="!byCall" @click="byCall = false">{{ t("Nach Statistik") }}</button>
            <button type="button" :aria-pressed="byCall" @click="byCall = true">{{ t("Nach Spielzug") }}</button>
          </div>
          <p class="report-note">{{ t(byCall
            ? "Sacks und Grounding zählen hier zum Passspiel. Kneels, Spikes und missglückte Snaps bleiben außen vor."
            : "Sacks und Grounding zählen zur Laufstatistik.") }}</p>
        </div>
      </template>
      <table class="report-table">
        <thead><tr>
          <th>Call</th><th>Plays</th><th>Yds / Play</th><th>Run %</th>
          <th>Yds / Run</th><th>Yds / Pass</th><th>{{ resultLabel }}</th>
        </tr></thead>
        <tbody>
          <tr v-for="row in rows" :key="row.name" @click="emit('inspect', callName(row.name), row.group)">
            <th scope="row"><button type="button" aria-haspopup="dialog">{{ callName(row.name) }} <ChevronRight :size="17" /></button></th>
            <td>{{ row.group.length }}</td><td>{{ format(row.ypp) }}</td><td>{{ row.run }} %</td>
            <td>{{ format(row.runYpp) }}</td><td>{{ format(row.passYpp) }}</td>
            <td><b>{{ percent(row.success, row.group.length) }}</b></td>
          </tr>
        </tbody>
      </table>
    </StatTableFrame>
  </section>
  <section v-if="group.length" class="report-section">
    <header><h2>{{ t("Richtung & Passing-Details") }}</h2><span>{{ resultLabel }}</span></header>
    <div class="report-directions">
      <button v-for="row in directions" :key="row.direction" type="button" :disabled="!row.snaps.length" @click="emit('inspect', t(row.direction), row.snaps)">
        <span>{{ t(row.direction) }} <ChevronRight v-if="row.snaps.length" :size="17" /></span>
        <b>{{ row.snaps.length ? row.yards + " Yds" : "—" }}</b>
        <small>{{ playCount(row.snaps.length) }} · {{ row.percent }}</small>
      </button>
      <button type="button" :disabled="!air.recorded.length" @click="emit('inspect', 'Air Yards / YAC', air.recorded)">
        <span>Air Yards / YAC <ChevronRight v-if="air.recorded.length" :size="17" /></span>
        <b>{{ air.recorded.length ? air.air + " / " + air.yac : "—" }}</b>
        <small>{{ t("{tagged} von {total} Catches", { tagged: air.recorded.length, total: air.completions }) }}</small>
      </button>
    </div>
    <p v-if="missing" class="report-note">{{ t("Ohne Richtung") }} · {{ missing }}</p>
  </section>
</template>

<style scoped>
.call-counting { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin-bottom: 14px; }
.call-counting .report-side { flex: 0 1 auto; }
.call-counting .report-side button { padding: 4px 12px; white-space: normal; line-height: 1.15; }
.call-counting p { flex: 1 1 270px; }
@media (max-width: 550px) {
  .call-counting .report-side { flex: 1 1 auto; min-width: 0; }
  .call-counting .report-side button { padding-inline: 5px; }
}
</style>

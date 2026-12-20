<script setup lang="ts">
import { Check, ChevronRight } from "@lucide/vue";
import { sumYards } from "#shared/analysis";
import { downText } from "#shared/play-report";
import { distanceBand, distanceBands, tendencies, type TendencyScope } from "#shared/tendencies";
import type { Play, State } from "#shared/game";
import type { GameSnapshot, StoredPlayer } from "#shared/storage";

const props = defineProps<{
  plays: Play[];
  state: State;
  club: GameSnapshot["club"];
  formation: string;
  roster: StoredPlayer[];
}>();
const emit = defineEmits<{ review: [play: Play] }>();
const { t, locale, playCount } = useMidfieldI18n();
const scope = ref<TendencyScope>("situation");
const filterFormation = ref(false);
const details = ref<"runs" | "passes" | null>(null);
const selection = computed(() => tendencies(props.plays, props.state, scope.value,
  filterFormation.value ? props.formation : ""));
const down = computed(() => downText(props.state.down, locale.value));
const options = computed(() => [
  ["situation", down.value + " & " + (props.state.goalToGo ? "Goal" : distanceBands[distanceBand(props.state.distance)])],
  ["down", down.value + " Down"], ["all", t("Alle Downs")],
] as const);
const rows = computed(() => [
  { id: "runs", label: t("Lauf"), share: selection.value.runShare },
  { id: "passes", label: t("Passspiel"), share: selection.value.passShare },
] as const);
const average = computed(() => new Intl.NumberFormat(locale.value, {
  minimumFractionDigits: 1, maximumFractionDigits: 1,
}));
const split = computed(() => [
  selection.value.sacks && (selection.value.sacks + (selection.value.sacks === 1 ? " Sack" : " Sacks")),
  selection.value.grounding && (selection.value.grounding + " × Grounding"),
].filter(Boolean).join(" · "));
watch(() => props.formation, () => { filterFormation.value = false; });
</script>

<template>
  <section v-if="selection.available" class="live-tendency">
    <header>
      <h3>{{ t("Bisherige Spielzüge") }}</h3>
      <span role="status">{{ playCount(selection.count) }}</span>
    </header>
    <div class="trend-filters" role="group" :aria-label="t('Situation vergleichen')">
      <button v-for="[value, label] in options" :key="value" type="button" :aria-pressed="scope === value"
        @click="scope = value">{{ label }}</button>
    </div>
    <button v-if="formation && formation !== 'Nicht erfasst'" class="trend-formation" type="button" :aria-pressed="filterFormation"
      @click="filterFormation = !filterFormation">
      <Check v-if="filterFormation" :size="18" />{{ t("Nur {formation}", { formation }) }}
    </button>
    <div v-if="selection.count" class="trend-split">
      <button v-for="row in rows" :key="row.id" type="button" :disabled="!selection[row.id].length"
        aria-haspopup="dialog" @click="details = row.id">
        <span>{{ row.label }} · {{ selection[row.id].length }}<ChevronRight v-if="selection[row.id].length" :size="16" /></span>
        <b>{{ row.share }} %</b>
        <small v-if="selection[row.id].length">Ø {{ average.format(sumYards(selection[row.id]) / selection[row.id].length) }} Yds</small>
        <i aria-hidden="true"><i :style="{ width: row.share + '%' }" /></i>
      </button>
    </div>
    <p v-else>{{ t("Keine Treffer. Wähle eine größere Vergleichsgruppe.") }}</p>
    <p v-if="split">{{ t("Im Passspiel enthalten") }} · {{ split }}</p>
    <FieldlineDialog v-if="details" wide :title="t(details === 'runs' ? 'Lauf' : 'Passspiel') + ' · ' + playCount(selection[details].length)"
      @close="details = null">
      <GameLog :plays="selection[details]" :adjustments="[]" :club="club" :roster="roster" subset
        :editable="!plays.at(-1)?.autoYardsPending" @review="emit('review', $event)" />
    </FieldlineDialog>
  </section>
</template>

<style scoped>
.live-tendency { display: grid; gap: 8px; margin-block: 16px; }
header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 3px 8px; }
h3 { margin: 0; font-size: 17px; }
header span, .live-tendency p { margin: 0; font-size: 14px; color: var(--muted); }
.trend-filters { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; background: var(--line); padding: 4px; border-radius: 9px; }
.trend-filters button, .trend-formation {
  min-height: 44px; padding: 3px 6px; border-radius: 6px; color: var(--ink);
  font-size: 15px; font-weight: 650;
}
.trend-formation {
  display: flex; align-items: center; justify-content: center; gap: 6px;
  background: var(--surface); overflow-wrap: anywhere; border: 1px solid var(--line);
}
.trend-formation svg { flex: 0 0 auto; }
.live-tendency button[aria-pressed=true] {
  background: var(--club-primary); color: var(--on-primary);
  font-weight: 750;
}
.subtle-primary .live-tendency button[aria-pressed=true] { box-shadow: inset 0 0 0 2px var(--on-primary); }
.trend-split { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.trend-split button {
  display: grid; grid-template-columns: auto 1fr; gap: 3px; align-items: baseline;
  padding: 10px 12px; text-align: left; color: var(--ink); background: var(--surface);
  border-radius: 9px; border: 1px solid var(--line); font-size: 15px;
}
.trend-split span { grid-column: 1/-1; display: flex; align-items: center; justify-content: space-between; font-weight: 650; }
.trend-split b { font: 700 30px/1.1 var(--sport-type); }
.trend-split small { text-align: right; color: var(--muted); font-size: 14px; }
.trend-split button:disabled { opacity: 1; color: var(--muted); }
.trend-split i { display: block; grid-column: 1/-1; height: 6px; border-radius: 6px; background: var(--line); margin-top: 4px; }
.trend-split i i { margin: 0; background: var(--ink); }
@media (max-width: 460px) {
  .trend-filters button { font-size: 14px; padding-inline: 1px; }
  .trend-split button { grid-template-columns: 1fr; grid-template-rows: auto auto 18px auto; padding: 9px; font-size: 14px; }
  .trend-split small { text-align: left; }
  .trend-split button > i { grid-row: 4; }
}
</style>

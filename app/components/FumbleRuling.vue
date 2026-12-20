<script setup lang="ts">
import { deadBallSpot, fumbler, recoveryYards, type KeptFumble } from "#shared/fumbles";
import { spotLabel, type PlayInput, type State } from "#shared/game";
const props = defineProps<{
  draft: PlayInput;
  state: State;
  players: { number: string; name: string; position?: string }[];
}>();
const { t } = useMidfieldI18n();
const ruling = computed(() => props.draft.keptFumble);
const stop = computed(() => deadBallSpot(props.state, ruling.value));
const end = computed(() => stop.value ?? props.state.ball + Number(props.draft.yards));
const gained = computed(() => recoveryYards({ keptFumble: ruling.value, before: props.state, yards: end.value - props.state.ball }));
function setEnd(spot: number) {
  props.draft.creditedYards = null;
  props.draft.yards = spot - props.state.ball;
}
function choose(kind: KeptFumble["kind"]) {
  const previous = ruling.value;
  if (previous?.kind === kind) {
    props.draft.keptFumble = undefined;
    return;
  }
  const initial = Math.min(100, Math.max(0, end.value));
  const recoveredAt = previous?.recoveredAt ?? initial;
  props.draft.keptFumble = {
    kind, spot: previous?.spot ?? Math.min(99, initial),
    recoveredAt: kind === "out" ? Math.min(99, Math.max(1, recoveredAt)) : recoveredAt,
  };
  if (kind === "out" || (props.draft.recoveredBy && Number(fumbler(props.draft)) === Number(props.draft.recoveredBy)))
    props.draft.recoveredBy = "";
  if (stop.value !== undefined) setEnd(stop.value);
}

function changeSpot(key: "spot" | "recoveredAt", spot: number) {
  const f = ruling.value!;
  const atRecovery = end.value === f.recoveredAt;
  f[key] = spot;
  if (stop.value !== undefined) setEnd(stop.value);
  else if (atRecovery && key === "recoveredAt") setEnd(spot);
}
</script>

<template>
  <div class="fumble-ruling">
    <div class="fumble-choices" role="group" :aria-label="t('Eigener Fumble')">
      <strong>{{ t("Eigener Fumble") }}</strong>
      <button v-for="kind in ['teammate', 'out'] as const" :key="kind" type="button" class="button light"
        :aria-pressed="ruling?.kind === kind" @click="choose(kind)">
        {{ t(kind === "out" ? "Ins Aus" : "Mitspieler") }}
      </button>
    </div>
    <template v-if="ruling">
      <div class="fumble-spots">
        <BallSpotInput :model-value="ruling.spot" :min="0" :label="t('Fumble bei')" @update:model-value="changeSpot('spot', $event)" />
        <BallSpotInput :model-value="ruling.recoveredAt" :min="ruling.kind === 'out' ? 1 : 0"
          :max="ruling.kind === 'out' ? 99 : 100" :label="t(ruling.kind === 'out' ? 'Aus bei' : 'Gesichert bei')"
          @update:model-value="changeSpot('recoveredAt', $event)" />
        <BallSpotInput v-if="stop === undefined" :model-value="end" :min="0" :max="100"
          :label="t('Endspot')" @update:model-value="setEnd" />
        <JerseySelect v-if="ruling.kind === 'teammate'" v-model="draft.recoveredBy"
          :label="t('Recovery durch')" :players="players" :exclude="fumbler(draft)" />
      </div>
      <p role="status">
        <strong>{{ spotLabel(end) }} · {{ end - state.ball }} Yds</strong>
        <span v-if="ruling.kind === 'out'">{{ t("Zwischen den Endzonen zählt der weiter hinten liegende Spot.") }}</span>
        <span v-else-if="state.down === 4">{{ t("4. Down. Der Mitspieler darf den Ball nicht weitertragen.") }}</span>
        <span v-else>{{ draft.recoveredBy ? "#" + draft.recoveredBy : t("Mitspieler") }} · {{ gained }} Yds · {{ t(draft.kind === "pass" ? "Kein zusätzlicher Fang" : "Kein zusätzlicher Laufversuch") }}</span>
      </p>
    </template>
  </div>
</template>

<style scoped>
.fumble-ruling { grid-column: 1 / -1; padding-block: 10px; color: var(--ink); }
.fumble-choices, .fumble-ruling p { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.fumble-choices strong { margin-right: auto; font-size: 15px; }
.fumble-choices .button { min-height: 46px; padding-inline: 14px; }
.fumble-choices .button[aria-pressed="true"] { color: var(--on-primary); background: var(--club-primary); }
.fumble-spots { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(250px, 100%), 1fr)); gap: 12px; margin-block: 14px; }
.fumble-ruling p { margin: 0; padding: 10px; font-size: 14px; border-radius: 8px; background: var(--canvas); }
</style>

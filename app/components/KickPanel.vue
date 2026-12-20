<script setup lang="ts">
import { returnEnd } from "#shared/end-zone";
import { Check, ChevronRight, Repeat2 } from "@lucide/vue";
import { effectiveReturnSpot, needsReturnSpot, other, returnType, spotLabel,
  type PlayInput, type State, type Team } from "#shared/game";
import { fieldGoalOptions, measuredPunt, recoveryOwner, setRecoveryOwner } from "#shared/kicks";

const props = defineProps<{
  draft: PlayInput;
  state: State;
  preview: State | undefined;
  home: string;
  away: string;
}>();
const emit = defineEmits<{ returns: [] }>();
const { t } = useMidfieldI18n();
const measured = computed(() => measuredPunt(props.state, props.draft));
const automatic = computed(() => !!props.draft.measurePunt && measured.value !== undefined);
const first = computed(() => props.draft.returns?.[0]);
const receiving = computed(() => other(props.state.possession));
const who = (team: Team) => team === "home" ? props.home : props.away;
const recovery = computed(() => ["blocked", "onside", "muff"].includes(props.draft.result));
const owner = computed(() => recoveryOwner(props.draft, props.state.possession));
const spotTitle = computed(() => {
  const { draft } = props;
  if (draft.result === "normal") return t("Return bis");
  if (draft.blockRunFrom != null) return t("Endpunkt");
  if (draft.result === "muff" && owner.value === receiving.value) return t("Endpunkt");
  if (recovery.value) return t("Recovery");
  if (draft.result === "missed") return t("Folgespot");
  return t("Ballposition");
});
function toggleMeasure() {
  if (automatic.value) props.draft.yards = measured.value!;
  props.draft.creditedYards = null;
  props.draft.measurePunt = !props.draft.measurePunt;
}
</script>

<template>
  <div class="yard-entry kick-panel">
    <div v-if="draft.fairCatchKick" class="kick-line">
      <strong>Fair Catch Kick</strong><b>{{ draft.yards }} Yds</b>
    </div>
    <div v-else-if="draft.kind === 'punt' && automatic" class="kick-line">
      <strong>Punt · {{ measured }} Yds</strong>
      <button type="button" class="manual" @click="toggleMeasure">{{ t("Manuell") }}</button>
    </div>
    <div v-else-if="draft.kind !== 'kickoff'" class="kick-line">
      <SituationStepper v-model="draft.yards"
        :label="t(draft.kind === 'punt' ? 'Punt-Yards' : 'Kick-Distanz')"
        :min="draft.kind === 'punt' ? -state.ball : 0" :max="110"
        @update:model-value="draft.creditedYards = null" />
      <button v-if="measured !== undefined" type="button" class="manual" @click="toggleMeasure">
        {{ t("Aus Spot") }} · {{ measured }}
      </button>
      <span v-else-if="!draft.yards && draft.result !== 'blocked'">{{ t("Distanz offen") }}</span>
    </div>
    <div v-if="draft.kind === 'fieldgoal' && !draft.fairCatchKick && draft.result === 'good' && fieldGoalOptions(state).length" class="field-goal-spots">
      <strong>{{ t("Kickspot hinter der Line") }}</strong>
      <div>
        <button v-for="spot in fieldGoalOptions(state)" :key="spot.depth" type="button"
          :aria-pressed="draft.yards === spot.yards" @click="draft.yards = spot.yards; draft.creditedYards = null">
          <small>−{{ spot.depth }}</small> {{ spot.yards }} Yds
        </button>
      </div>
    </div>
    <div v-if="recovery" class="kick-line">
      <strong>{{ t("Recovery") }}</strong>
      <div class="recover">
        <button v-for="team in ['home', 'away'] as const" :key="team" type="button"
          :aria-pressed="draft.recoveryTeam === team || (draft.result === 'blocked' && owner === team)"
          @click="setRecoveryOwner(draft, state.possession, team)">{{ who(team) }}</button>
      </div>
    </div>
    <BallSpotInput v-if="draft.result === 'faircatch'" class="return-input"
      v-model="draft.fairCatchSpot" :label="t('Catch-Spot') + ' · ' + who(receiving)" :min="0" />
    <BallSpotInput v-else-if="needsReturnSpot(draft)" class="return-input"
      :model-value="effectiveReturnSpot(draft, state)"
      :label="spotTitle + ' · ' + who(owner)"
      :max="draft.result === 'muff' || (draft.result === 'blocked' && draft.recoveryTeam === state.possession && (!draft.blockType || draft.blockRunFrom != null)) ? 100 : 99"
      @update:model-value="draft.returnSpot = $event; draft.kickSpotOverride = true" />
    <KickoffOut v-if="draft.kind === 'kickoff' && draft.result === 'out'" :draft="draft" :state="state" />
    <BlockSpot v-if="draft.blockType" :draft="draft" :state="state" :home="home" :away="away" />
    <MuffSpot v-if="draft.result === 'muff'" :draft="draft" :state="state" :home="home" :away="away" />
    <div v-if="draft.result === 'touchback' && preview" class="touchback">
      <span><Check :size="18" /> Touchback</span>
      <strong>{{ who(preview.possession) }} · {{ spotLabel(preview.ball) }}</strong>
    </div>
    <button v-if="returnType(draft, state)" type="button" class="record-return"
      aria-haspopup="dialog" @click="emit('returns')">
      <Repeat2 :size="17" />
      <template v-if="first">
        {{ first.player ? "#" + first.player : t("Return") }}
        · {{ spotLabel(first.from) }} → {{ first.endZone ? t("Momentum-Regel") : spotLabel(returnEnd(first)) }}
      </template>
      <template v-else>{{ t("Return erfassen") }}</template>
      <ChevronRight :size="17" />
    </button>
  </div>
</template>

<style scoped>
.kick-panel .return-input { padding: 0; }
.kick-line, .touchback, .field-goal-spots > div, .recover {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
}
.kick-line strong, .field-goal-spots strong { font-size: 15px; }
.kick-line span { font-size: 13px; font-weight: 650; color: var(--muted); }
.kick-panel button {
  min-height: 44px;
  min-width: 44px;
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  font-size: 15px;
  font-weight: 700;
}
.kick-panel button[aria-pressed="true"] { background: var(--club-primary); color: var(--on-primary); }
.kick-panel .record-return { display: flex; align-items: center; gap: 8px; justify-content: center; }
.record-return svg:last-child { margin-left: auto; }
.kick-panel :deep(.ball-spot-controls) { gap: 5px; }
.kick-panel :deep(.situation-stepper > div) { flex-wrap: nowrap; }
.kick-panel :deep(.situation-stepper input) {
  width: 58px;
  min-height: 44px;
  border: 1px solid var(--line);
  padding: 0;
  background: var(--surface);
  color: var(--ink);
}
.kick-panel :deep(.ball-side) { gap: 4px; }
.kick-panel :deep(.ball-side button) { padding-inline: 5px; }
.field-goal-spots { display: grid; gap: 6px; }
.field-goal-spots button { display: grid; flex: 1; gap: 2px; padding-inline: 4px; }
.field-goal-spots small { font-size: 12px; }
.touchback span { display: flex; align-items: center; gap: 6px; font-weight: 700; }
.touchback strong { font: 700 28px var(--sport-type); }
@media (max-width: 760px) {
  .kick-panel :deep(.situation-stepper input) { width: 46px; }
  .kick-panel :deep(.ball-side button) { padding-inline: 2px; }
  .kick-panel .manual { padding-inline: 6px; font-size: 14px; }
}
</style>

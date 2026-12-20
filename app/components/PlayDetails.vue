<script setup lang="ts">
import { clearTryDetails, defensiveAttempt } from "#shared/conversions";
import type { PlayInput, State, TryReturn } from "#shared/game";
import { lossYards, tackleLoss } from "#shared/defense";
import { completedPass, creditFields, creditLabels, creditTeam, excludedNumbers, setCredit, type Credit } from "#shared/play-details";

const props = defineProps<{
  draft: PlayInput;
  state: State;
  roster: { number: string; name: string; team: string }[];
  home: string;
  away: string;
  review?: boolean;
  inferYards?: boolean;
}>();
const { t } = useMidfieldI18n();
const credits = computed(() => creditFields(props.draft));
const sharedLoss = computed(() => (!props.inferYards && props.draft.assist) ? tackleLoss(props.draft) : 0);
function grounding(event: Event) {
  props.draft.pressureGrounding = (event.target as HTMLInputElement).checked || undefined;
  if (props.draft.pressureGrounding) setCredit(props.draft, "assist", "");
}
const timed = computed(() => props.state.clock > 0 && !props.state.overtime && props.state.phase !== "try" && !props.state.untimed);
function side(key: Credit) {
  return creditTeam(props.draft, props.state.possession, key);
}
function players(key: Credit) {
  return props.roster.filter((p) => p.team === side(key));
}
const hasTryDefense = computed(() => ["pat", "two"].includes(props.draft.kind) && props.draft.result !== "good");
const canChargeTeam = computed(() => ["pat", "fieldgoal"].includes(props.draft.kind) &&
  ["missed", "blocked", "defensive-two"].includes(props.draft.result));
function selectPossession(event: Event) {
  const { draft } = props;
  draft.tryReturn = ((event.target as HTMLSelectElement).value || undefined) as TryReturn | undefined;
  clearTryDetails(draft);
  if (draft.result !== "blocked" && draft.tryReturn !== "kick") draft.blockedBy = "";
}
function setKick(event: Event) {
  props.draft.teamKick = (event.target as HTMLInputElement).checked || undefined;
  if (props.draft.teamKick) props.draft.player = "";
}
function teammateBlock(event: Event) {
  props.draft.blockType = (event.target as HTMLInputElement).checked ? "teammate" : "opponent";
  props.draft.blockedBy = "";
}
function changeAir(event: Event) {
  const input = event.target as HTMLInputElement;
  props.draft.airYards = input.value === "" ? null : input.valueAsNumber;
}
function recordTime(event: Event) {
  const input = event.target as HTMLInputElement;
  props.draft.elapsedRecorded = input.value !== "";
  props.draft.elapsed = input.value === "" ? 0 : input.valueAsNumber;
  props.draft.timeEstimated = false;
}
</script>

<template>
  <div class="play-details">
    <div v-if="timed || completedPass(draft)" class="detail-grid">
      <label v-if="timed">
        {{ t("Spielzeit (Sek.)") }}
        <input :value="draft.elapsed || draft.elapsedRecorded ? draft.elapsed : ''"
          type="number" inputmode="numeric" min="0" :max="state.clock" :placeholder="t('Offen')"
          @focus="($event.target as HTMLInputElement).select()" @input="recordTime" />
        <small v-if="draft.timeEstimated">{{ t("Zeitschätzung · keine offizielle Spieluhr") }}</small>
      </label>
      <label v-if="completedPass(draft)">
        Air Yards
        <input type="number" :value="draft.airYards" :placeholder="t('Optional')" @input="changeAir" />
        <small v-if="draft.airYards != null && !inferYards">{{ draft.yards - draft.airYards }} YAC</small>
      </label>
    </div>
    <div v-if="hasTryDefense" class="detail-grid">
      <label>
        {{ t("Defense am Ball") }}
        <select :value="defensiveAttempt(draft) ?? ''" @change="selectPossession">
          <option v-if="draft.result !== 'defensive-two'" value="">{{ t("Keine") }}</option>
          <option v-if="draft.kind === 'pat'" value="kick">Kick</option>
          <option v-if="draft.kind === 'two' && draft.tryType !== 'run'" value="interception">Interception</option>
          <option value="fumble">Fumble</option>
          <option v-if="defensiveAttempt(draft) === 'unknown'" value="unknown">{{ t("Typ offen") }}</option>
        </select>
      </label>
      <label v-if="defensiveAttempt(draft)">
        {{ t("Try-Return (Yds)") }}
        <input type="number" :value="draft.tryReturnYards" min="-100" max="100" :placeholder="t('Optional')"
          @input="draft.tryReturnYards = ($event.target as HTMLInputElement).value === '' ? undefined : ($event.target as HTMLInputElement).valueAsNumber" />
        <small>{{ t("Nur im Spielverlauf. Keine regulären Return-Yards.") }}</small>
      </label>
    </div>
    <label v-if="canChargeTeam" class="check-label">
      <input :checked="!!draft.teamKick" type="checkbox" @change="setKick" />
      {{ t("Fehler bei Snap oder Platzierung · Team-Kick") }}
    </label>
    <label v-if="draft.kind === 'sack' && draft.result === 'normal'" class="check-label">
      <input :checked="!!draft.pressureGrounding" type="checkbox" @change="grounding" />
      {{ t("Intentional Grounding erzwungen") }}
    </label>
    <p v-if="draft.pressureGrounding" class="pressure-note">
      {{ t("Einzel-Sack bis zum Foul-Spot. Die Offense erhält eine Strafe über null Yards.") }}
    </p>
    <div v-if="credits.length" class="detail-grid">
      <JerseySelect v-for="key in credits" :key="key" :model-value="draft[key]" :players="players(key)"
        :label="t(creditLabels[key]) + ' · ' + (side(key) === 'home' ? home : away)"
        :exclude="excludedNumbers(draft, key)" :disabled="key === 'assist' && !draft.tackler"
        @update:model-value="setCredit(draft, key, $event)" />
    </div>
    <div v-if="sharedLoss" class="loss-credit">
      <b>{{ t("Yardverlust aufteilen") }}</b>
      <span>#{{ draft.tackler }} · {{ lossYards(draft, draft.tackler) }} Yds</span>
      <span>#{{ draft.assist }} · {{ lossYards(draft, draft.assist) }} Yds</span>
      <label v-if="sharedLoss % 2" class="check-label">
        <input :checked="!!draft.lossExtraToAssist" type="checkbox"
          @change="draft.lossExtraToAssist = ($event.target as HTMLInputElement).checked || undefined" />
        {{ t("Zusatz-Yard an #{number}", { number: draft.assist }) }}
      </label>
    </div>
    <label v-if="draft.kind === 'punt' && draft.blockType" class="check-label">
      <input :checked="draft.blockType === 'teammate'" type="checkbox" @change="teammateBlock" />
      {{ t("Eigenen Spieler getroffen") }}
    </label>
    <label v-if="draft.result === 'muff'" class="check-label">
      <input v-model="draft.muffNoReturn" type="checkbox" /> {{ t("Muff ohne gewerteten Return") }}
    </label>
    <label v-if="review">
      {{ t("Spielzugnotiz") }}
      <input v-model="draft.note" maxlength="200" :placeholder="t('Notiz hinzufügen')" />
    </label>
  </div>
</template>

<style scoped>
.play-details,
.detail-grid,
.play-details > label, .detail-grid > label {
  display: grid;
  min-width: 0;
  gap: 14px;
}
.detail-grid {
  grid-template-columns: repeat(auto-fit, minmax(min(204px, 100%), 1fr));
  align-items: start;
}
.play-details label {
  gap: 6px;
  color: var(--ink);
  font-size: 14px;
  font-weight: 650;
}
.play-details small {
  color: var(--muted);
  font-size: 13px;
}
.play-details :is(input:not([type=checkbox]), select) {
  min-height: 48px;
  min-width: 0;
  width: 100%;
  color: var(--ink);
  background: var(--surface);
  border: 1px solid var(--line);
  font-weight: 500;
  font-size: 16px;
  padding-inline: 10px;
  border-radius: 8px;
}
.loss-credit {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 12px;
  padding: 12px 14px; border-radius: 9px; background: var(--surface-soft);
}
.loss-credit :is(b, label) { grid-column: 1 / -1; }
.loss-credit span { font-size: 19px; font-weight: 700; }
.play-details .pressure-note { color: var(--muted); font-size: 14px; margin: -8px 0 0; }
</style>

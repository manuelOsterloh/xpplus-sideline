<script setup lang="ts">
import { Plus, X } from "@lucide/vue";
import { other, type PlayInput, type State, type Team } from "#shared/game";
import { blockDistance, rushAfterBlock } from "#shared/kicks";

const props = defineProps<{ draft: PlayInput; state: State; home: string; away: string }>();
const { t } = useMidfieldI18n();
const kickers = computed(() => props.draft.recoveryTeam === props.state.possession);
const distance = computed(() => blockDistance(props.state, props.draft) ?? 0);
const team = (side: Team) => side === "home" ? props.home : props.away;
const defense = computed(() => team(other(props.state.possession)));
const credit = computed(() => distance.value < 0 && props.draft.blockType === "opponent" &&
  (props.draft.kind === "punt" || !kickers.value));

function addRun() {
  props.draft.blockRunFrom = Math.min(props.state.ball, props.draft.returnSpot);
}
function removeRun() {
  props.draft.returnSpot = Math.max(1, props.draft.blockRunFrom ?? props.draft.returnSpot);
  props.draft.blockRunFrom = undefined;
}
</script>

<template>
  <div v-if="kickers || credit" class="block-spot">
    <strong v-if="credit" aria-live="polite">
      {{ t("Block-Return") }} · {{ defense }} · {{ -distance }} Yds
    </strong>
    <template v-if="kickers">
      <strong v-if="distance > 0">{{ t("Kick über die Line · Ball für") }} {{ defense }}</strong>
      <button v-if="draft.blockRunFrom == null" type="button" class="button light" @click="addRun">
        <Plus :size="17" /> {{ t("Lauf nach Block") }}
      </button>
      <template v-else>
        <BallSpotInput v-model="draft.blockRunFrom" :label="t('Recovery') + ' · ' + team(state.possession)" :min="0" />
        <div>
          <strong aria-live="polite">{{ t("Lauf nach Block") }} · {{ rushAfterBlock(draft) }} Yds</strong>
          <button type="button" class="icon-button" :aria-label="t('Lauf entfernen')" @click="removeRun">
            <X :size="17" />
          </button>
        </div>
      </template>
    </template>
  </div>
</template>

<style scoped>
.block-spot { display: grid; min-width: 0; gap: 6px; font-size: 15px; color: var(--ink); }
.block-spot > div:last-child { display: flex; align-items: center; justify-content: space-between; }
.block-spot button { min-width: 44px; min-height: 44px; }
.block-spot .icon-button { background: var(--surface); color: var(--ink); border: 1px solid var(--line); }
</style>

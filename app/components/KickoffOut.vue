<script setup lang="ts">
import { kickOutLine, kickOutOptions, type KickOut } from "#shared/free-kick";
import { spotLabel, type PlayInput, type State } from "#shared/game";
const props = defineProps<{ draft: PlayInput; state: State }>();
const { t } = useMidfieldI18n();
const line = computed(() => kickOutLine(props.state));
const choice = computed(() => props.draft.kickOut ?? "spot");
function label(option: KickOut) {
  if (option === "line") return spotLabel(line.value);
  if (option === "plus") return t("Aus +5");
  return option === "rekick" ? "Re-Kick" : t("Manuell");
}
</script>

<template>
  <div class="kick-out">
    <strong>{{ t("Kickoff ins Aus") }}</strong>
    <div role="group" :aria-label="t('Kickoff ins Aus')">
      <button v-for="option in kickOutOptions" :key="option" type="button"
        :disabled="option === 'line' && line < 1" :aria-pressed="choice === option"
        class="button" :class="choice === option ? 'primary' : 'light'"
        @click="draft.kickOut = option">{{ label(option) }}</button>
    </div>
    <BallSpotInput v-if="choice === 'plus' || choice === 'spot'" v-model="draft.returnSpot"
      :label="choice === 'plus' ? t('Aus bei') : t('Folgespot')" />
    <small v-else>{{ choice === 'line' ? t("30 Yards ab Kick-Linie · keine Strafyards") : t("Kick wiederholen · 5 Yards Strafe") }}</small>
  </div>
</template>

<style scoped>
.kick-out { display: grid; gap: 8px; grid-column: 1 / -1; }
.kick-out > div[role] { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; }
.kick-out .button { min-height: 46px; padding: 6px; }
</style>

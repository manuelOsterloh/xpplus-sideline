<script setup lang="ts">
import { CheckCircle, CircleMinus, VideoOff } from "@lucide/vue";
import { challengeLabels } from "#shared/challenges";
import { captureKind, kindLabel, spotLabel, type Play } from "#shared/game";
import type { ReplayChallenge } from "#shared/play-log";
import { periodText, situationText } from "#shared/play-report";

defineProps<{ play: Play; teamName: string; remaining: number }>();
const emit = defineEmits<{ close: []; choose: [outcome: ReplayChallenge["outcome"]] }>();
const { t, locale } = useMidfieldI18n();
const outcomes = [
  ["won", CheckCircle, "Timeout bleibt erhalten. Spielzug im Review prüfen."],
  ["lost", CircleMinus, "Eine Challenge und ein Timeout abziehen."],
  ["not-reviewable", VideoOff, "Nur ein Timeout abziehen. Challenge bleibt erhalten."],
] as const;
</script>

<template>
  <FieldlineDialog :title="teamName + ' · Challenge'" @close="emit('close')">
    <div class="challenge-options">
      <div class="challenge-play">
        <strong>{{ t(kindLabel(captureKind(play))) }} {{ play.player ? "#" + play.player : "" }}</strong>
        <span>{{ periodText(play.before) }} · {{ situationText(play.before, locale) }} · {{ spotLabel(play.before.ball) }}</span>
      </div>
      <p>{{ t("Challenges übrig · {count}", { count: remaining }) }}</p>
      <button v-for="[outcome, icon, hint] of outcomes" :key="outcome" type="button"
        @click="emit('choose', outcome)">
        <component :is="icon" :size="23" aria-hidden="true" />
        <span><strong>{{ t(challengeLabels[outcome]) }}</strong>{{ t(hint) }}</span>
      </button>
    </div>
  </FieldlineDialog>
</template>

<style scoped>
.challenge-options { display: grid; gap: 8px; }
.challenge-play {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  padding: 14px;
  border-radius: 9px;
  background: var(--club-primary);
  color: var(--on-primary);
  font-size: 15px;
}
.challenge-options p { margin: 8px 0 0; font-size: 14px; color: var(--muted); font-weight: 650; }
.challenge-options button {
  display: grid;
  align-items: center;
  grid-template-columns: auto 1fr;
  gap: 14px;
  border: 1px solid var(--line);
  padding: 14px;
  border-radius: 10px;
  min-height: 68px;
  text-align: left;
  background: var(--surface);
  color: var(--ink);
  font-size: 14px;
  line-height: 1.4;
}
.challenge-options button strong { display: block; font-size: 18px; }
.challenge-options button:active { background: var(--club-secondary); color: var(--on-secondary); }
</style>

<script setup lang="ts">
import { ArrowRight, RotateCcw } from "@lucide/vue";
import { situationText } from "#shared/play-report";
import { inferYardage } from "#shared/auto-yardage";
import { applyPlay, labels, spotLabel, type Play } from "#shared/game";

const props = defineProps<{
  play: Play;
  home: string;
  away: string;
  modelValue: number;
  left: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [spot: number]; confirm: []; undo: [] }>();
const { t, locale } = useMidfieldI18n();
const team = computed(() => props.play.before.possession === "home" ? props.home : props.away);
const gain = computed(() => props.modelValue - props.play.before.ball);
const next = computed(() => {
  try {
    const { after } = applyPlay(props.play.before, inferYardage(props.play, props.modelValue), props.play.id);
    if (after.ended) return { label: "Final" };
    const offense = after.possession === "home" ? props.home : props.away;
    return { label: [offense, situationText(after, locale.value), spotLabel(after.ball)].join(" · ") };
  } catch (e) {
    return { error: t((e as Error).message) };
  }
});
</script>

<template>
  <section class="confirm-yardage" :aria-label="t('Nächste Ballposition')">
    <header>
      <div>
        <span>{{ team }} · {{ t(labels[play.kind]) }} {{ play.player ? "#" + play.player : "" }} · {{ spotLabel(play.before.ball) }}</span>
        <h2>{{ t("Nächste Ballposition") }}</h2>
      </div>
      <button class="button light" type="button" @click="emit('undo')">
        <RotateCcw :size="17" /> {{ t("Rückgängig") }}
      </button>
    </header>
    <p>{{ t("Wo endete der Spielzug aus Sicht von {team}?", { team }) }}</p>
    <div class="measurement">
      <BallSpotInput :left="left" :model-value="modelValue" :label="t('Ballposition')" slider
        @update:model-value="emit('update:modelValue', $event)" />
      <div class="projection" role="status">
        <strong>{{ gain > 0 ? "+" : "" }}{{ gain }} {{ t("Yards") }}</strong>
        <span>{{ next.error || next.label }}</span>
      </div>
    </div>
    <button class="button primary confirm-spot" type="button" :disabled="!!next.error" @click="emit('confirm')">
      {{ t("{spot} bestätigen", { spot: spotLabel(modelValue) }) }} <ArrowRight :size="18" />
    </button>
  </section>
</template>

<style scoped>
.confirm-yardage {
  max-width: 860px;
  margin: clamp(14px, 3vw, 36px) auto;
  padding: clamp(12px, 2.4vw, 28px);
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--surface);
}
.confirm-yardage header,
.measurement {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}
.confirm-yardage header span {
  color: var(--muted);
  font-size: 15px;
  font-weight: 650;
}
.confirm-yardage h2 {
  margin: 4px 0 0;
  font: 700 clamp(28px, 4vw, 40px)/1.1 var(--sport-type);
}
.confirm-yardage p {
  margin: 12px 0 20px;
}
.measurement {
  gap: 20px;
}
.measurement > :first-child {
  min-width: 0;
  flex: 1 1 320px;
}
.measurement :deep(.ball-spot-controls) { gap: 12px; }
.measurement :deep(.ball-spot-controls button),
.measurement :deep(.ball-spot-controls input) { min-width: 48px; min-height: 52px; font-size: 17px; }
.measurement :deep(.spot-slider) { min-height: 54px; margin-top: 6px; font-size: 14px; }
.measurement :deep(.spot-slider input) { min-height: 48px; }
.projection {
  flex: 1 1 200px;
  display: grid;
  gap: 6px;
  padding: 18px;
  border-radius: 12px;
  background: var(--surface-soft);
  font-weight: 650;
}
.projection strong {
  font: 700 40px/1.1 var(--sport-type);
}
.confirm-yardage .confirm-spot {
  width: 100%;
  margin-top: 16px;
  min-height: 56px;
  font-size: 17px;
}
</style>

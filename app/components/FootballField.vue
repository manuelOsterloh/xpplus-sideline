<script setup lang="ts">
import { ArrowRight } from "@lucide/vue";
import { spotLabel } from "#shared/game";
const { t } = useMidfieldI18n();
const props = defineProps<{
  ball: number;
  hash?: "left" | "middle" | "right";
  distance: number;
  team: string;
  opponent: string;
  gain: number;
}>();
const emit = defineEmits<{ spot: [number] }>();
const end = computed(() => Math.min(100, Math.max(0, props.ball + props.gain)));
const endpoint = computed(() =>
  end.value === 100
    ? t("Gegnerische Goalline")
    : end.value === 0
      ? t("Eigene Goalline")
      : spotLabel(end.value),
);
function choose(event: PointerEvent) {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  emit(
    "spot",
    Math.round(
      Math.max(
        0,
        Math.min(100, ((event.clientX - rect.left) / rect.width) * 100),
      ),
    ),
  );
}
</script>
<template>
  <div class="field-topline">
    <span
      ><span class="tiny-dot"></span>
      {{ t("{team} IN BALLBESITZ", { team }) }}</span
    ><span>{{ t("ANGRIFFSRICHTUNG") }} <ArrowRight :size="15" /></span>
  </div>
  <div class="football-field">
    <div class="endzone">
      <span>{{ team }}</span>
    </div>
    <div
      class="playing-field"
      role="slider"
      tabindex="0"
      :aria-label="t('Spielzug-Endpunkt in Yards ab eigener Goalline')"
      :aria-valuenow="end"
      :aria-valuetext="
        t('{spot}, {gain} Yards', {
          spot: endpoint,
          gain: (gain > 0 ? '+' : '') + gain,
        })
      "
      :aria-valuemin="0"
      :aria-valuemax="100"
      aria-orientation="horizontal"
      @keydown.right.prevent="emit('spot', Math.min(100, end + 1))"
      @keydown.left.prevent="emit('spot', Math.max(0, end - 1))"
      @keydown.up.prevent="emit('spot', Math.min(100, end + 1))"
      @keydown.down.prevent="emit('spot', Math.max(0, end - 1))"
      @keydown.home.prevent="emit('spot', 0)"
      @keydown.end.prevent="emit('spot', 100)"
      @keydown.page-up.prevent="emit('spot', Math.min(100, end + 10))"
      @keydown.page-down.prevent="emit('spot', Math.max(0, end - 10))"
      style="touch-action: pan-y"
      @pointerdown="
        ($event.currentTarget as HTMLElement).setPointerCapture(
          $event.pointerId,
        );
        choose($event);
      "
      @pointermove="
        ($event.currentTarget as HTMLElement).hasPointerCapture(
          $event.pointerId,
        ) && choose($event)
      "
      @pointerup="
        ($event.currentTarget as HTMLElement).releasePointerCapture(
          $event.pointerId,
        )
      "
    >
      <div
        v-for="n in 9"
        :key="n"
        class="yardline"
        :style="{ left: `${n * 10}%` }"
      >
        <span>{{ n <= 5 ? n * 10 : (10 - n) * 10 }}</span
        ><span>{{ n <= 5 ? n * 10 : (10 - n) * 10 }}</span>
      </div>
      <div class="hashmarks upper"></div>
      <div class="hashmarks lower"></div>
      <div
        class="first-line"
        :style="{ left: `${Math.min(100, ball + distance)}%` }"
      ></div>
      <div class="scrimmage-line" :style="{ left: `${ball}%` }">
        <span
          class="ball-marker"
          :style="{
            top: hash === 'left' ? '36%' : hash === 'right' ? '68%' : '50%',
          }"
          >◆</span
        >
      </div>
      <div
        v-if="gain !== 0"
        class="gain-line"
        :style="{
          left: `${Math.min(ball, end)}%`,
          width: `${Math.abs(end - ball)}%`,
        }"
      >
        <span :style="{ left: gain < 0 ? '0' : '100%' }"
          >{{ gain > 0 ? "+" : "" }}{{ gain }}</span
        >
      </div>
      <span class="field-center-word">MIDFIELD</span>
    </div>
    <div class="endzone right">
      <span>{{ opponent }}</span>
    </div>
  </div>
  <div class="field-legend">
    <span
      ><i class="line-key"></i>
      {{ t("Ball auf {spot}", { spot: spotLabel(ball) }) }}</span
    ><span><i class="line-key first"></i> {{ t("First-down-Linie") }}</span
    ><span class="field-hint">{{
      t("Endpunkt antippen → Yards übernehmen")
    }}</span>
  </div>
</template>

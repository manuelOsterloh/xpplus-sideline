<script setup lang="ts">
import { ArrowLeft, ArrowRight } from "@lucide/vue";
import { spotLabel, type ReturnLeg, type State } from "#shared/game";
import type { FieldDirection } from "#shared/field";

const props = defineProps<{
  leg: ReturnLeg;
  follow?: boolean;
  state: State;
  home: string;
  away: string;
  direction: FieldDirection;
}>();
const emit = defineEmits<{ change: [key: "from" | "to", value: number] }>();
const { t } = useMidfieldI18n();
const mode = ref<"from" | "to">(props.follow ? "to" : "from");
const preview = ref<number>();
const start = computed(() => mode.value === "from" ? preview.value ?? props.leg.from : props.leg.from);
const end = computed(() => mode.value === "to" ? preview.value ?? props.leg.to : props.leg.to);
const left = computed(() => props.direction !== "fixed" &&
  (props.direction === "left") === (props.leg.team === props.state.possession));
const receiver = computed(() => props.leg.team === "home" ? props.home : props.away);
const target = computed(() => props.leg.team === "home" ? props.away : props.home);
const spot = (value: number) => value === 0 || value === 100 ? (value ? "OPP G" : "OWN G") : spotLabel(value);
function change(n: number, pointer: boolean) {
  emit("change", mode.value, n);
  // Only continue on pointer release. Keyboard users can move either
  // handle a yard at a time without the active control changing.
  if (pointer) mode.value = "to";
}
</script>

<template>
  <div class="return-field">
    <div class="return-markers" role="group" :aria-label="t('Return auf dem Feld')">
      <button type="button" class="button light" :aria-pressed="mode === 'from'" @click="mode = 'from'">
        {{ t("Start") }} <b>{{ spot(start) }}</b>
      </button>
      <button type="button" class="button light" :aria-pressed="mode === 'to'" @click="mode = 'to'">
        {{ t("Ende") }} <b>{{ spot(end) }}</b>
      </button>
      <span>{{ receiver }} <ArrowLeft v-if="left" :size="18" /><ArrowRight v-else :size="18" /> {{ leg.endZone && preview === undefined ? 0 : end - start }} Yds</span>
    </div>
    <FieldTrack :situation="state" :start="leg.from" :end="leg.to" :edit-start="mode === 'from'"
      :team="receiver" :opponent="target" :left="left" interactive :minimum="0" :maximum="100"
      :label="t(mode === 'from' ? 'Start des Returns auf dem Feld' : 'Ende des Returns auf dem Feld')"
      @preview="preview = $event" @spot="change" />
  </div>
</template>

<style scoped>
.return-field { --pitch-height: clamp(92px, 13dvh, 132px); margin-block: 4px 12px; }
.return-markers {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr)) auto;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
}
.return-markers button { padding: 5px 8px; min-height: 46px; gap: 10px; white-space: normal; flex-wrap: wrap; }
.return-markers button[aria-pressed="true"] { color: var(--on-primary); background: var(--club-primary); }
.return-markers b, .return-markers span { font: 700 20px/1 var(--sport-type); }
.return-markers span { min-width: 122px; font-variant-numeric: tabular-nums; display: flex; padding-inline: 8px; align-items: center; gap: 6px; }
.return-field :deep(.grid-line span) { font-size: 15px; top: 3px; }
.return-field :deep(.grid-line span + span) { top: auto; bottom: 3px; }
.return-field :deep(.end-zone) { width: 30px; }
.return-field :deep(.end-zone span) { font-size: 16px; }
@media (max-width: 580px) {
  .return-markers { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .return-markers span { display: none; }
  .return-markers button { gap: 4px; padding: 4px; }
  .return-field :deep(.end-zone) { width: 22px; }
}
@media (max-width: 420px) {
  .return-field :deep(.grid-line span) { padding-inline: 1px; font-size: 12px; }
  .return-markers button { flex-direction: column; font-size: 13px; }
  .return-markers b { font-size: 17px; }
}
</style>

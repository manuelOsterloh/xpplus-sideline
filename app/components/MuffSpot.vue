<script setup lang="ts">
import { Plus, X } from "@lucide/vue";
import { other, type PlayInput, type State } from "#shared/game";

const props = defineProps<{ draft: PlayInput; state: State; home: string; away: string }>();
const { t } = useMidfieldI18n();
const receiving = computed(() => other(props.state.possession));
const firstTouch = computed(() => t("Erste Berührung") + " · " +
  (receiving.value === "home" ? props.home : props.away));
const end = computed(() => props.draft.recoveryTeam === props.state.possession
  ? 100 - props.draft.returnSpot : props.draft.returnSpot);
function addTouch() {
  const spot = props.draft.kind === "punt" && props.draft.yards
    ? 100 - props.state.ball - props.draft.yards : end.value;
  props.draft.muffSpot = Math.min(99, Math.max(0, spot));
}
</script>

<template>
  <div class="muff-spot">
    <button v-if="draft.muffSpot == null" type="button" class="button light" @click="addTouch">
      <Plus :size="17" /> {{ firstTouch }}
    </button>
    <template v-else>
      <BallSpotInput v-model="draft.muffSpot" :label="firstTouch" :min="0" />
      <div>
        <span aria-live="polite">{{ draft.muffNoReturn ? t("Kein Return") : "Return · " + (end - draft.muffSpot) + " Yds" }}</span>
        <button type="button" class="icon-button" :aria-label="t('Berührung entfernen')" @click="draft.muffSpot = undefined">
          <X :size="17" />
        </button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.muff-spot { display: grid; min-width: 0; gap: 2px; }
.muff-spot > div:last-child { display: flex; align-items: center; justify-content: space-between; }
.muff-spot span { color: var(--ink); font-size: 15px; font-weight: 650; }
.muff-spot button { min-width: 44px; min-height: 44px; }
.muff-spot .icon-button { background: var(--surface); color: var(--ink); border: 1px solid var(--line); }
</style>

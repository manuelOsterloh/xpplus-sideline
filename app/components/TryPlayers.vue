<script setup lang="ts">
import type { PlayInput, TryType } from "#shared/game";
import { clearTryDetails } from "#shared/conversions";

const props = defineProps<{
  draft: PlayInput;
  players: { number: string; name: string; position?: string }[];
  quarterback?: string;
}>();
const { t } = useMidfieldI18n();
const role = computed(() => {
  if (props.draft.kind === "pat") return "Kicker";
  if (props.draft.tryType === "pass") return "Quarterback";
  if (props.draft.tryType === "run") return "Ballträger";
  return "Spieler";
});
function choose(type: TryType) {
  const { draft } = props;
  const previous = draft.tryType;
  draft.tryType = previous === type ? undefined : type;
  if (previous) draft.player = "";
  if (draft.tryType === "pass" && !draft.player) draft.player = props.quarterback || "";
  if (draft.tryType !== "pass") draft.target = "";
  clearTryDetails(draft);
}
</script>

<template>
  <div class="try-players">
    <div v-if="draft.kind === 'two'" class="try-type" role="group" :aria-label="t('Lauf oder Pass')">
      <button v-for="type in ['run', 'pass'] as const" :key="type" type="button" class="button light"
        :aria-pressed="draft.tryType === type" @click="choose(type)">
        {{ t(type === "run" ? "Lauf" : "Pass") }}
      </button>
    </div>
    <div class="try-numbers">
      <JerseySelect v-model="draft.player" :label="t(role)" :players="players" />
      <JerseySelect v-if="draft.tryType === 'pass'" v-model="draft.target" :label="t('Receiver')" :players="players" />
    </div>
  </div>
</template>

<style scoped>
.try-players, .try-type, .try-numbers { display: grid; min-width: 0; gap: 8px; }
.try-type { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.try-type button { min-height: 46px; }
.try-type button[aria-pressed=true] {
  background: var(--club-primary);
  border-color: var(--club-primary);
  color: var(--on-primary);
}
.try-numbers { grid-template-columns: repeat(auto-fit, minmax(min(204px, 100%), 1fr)); }
</style>

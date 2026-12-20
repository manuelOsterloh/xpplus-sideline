<script setup lang="ts">
import { ArrowRight, X } from "@lucide/vue";
import { tryInput, type TryChoice } from "#shared/game";
const props = defineProps<{
  choice: TryChoice | null;
  twoOnly: boolean;
  players: { number: string; name: string; position?: string }[];
  kicker: string;
  quarterback: string;
  team: string;
}>();
const emit = defineEmits<{ choose: [choice: TryChoice | null]; close: [] }>();
const { t } = useMidfieldI18n();
const dialog = ref<HTMLDialogElement>();
const title = useId();
const draft = reactive(tryInput(props.choice ?? {
  kind: props.twoOnly ? "two" : "pat", result: "good",
  player: props.twoOnly ? "" : props.kicker,
}));
function selectKind(kind: TryChoice["kind"]) {
  if (draft.kind === kind) return;
  Object.assign(draft, tryInput({ kind, result: "good", player: kind === "pat" ? props.kicker : "" }));
}
function choose(result: TryChoice["result"]) {
  const kind = draft.kind === "two" ? "two" : "pat";
  const choice: TryChoice = { kind, result };
  if (draft.player) choice.player = draft.player;
  if (kind === "two" && draft.tryType) choice.tryType = draft.tryType;
  if (choice.tryType === "pass" && draft.target) choice.target = draft.target;
  emit("choose", choice);
}
onMounted(() => dialog.value?.showModal());
</script>
<template>
  <dialog
    ref="dialog"
    class="review-dialog conversion-dialog"
    :aria-labelledby="title"
    @cancel.prevent="emit('close')"
  >
    <div class="review-head">
      <h2 :id="title">{{ t("Zusatzversuch") }} · {{ team }}</h2>
      <button type="button" :aria-label="t('Schließen')" @click="emit('close')">
        <X :size="20" />
      </button>
    </div>
    <div class="segmented">
      <button
        v-if="!twoOnly"
        type="button"
        :class="{ selected: draft.kind === 'pat' }"
        :aria-pressed="draft.kind === 'pat'"
        @click="selectKind('pat')"
      >
        PAT
      </button>
      <button
        type="button"
        :class="{ selected: draft.kind === 'two' }"
        :aria-pressed="draft.kind === 'two'"
        @click="selectKind('two')"
      >
        {{ t("2-Point") }}
      </button>
    </div>
    <TryPlayers :draft="draft" :players="players" :quarterback="quarterback" />
    <div class="try-results">
      <button
        type="button"
        class="button primary"
        @click="choose('good')"
      >
        {{ t("Good") }}
      </button>
      <button
        type="button"
        class="button light"
        @click="choose('missed')"
      >
        {{ t("Miss") }}
      </button>
    </div>
    <button type="button" class="subtle-button" @click="emit('choose', null)">
      {{ t("Separat erfassen") }} <ArrowRight :size="17" />
    </button>
  </dialog>
</template>
<style scoped>
.conversion-dialog {
  max-width: min(520px, calc(100vw - 24px));
  border-radius: 16px;
  padding: clamp(14px, 3vw, 22px);
}
.conversion-dialog .review-head h2 { font-size: 20px; }
.conversion-dialog .segmented { display: flex; margin-block: 14px; }
.conversion-dialog .segmented button { flex: 1; min-height: 46px; }
.conversion-dialog .segmented button:not(.selected) { color: var(--ink); }
.conversion-dialog .subtle-button {
  display: flex;
  width: 100%;
  justify-content: center;
  align-items: center;
  min-height: 46px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  color: var(--ink);
  gap: 8px;
  font-weight: 650;
}
.conversion-dialog .review-head button { flex-shrink: 0; background: var(--surface-soft); color: var(--ink); border-radius: 8px; }
.conversion-dialog .try-results button {
  min-height: 56px;
  padding-inline: 8px;
  font-size: 17px;
}
.try-results {
  display: flex;
  gap: 8px;
  margin-block: 14px;
}
.try-results > * {
  flex: 1;
}
</style>

<script setup lang="ts">
import type { FieldDirection } from "#shared/field";
import { applyPlay, editableInput, returnType, spotLabel, type PlayInput, type State } from "#shared/game";
import { addReturn } from "#shared/kicks";
import { situationText } from "#shared/play-report";
import type { StoredPlayer } from "#shared/storage";
import { validPlayInput, validState } from "#shared/validation";

const props = defineProps<{
  section: "penalties" | "laterals" | "returns";
  draft: PlayInput;
  state: State;
  fieldDirection: FieldDirection;
  season: string;
  home: string;
  away: string;
  roster: StoredPlayer[];
}>();
const emit = defineEmits<{ close: []; apply: [draft: PlayInput] }>();
const { t, locale } = useMidfieldI18n();
const edit = reactive(editableInput(props.draft));
const title = computed(() => t({ penalties: "Strafen", returns: "Returns", laterals: "Laterals" }[props.section]));

if (props.section === "laterals" && !edit.laterals?.length) edit.laterals = [{ player: "", yards: 0 }];
if (props.section === "returns" && !edit.returns?.length) {
  const type = returnType(edit, props.state);
  if (type) addReturn(edit, props.state, type);
}
watch(() => edit.penalties?.length, (count) => {
  if (!count) edit.untimedAfter = false;
});
const preview = computed(() => {
  try {
    const next = applyPlay(props.state, edit, "ruling");
    if (!validPlayInput(next) || !validState(next.after)) throw new Error("Spielzug oder Spielsituation prüfen.");
    const { after } = next;
    const team = after.possession === "home" ? props.home : props.away;
    const label = next.touchdown ? "Touchdown" : next.safety ? "Safety" : situationText(after, locale.value);
    return { assessed: next.penalties, text: [team, label, after.ended || next.touchdown || next.safety ? "" : spotLabel(after.ball)].filter(Boolean).join(" · ") };
  } catch (error) {
    return { error: (error as Error).message };
  }
});
</script>

<template>
  <FieldlineDialog :title="title" :wide="section !== 'laterals'" @close="emit('close')">
    <PlayRuling :field-direction="fieldDirection" :section="section" :assessed="preview.assessed" :draft="edit" :state="state" :season="season" :roster="roster" :home="home" :away="away" />
    <div class="ruling-confirm">
      <span v-if="preview.error" role="alert">{{ t(preview.error) }}</span>
      <strong v-else aria-live="polite">{{ preview.text }}</strong>
      <button type="button" class="button light" @click="emit('close')">{{ t("Abbrechen") }}</button>
      <button type="button" class="button primary" :disabled="!!preview.error" @click="emit('apply', edit)">
        {{ t("Übernehmen") }}
      </button>
    </div>
  </FieldlineDialog>
</template>
<style scoped>
.ruling-confirm {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
  position: sticky;
  bottom: 0;
  background: var(--canvas);
  padding-block: 12px;
  border-top: 1px solid var(--line);
  margin: 14px 0 -18px;
}
.ruling-confirm strong, .ruling-confirm span { flex: 1 1 200px; font-size: 15px; }
.ruling-confirm span { color: var(--ink); font-weight: 650; }
.ruling-confirm button { min-height: 48px; }
@media (max-width: 550px) {
  .ruling-confirm strong, .ruling-confirm span { flex-basis: 100%; }
  .ruling-confirm button { flex: 1; }
}
</style>

<script setup lang="ts">
import { X } from "@lucide/vue";
import {
  editableInput,
  clearReturnDetails,
  effectiveReturnSpot,
  needsReturnSpot,
  labels,
  captureKinds,
  type CaptureKind,
  applyPlay,
  spotLabel,
  type Kind,
  type Play,
  type PlayInput,
} from "#shared/game";
const { t } = useMidfieldI18n();
const props = defineProps<{
  play: Play;
  roster: { number: string; name: string; team: string }[];
  home: string;
  away: string;
}>();
const emit = defineEmits<{
  close: [];
  save: [input: PlayInput, reason: string];
}>();
const draft = reactive<PlayInput>(editableInput(props.play));
const reason = ref("");
const dialog = ref<HTMLDialogElement>();
const titleId = useId();
const resultLabels: Record<PlayInput["result"], string> = {
  normal: "Down / Complete",
  incomplete: "Incomplete",
  interception: "Interception",
  fumble: "Fumble · lost",
  "fumble-kept": "Fumble · own",
  good: "Good",
  missed: "Miss",
  touchback: "Touchback",
  faircatch: "Fair Catch",
  downed: "Downed",
  out: "Out",
  blocked: "Block",
  muff: "Muff",
  onside: "Onside",
  "fumble-touchback": "Fumble · TB",
  "defensive-two": "Defense +2",
  "safety-one": "Defense +1",
  "offensive-safety-one": "Offense +1",
};
const resultsByKind: Partial<Record<Kind, PlayInput["result"][]>> = {
  run: ["normal", "fumble", "fumble-kept", "fumble-touchback"],
  pass: [
    "normal",
    "incomplete",
    "interception",
    "fumble",
    "fumble-kept",
    "fumble-touchback",
  ],
  sack: ["normal", "fumble", "fumble-kept", "fumble-touchback"],
  wildsnap: ["fumble-kept", "fumble", "fumble-touchback"],
  punt: [
    "normal",
    "touchback",
    "faircatch",
    "downed",
    "out",
    "blocked",
    "muff",
  ],
  kickoff: ["normal", "touchback", "faircatch", "downed", "out", "onside"],
  fieldgoal: ["good", "missed", "blocked", "muff"],
  pat: [
    "good",
    "missed",
    "blocked",
    "defensive-two",
    "safety-one",
    "offensive-safety-one",
  ],
  two: [
    "good",
    "missed",
    "blocked",
    "defensive-two",
    "safety-one",
    "offensive-safety-one",
  ],
};
const results = computed<PlayInput["result"][]>(() => {
  if (draft.throwaway) return ["incomplete"];
  const options = resultsByKind[draft.kind] ?? ["normal"];
  return options.filter((result) => result !== "fumble-touchback" || props.play.result === result);
});
const availableKinds = computed(() => {
  const options = captureKinds(props.play.before);
  if (!options.includes(props.play.kind)) options.push(props.play.kind);
  return options;
});
const selectedKind = computed<CaptureKind>({
  get: () => draft.throwaway ? "throwaway" : draft.kind,
  set(kind) {
    const wasThrowaway = draft.throwaway;
    draft.throwaway = kind === "throwaway";
    draft.kind = kind === "throwaway" ? "pass" : kind;
    if (kind === "throwaway") {
      draft.result = "incomplete";
      draft.yards = 0;
      draft.airYards = null;
      draft.target = "";
      draft.laterals = [];
    } else if (wasThrowaway || !results.value.includes(draft.result)) {
      draft.result = results.value[0]!;
    }
  },
});
const validation = computed(() => {
  try {
    applyPlay(props.play.before, draft, props.play.id);
    return "";
  } catch (error) {
    return error instanceof Error ? error.message : "Bitte die Eingabe prüfen.";
  }
});
watch(
  () => draft.kind,
  () => {
    if (!results.value.includes(draft.result)) draft.result = results.value[0]!;
  },
);
watch(() => [draft.kind, draft.result], () => {
  clearReturnDetails(draft);
  if (draft.kind !== "pass" || draft.result !== "incomplete") draft.throwaway = false;
});
function save() {
  if (!reason.value.trim() || validation.value) return;
  emit("save", draft, reason.value.trim());
}
onMounted(() => dialog.value?.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>
<template>
  <dialog
    ref="dialog"
    class="review-dialog"
    :aria-labelledby="titleId"
    :aria-describedby="`${titleId}-description`"
    @cancel.prevent="emit('close')"
  >
    <div class="review-head">
      <h2 :id="titleId">{{ t("Play prüfen") }}</h2>
      <button :aria-label="t('Review schließen')" @click="emit('close')">
        <X />
      </button>
    </div>
    <p :id="`${titleId}-description`">
      {{
        t("{down}. & {distance}", {
          down: play.before.down,
          distance: play.before.distance,
        })
      }}
      · {{ spotLabel(play.before.ball) }}.
      {{
        t(
          "Folgeplays werden neu berechnet. Ungültige Folgen blockieren das Speichern.",
        )
      }}
    </p>
    <div class="ruling-grid">
      <label
        >{{ t("Play")
        }}<select v-model="selectedKind" autofocus>
          <option v-for="kind in availableKinds" :key="kind" :value="kind">
            {{ t(kind === "throwaway" ? "Throwaway" : labels[kind]) }}
          </option>
        </select></label
      >
      <label>Yards<input v-model.number="draft.yards" type="number" /></label>
      <label
        >{{ t("Ergebnis")
        }}<select v-model="draft.result">
          <option v-for="r in results" :key="r" :value="r">
            {{
              t(
                r === "normal"
                  ? draft.kind === "pass"
                    ? "Complete"
                    : "Ballträger gestoppt"
                  : resultLabels[r],
              )
            }}
          </option>
        </select></label
      >
      <label
        >{{ t("Spieler")
        }}<select v-model="draft.player">
          <option value="">{{ t("Offen") }}</option>
          <option
            v-for="p in roster.filter((p) => p.team === play.before.possession)"
            :key="p.number"
            :value="p.number"
          >
            #{{ p.number }} {{ p.name }}
          </option>
        </select></label
      >
      <label v-if="draft.kind === 'pass' && draft.result === 'incomplete'" class="check-label">
        <input v-model="draft.throwaway" type="checkbox" />Throwaway
      </label>
      <label v-if="draft.kind === 'pass' && !draft.throwaway"
        >Receiver<select v-model="draft.target">
          <option value="">{{ t("Offen") }}</option>
          <option
            v-for="p in roster.filter((p) => p.team === play.before.possession)"
            :key="p.number"
            :value="p.number"
          >
            #{{ p.number }} {{ p.name }}
          </option>
        </select></label
      >
      <BallSpotInput v-if="needsReturnSpot(draft)" :model-value="effectiveReturnSpot(draft, play.before)" :label="t('Folgespot')"
        :max="draft.result === 'blocked' && draft.recoveryTeam === play.before.possession ? 100 : 99"
        @update:model-value="draft.returnSpot = $event; draft.kickSpotOverride = true" />
      <BallSpotInput v-if="draft.result === 'faircatch'" v-model="draft.fairCatchSpot" :label="t('Catch-Spot')" :min="0" />
      <label v-if="['blocked', 'muff', 'onside'].includes(draft.result)"
        >Recovery<select v-model="draft.recoveryTeam">
          <option :value="undefined">{{ t("Empfangendes Team") }}</option>
          <option value="home">{{ home }}</option>
          <option value="away">{{ away }}</option>
        </select></label
      >
    </div>
    <PlayRuling
      :draft="draft"
      :state="play.before"
      :roster="roster"
      :home="home"
      :away="away"
    />
    <label
      >{{ t("Grund · erforderlich")
      }}<input
        v-model="reason"
        :placeholder="t('Korrektur nach Review')"
        maxlength="200"
        @keydown.enter.prevent="save"
    /></label>
    <p v-if="validation" class="error-message" role="alert">
      {{ t(validation) }}
    </p>
    <slot />
    <div class="review-actions">
      <button class="button light" @click="emit('close')">
        {{ t("Abbrechen") }}</button
      ><button
        class="button primary"
        :disabled="!reason.trim() || !!validation"
        @click="save"
      >
        {{ t("Korrigieren") }}
      </button>
    </div>
  </dialog>
</template>

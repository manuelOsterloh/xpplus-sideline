<script setup lang="ts">
import type { FieldDirection } from "#shared/field";
import type { ReviewImpact } from "#shared/review";
import { missingDetails, type ReviewQueue, type ReviewSection } from "#shared/checklist";
import { deadBallSpot, recoverySpot } from "#shared/fumbles";
import { periodText, resultText, situationText } from "#shared/play-report";
import { selectKickOut } from "#shared/free-kick";
import { measuredPunt, recoveryOwner, selectBlock, selectMuff, setRecoveryOwner } from "#shared/kicks";
import { clearIncompatibleDetails, creditError } from "#shared/play-details";
import { Check, ChevronRight, History, X } from "@lucide/vue";
import { snapOptions, categories, type CallEntry } from "#shared/playbook";
import {
  editableInput,
  clearReturnDetails,
  effectiveReturnSpot,
  needsReturnSpot,
  kindLabel,
  captureKind,
  fairCatchDistance,
  captureKinds,
  type CaptureKind,
  returnType,
  type State,
  clockLabel,
  spotLabel,
  type Kind,
  type Play,
  type PlayInput,
  type Team,
} from "#shared/game";
const { t, locale, playCount } = useMidfieldI18n();
const props = defineProps<{
  play: Play;
  section: ReviewSection;
  fieldDirection: FieldDirection;
  queue?: ReviewQueue;
  hasNext?: boolean;
  simulate: (id: string, input: PlayInput) => ReviewImpact;
  revisions: { reason: string; at: string }[];
  roster: { number: string; name: string; team: string }[];
  home: string;
  away: string;
  season: string;
  playbook: CallEntry[];
}>();
const emit = defineEmits<{
  close: [];
  save: [input: PlayInput, reason: string, advance: boolean];
  skip: [];
}>();
const draft = reactive<PlayInput>(editableInput(props.play));
const fumbleEnd = computed(() => recoverySpot(draft) ?? deadBallSpot(props.play.before, draft.keptFumble));
const punt = computed(() => measuredPunt(props.play.before, draft));
const reason = ref("");
const missing = computed(() => missingDetails(props.play).filter(gap =>
  props.queue?.area === "all" || props.queue?.area === gap.area));
const original = editableInput(props.play);
const reasonChoices = computed(() => {
  const differs = (...keys: (keyof PlayInput)[]) =>
    keys.some((key) => JSON.stringify(original[key]) !== JSON.stringify(draft[key]));
  const choices: string[] = [];
  if (differs("player", "target", "tryReturner", "teamKick", "tackler", "assist", "hurry", "breakup", "secondBreakup", "lossExtraToAssist", "interceptor", "forcedBy", "recoveredBy", "blockedBy", "muffedBy"))
    choices.push("Spieler zugeordnet");
  if (differs("elapsed", "timeEstimated", "elapsedRecorded")) choices.push("Spielzeit geprüft");
  if (differs("kind", "result", "pressureGrounding", "throwaway", "tryType", "tryReturn", "tryReturnYards")) choices.push("Ergebnis korrigiert");
  if (differs("yards", "returnSpot", "measurePunt", "fairCatchSpot", "muffSpot", "blockRunFrom", "airYards"))
    choices.push("Yards korrigiert");
  if (differs("returns", "laterals", "keptFumble")) choices.push("Ballverlauf ergänzt");
  if (differs("kickOut", "penalties", "penaltyTeam", "penaltyMode", "untimedAfter")) choices.push("Strafe geprüft");
  if (differs("direction", ...categories.map(({ id }) => id))) choices.push("Playcall angepasst");
  if (differs("note")) choices.push("Notiz aktualisiert");
  return choices;
});
function formattedDate(value: string) {
  const at = new Date(value);
  if (!Number.isFinite(at.getTime())) return "";
  return new Intl.DateTimeFormat(locale.value, { dateStyle: "medium", timeStyle: "short" }).format(at);
}
const dialog = ref<HTMLDialogElement>();
const titleId = useId();
const callCategories = categories;
watch(() => draft.coverage, (coverage) => {
  const entry = props.playbook.find((item) => item.category === "coverage" && item.name === coverage);
  draft.coverageType = entry?.coverageType ?? "";
});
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
  kickoff: ["normal", "touchback", "faircatch", "downed", "out", "onside", "muff"],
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
  const options = captureKinds(props.play.before, props.season);
  const original = captureKind(props.play);
  if (!options.includes(original)) options.push(original);
  return options;
});
const selectedKind = computed<CaptureKind>({
  get: () => captureKind(draft),
  set(kind) {
    const wasThrowaway = draft.throwaway;
    draft.throwaway = kind === "throwaway";
    draft.fairCatchKick = kind === "faircatchkick" || undefined;
    draft.kind = kind === "throwaway" ? "pass" : kind === "faircatchkick" ? "fieldgoal" : kind;
    draft.measurePunt = kind === "punt" || undefined;
    if (draft.fairCatchKick) {
      draft.yards = fairCatchDistance(props.play.before) ?? 0;
      draft.creditedYards = null;
    }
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
const dirty = computed(() => JSON.stringify(original) !== JSON.stringify(draft));
const simulation = computed(() => {
  if (!dirty.value) return { error: "", impact: null };
  try {
    const error = creditError(draft);
    return { error, impact: error ? null : props.simulate(props.play.id, draft) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Bitte die Eingabe prüfen.", impact: null };
  }
});
const validation = computed(() => simulation.value.error);
const impact = computed(() => simulation.value.impact);
function summary(state: State) {
  const who = state.possession === "home" ? props.home : props.away;
  const time = periodText(state) + (state.overtime ? "" : " " + clockLabel(state.clock));
  const score = state.home + " : " + state.away;
  return state.ended ? "Final · " + score : [time, who, situationText(state, locale.value), spotLabel(state.ball)].join(" · ");
}
const rulings = computed(() => ({
  draft, state: props.play.before, fieldDirection: props.fieldDirection, season: props.season,
  roster: props.roster, home: props.home, away: props.away,
}));
const canReturn = computed(() => !!returnType(draft, props.play.before) || !!draft.returns?.length);
const canLateral = computed(() => ["run", "pass"].includes(draft.kind) &&
  !["interception", "incomplete"].includes(draft.result));
watch(
  () => draft.kind,
  () => {
    if (!results.value.includes(draft.result)) draft.result = results.value[0]!;
  },
);
watch([() => draft.kind, () => draft.result], () => {
  clearReturnDetails(draft);
  selectKickOut(draft, props.play.before);
  if (draft.result === "muff") selectMuff(draft, props.play.before);
  if (draft.result === "blocked") selectBlock(draft, props.play.before);
  if (draft.kind !== "pass" || draft.result !== "incomplete") draft.throwaway = false;
  clearIncompatibleDetails(draft);
  draft.recoveredBy = "";
});
const kickRecovery = computed(() => ["kickoff", "fieldgoal", "punt"].includes(draft.kind) &&
  ["blocked", "muff", "onside"].includes(draft.result));
const owner = computed(() => recoveryOwner(draft, props.play.before.possession));
function changeRecovery(event: Event) {
  setRecoveryOwner(draft, props.play.before.possession, (event.target as HTMLSelectElement).value as Team);
}
watch(() => draft.throwaway, () => clearIncompatibleDetails(draft));
const canSave = computed(() => dirty.value && !!reason.value.trim() && !validation.value);
function save(advance = false) {
  if (!canSave.value) return;
  emit("save", draft, reason.value.trim(), advance);
}
onMounted(() => {
  dialog.value?.showModal();
  if (props.section !== "main") {
    const section = dialog.value?.querySelector<HTMLElement>(".review-" + props.section);
    section?.querySelector("summary")?.focus({ preventScroll: true });
    section?.scrollIntoView({ block: "center" });
  }
});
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
      <div>
        <h2 :id="titleId">{{ t("Play prüfen") }}
          <span v-if="queue && queue.ids.length > 1" class="review-count">{{ queue.index + 1 }} / {{ queue.ids.length }}</span>
        </h2>
        <p>{{ play.before.possession === 'home' ? home : away }} · {{ periodText(play.before) }}{{ !play.before.overtime ? " " + clockLabel(play.before.clock) : "" }} · {{ situationText(play.before, locale) }} · {{ spotLabel(play.before.ball) }}</p>
      </div>
      <button autofocus :aria-label="t('Review schließen')" @click="emit('close')">
        <X />
      </button>
    </div>
    <p :id="`${titleId}-description`">
      <strong v-if="missing.length">{{ t("Prüfliste") }} · {{ missing.map(gap => t(gap.label)).join(" · ") }}</strong>
      {{
        t(
          "Folgeplays werden neu berechnet. Ungültige Folgen blockieren das Speichern.",
        )
      }}
    </p>
    <div class="ruling-grid">
      <label
        >{{ t("Play")
        }}<select v-model="selectedKind">
          <option v-for="kind in availableKinds" :key="kind" :value="kind">
            {{ t(kindLabel(kind)) }}
          </option>
        </select></label
      >
      <span v-if="draft.fairCatchKick">Fair Catch Kick · {{ draft.yards }} Yds</span>
      <span v-else-if="fumbleEnd !== undefined">{{ t("Endspot") }} · {{ spotLabel(fumbleEnd) }} · {{ fumbleEnd - play.before.ball }} Yds</span>
      <label v-else-if="punt !== undefined && draft.measurePunt" class="check-label">
        <input v-model="draft.measurePunt" type="checkbox" @change="draft.yards = punt!" />
        {{ t("Aus Ballposition berechnen") }} · {{ punt }} Yds
      </label>
      <label v-else-if="!['pat', 'two', 'kickoff', 'spike'].includes(draft.kind) && !['incomplete','interception'].includes(draft.result)">
        {{ t("Yards") }}
        <input v-model.number="draft.yards" type="number" @input="draft.creditedYards = null" />
        <button v-if="punt !== undefined" type="button" class="button light" @click="draft.measurePunt = true; draft.creditedYards = null">
          {{ t("Aus Spot") }} · {{ punt }} Yds
        </button>
      </label>
      <label
        >{{ t("Ergebnis")
        }}<select v-model="draft.result">
          <option v-for="r in results" :key="r" :value="r">
            {{ resultText({ ...draft, result: r, throwaway: r === 'incomplete' && draft.throwaway }, locale) }}
          </option>
        </select></label
      >
      <TryPlayers v-if="draft.kind === 'two'" :draft="draft" :players="roster.filter(p => p.team === play.before.possession)" />
      <JerseySelect v-else-if="!draft.teamKick" v-model="draft.player" :label="t('Spieler')" :players="roster.filter(p => p.team === play.before.possession)" />
      <label v-if="['run', 'pass', 'sack'].includes(draft.kind)">
        {{ t("Richtung") }}
        <select v-model="draft.direction">
          <option v-for="direction in ['Nicht erfasst', 'Links', 'Mitte', 'Rechts']" :key="direction" :value="direction">{{ t(direction) }}</option>
        </select>
      </label>
      <label v-if="play.throwaway && draft.kind === 'pass' && draft.result === 'incomplete'" class="check-label">
        <input v-model="draft.throwaway" type="checkbox" />Throwaway
      </label>
      <JerseySelect v-if="draft.kind === 'pass' && !draft.throwaway" v-model="draft.target"
        :label="t('Receiver')" :players="roster.filter(p => p.team === play.before.possession)" />
      <KickoffOut v-if="draft.kind === 'kickoff' && draft.result === 'out'" :draft="draft" :state="play.before" />
      <BallSpotInput v-if="needsReturnSpot(draft)" :model-value="effectiveReturnSpot(draft, play.before)" :label="kickRecovery ? t('Folgespot') + ' · ' + (owner === 'home' ? home : away) : t('Folgespot')"
        :max="draft.result === 'muff' || (draft.result === 'blocked' && draft.recoveryTeam === play.before.possession && (!draft.blockType || draft.blockRunFrom != null)) ? 100 : 99"
        @update:model-value="draft.returnSpot = $event; draft.kickSpotOverride = true" />
      <BallSpotInput v-if="draft.result === 'faircatch'" v-model="draft.fairCatchSpot" :label="t('Catch-Spot')" :min="0" />
      <FumbleRuling v-if="draft.result === 'fumble-kept' && ['run', 'pass', 'sack'].includes(draft.kind)"
        :draft="draft" :state="play.before" :players="roster.filter(p => p.team === play.before.possession)" />
      <BlockSpot v-if="draft.blockType" :draft="draft" :state="play.before" :home="home" :away="away" />
      <MuffSpot v-if="draft.result === 'muff'" :draft="draft" :state="play.before" :home="home" :away="away" />
      <label v-if="kickRecovery"
        >{{ t("Recovery") }}<select :value="draft.result === 'onside' && !draft.recoveryTeam ? '' : owner" @change="changeRecovery">
          <option value="" disabled>{{ t("Team wählen") }}</option>
          <option value="home">{{ home }}</option>
          <option value="away">{{ away }}</option>
        </select></label
      >
    </div>
    <details class="review-section review-details" :open="section === 'details'">
      <summary>{{ t("Spielzugdetails") }}</summary>
      <PlayDetails :draft="draft" :state="play.before" :roster="roster" :home="home" :away="away" review />
    </details>
    <details class="review-section review-call-details">
      <summary>{{ t("Play Call") }}</summary>
      <p v-if="draft.audibleFrom">Audible · {{ t("Ursprünglicher Call") }} · {{ draft.audibleFrom }}</p>
      <template v-for="side in play.before.possession === 'home' ? ['offense', 'defense'] : ['defense', 'offense']" :key="side">
        <h3>{{ t(side === 'offense' ? 'Offense' : 'Defense') }}</h3>
        <div class="ruling-grid">
          <label v-for="category in callCategories.filter((item) => item.side === side)" :key="category.id">
            {{ t(category.name) }}
            <select v-if="category.id === 'snap'" v-model="draft.snap">
              <option value="">{{ t("Offen") }}</option>
              <option v-for="name in snapOptions" :key="name" :value="name">{{ name }}</option>
            </select>
            <input v-else v-model="draft[category.id]" :list="`${titleId}-${category.id}`" maxlength="100" />
            <datalist :id="`${titleId}-${category.id}`">
              <option v-for="entry in playbook.filter((item) => item.category === category.id)" :key="entry.id" :value="entry.name" />
            </datalist>
          </label>
          <label v-if="side === 'defense'">
            {{ t('Coverage Type') }}
            <select v-model="draft.coverageType">
              <option value="">{{ t('Offen') }}</option>
              <option value="Man">Man</option>
              <option value="Zone">Zone</option>
            </select>
          </label>
        </div>
      </template>
    </details>
    <details v-if="canReturn" class="review-section review-ruling" :open="section === 'ruling' || !!play.returns?.length">
      <summary>Returns</summary>
      <PlayRuling v-bind="rulings" section="returns" />
    </details>
    <details v-if="canLateral" class="review-section" :open="!!play.laterals?.length">
      <summary>Laterals</summary>
      <PlayRuling v-bind="rulings" section="laterals" />
    </details>
    <details class="review-section review-penalties" :open="!!play.penalties?.length">
      <summary>{{ t("Strafen") }}</summary>
      <PlayRuling v-bind="rulings" section="penalties" :assessed="dirty ? impact?.play.penalties : play.penalties" />
    </details>
    <details v-if="revisions.length" class="review-section review-history">
      <summary><History :size="17" /> {{ t("Bisherige Korrekturen") }} · {{ revisions.length }}</summary>
      <ol>
        <li v-for="(entry, index) in [...revisions].reverse()" :key="index">
          <time :datetime="entry.at">{{ formattedDate(entry.at) }}</time>{{ entry.reason }}
        </li>
      </ol>
    </details>
    <label
      >{{ t("Grund · erforderlich")
      }}<input
        v-model="reason"
        :placeholder="t('Korrektur nach Review')"
        maxlength="200"
        @keydown.enter.prevent="save()"
    /></label>
    <div class="review-actions" :class="{ 'has-next': hasNext }">
      <div v-if="reasonChoices.length" class="review-reasons" role="group" :aria-label="t('Grund auswählen')">
        <button v-for="choice in reasonChoices" :key="choice" type="button" class="button light"
          :aria-pressed="reason === t(choice)" @click="reason = t(choice)">
          <Check v-if="reason === t(choice)" :size="16" />{{ t(choice) }}
        </button>
      </div>
      <slot />
      <p v-if="validation" class="error-message" role="alert">{{ t(validation) }}</p>
      <div v-else-if="impact?.immediateChange" class="review-impact" role="status">
        <strong>{{ t("Danach") }} · {{ summary(impact.play.after) }}</strong>
        <span v-if="impact.following">{{ t("Neu berechnet") }} · {{ playCount(impact.following) }}</span>
        <span v-if="impact.currentChange && impact.following">{{ t("Jetzt") }} · {{ summary(impact.current) }}</span>
        <span v-if="impact.currentChange && !impact.current.ended &&
          (impact.play.after.home !== play.after.home || impact.play.after.away !== play.after.away)">
          {{ home }} {{ impact.current.home }} : {{ impact.current.away }} {{ away }}
        </span>
      </div>
      <button type="button" class="button light review-cancel" @click="emit('close')">
        {{ t("Abbrechen") }}
      </button>
      <button type="button" class="button primary" :disabled="!canSave" @click="save()">
        {{ t("Korrigieren") }}
      </button>
      <button v-if="hasNext && !dirty" type="button" class="button light review-next" :aria-label="t('Spielzug überspringen')" @click="emit('skip')">
        {{ t("Überspringen") }} <ChevronRight :size="18" />
      </button>
      <button v-else-if="hasNext" type="button" class="button light review-next" :aria-label="t('Korrigieren und weiter')" :disabled="!canSave" @click="save(true)">
        <span>{{ t("Korrigieren und weiter") }}</span><b>{{ t("Weiter") }}</b> <ChevronRight :size="18" />
      </button>
    </div>
  </dialog>
</template>

<style scoped>
.review-dialog { scroll-padding-block: 74px 130px; }
.review-head {
  position: sticky;
  top: -24px;
  z-index: 3;
  margin-top: -12px;
  padding-block: 12px;
  color: var(--ink);
  background: var(--surface);
  border-bottom: 1px solid var(--line);
}
.review-head h2 { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 0; }
.review-count { font-size: 15px; color: var(--muted); font-variant-numeric: tabular-nums; }
.review-head p { font-size: 14px; margin: 3px 0 0; font-weight: 600; color: var(--muted); }
.review-dialog > p strong { display: block; margin-bottom: 4px; }
.review-head button { flex-shrink: 0; color: var(--ink); background: var(--surface-soft); border-radius: 8px; }
.review-section {
  margin-block: 12px;
  padding-inline: 14px;
  border: 1px solid var(--line);
  background: var(--canvas);
  border-radius: 10px;
}
.review-section summary {
  padding: 14px 0;
  min-height: 48px;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}
.review-section[open] {
  padding-bottom: 14px;
}
.review-history summary svg { vertical-align: text-bottom; }
.review-history ol { margin: 0; padding: 0; list-style: none; }
.review-history li { padding-block: 8px; overflow-wrap: anywhere; font-weight: 600; }
.review-history time { display: block; color: var(--muted); font-size: 13px; font-weight: 500; }
.review-reasons { display: flex; flex: 1 1 100%; gap: 6px; overflow-x: auto; min-width: 0; scroll-padding-inline: 8px; }
.review-dialog .review-actions .review-reasons button { min-height: 44px; padding-inline: 12px; flex-shrink: 0; }
.review-reasons .button[aria-pressed="true"] { background: var(--club-primary); color: var(--on-primary); }
.review-section h3 {
  margin-block: 12px;
  font-size: 16px;
}
.review-dialog > .ruling-grid, .review-call-details .ruling-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(204px, 100%), 1fr));
  gap: 12px;
}
.review-dialog .ruling-grid label {
  min-width: 0;
  gap: 6px;
  color: var(--ink);
  font-size: 14px;
}
.review-dialog :is(input:not([type="checkbox"]), select) {
  min-width: 0;
  width: 100%;
  border: 1px solid var(--line);
  font-size: 16px;
  min-height: 48px;
  padding-inline: 10px;
}
.review-dialog :deep(.ball-spot-controls .situation-stepper input) {
  width: 54px;
  min-height: 44px;
  padding: 2px;
}
.review-dialog > .ruling-grid > :is(.ball-spot-input, .muff-spot, .block-spot, .try-players) { grid-column: 1 / -1; }
.review-dialog .review-actions {
  flex-wrap: wrap;
  gap: 8px;
  border-top: 1px solid var(--line);
  padding-block: 12px;
  z-index: 3;
}
.review-actions .error-message, .review-actions :deep(.error-message), .review-impact {
  flex: 1 1 100%;
  margin: 0;
  line-height: 1.35;
}
.review-impact {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  justify-content: space-between;
  align-items: center;
  font-size: 15px;
  font-variant-numeric: tabular-nums;
  color: var(--ink);
}
.review-impact span { font-size: 14px; color: var(--muted); }
.review-dialog .review-actions button {
  min-height: 48px;
  padding-inline: 18px;
}
.review-cancel { margin-right: auto; }
.review-next { gap: 2px; }
.review-next b { display: none; }
@media (max-width: 635px) {
  .review-actions.has-next .review-cancel, .review-next span { display: none; }
  .review-next b { display: inline; }
  .review-actions.has-next > button { flex: 1 1 auto; }
}
@media (max-height: 500px) {
  .review-dialog .review-actions { position: static; }
}
@media (max-width: 540px) {
  .review-dialog { padding: 12px; border-radius: 14px; }
  .review-head { top: -12px; padding-block: 8px; }
  .review-dialog .review-actions { bottom: -12px; padding-block: 10px; }
  .review-dialog .review-actions button { padding-inline: 8px; }
  .review-head h2 { font-size: 19px; }
  .review-head p { font-size: 12px; }
  .review-impact { gap: 2px 6px; font-size: 14px; }
  .review-impact span { font-size: 13px; }
}
</style>

<script setup lang="ts">
import type { FieldDirection } from "#shared/field";
import { changeRecoveryTeam, moveReturnPoint } from "#shared/return-chain";
import { endZoneOption, returnEnd } from "#shared/end-zone";
import { addReturn, changeReturner } from "#shared/kicks";
import { Plus, X, Repeat2 } from "@lucide/vue";
import {
  other,
  returnType,
  spotLabel,
  type ReturnLeg,
  type PlayInput,
  type Team,
  type Penalty,
  type State,
} from "#shared/game";
const { t } = useMidfieldI18n();
const props = defineProps<{
  draft: PlayInput;
  assessed?: Penalty[];
  section?: "penalties" | "laterals" | "returns";
  state: State;
  fieldDirection: FieldDirection;
  season: string;
  roster: { number: string; name: string; team: string }[];
  home: string;
  away: string;
}>();
const penalties = computed(() => !props.section || props.section === "penalties");
const laterals = computed(() => !props.section || props.section === "laterals");
const returns = computed(() => !props.section || props.section === "returns");
type Preset = {
  name: string;
  yards: number;
  mode?: Penalty["mode"];
  timing?: Penalty["timing"];
};
const offenseFouls = computed<Preset[]>(() => [
  { name: "False Start", yards: 5, timing: "before" },
  { name: "Holding", yards: 10 },
  { name: "Illegal Formation", yards: 5 },
  { name: "Illegal Motion", yards: 5 },
  { name: "Delay of Game", yards: 5, timing: "before" },
  { name: "Offensive Pass Interference", yards: Number(props.season) >= 2026 ? 10 : 15 },
]);
const defenseFouls: Preset[] = [
  { name: "Offside", yards: 5 },
  { name: "Defensive Holding", yards: 10, mode: "first" },
  { name: "Defensive Pass Interference", yards: 15, mode: "first" },
  { name: "Roughing the Passer", yards: 15, mode: "first" },
  { name: "Facemask", yards: 15, mode: "first" },
];
const foulGroups = computed(() => [
  { side: "Offense", team: props.state.possession, fouls: offenseFouls.value },
  { side: "Defense", team: other(props.state.possession), fouls: defenseFouls },
]);
const statusOptions = [
  ["accepted", "Accepted"],
  ["declined", "Declined"],
  ["offsetting", "Offsetting"],
] as const;
const timingOptions = [
  ["before", "Vor dem Snap"],
  ["live", "Live Ball"],
  ["dead", "Dead Ball"],
] as const;
const spotOptions = [
  ["previous", "Previous Spot"],
  ["end", "End Spot"],
  ["foul", "Foul Spot"],
  ["kickoff", "Nächster Kickoff"],
] as const;
const downOptions = [
  ["repeat", "Wiederholen"],
  ["first", "First Down"],
  ["loss", "Loss of Down"],
  ["next", "Play zählt"],
] as const;
function addPenalty(team: Team, preset?: Preset) {
  (props.draft.penalties ||= []).push({
    name: preset?.name ?? "",
    team,
    status: "accepted",
    timing: preset?.timing ?? "live",
    spot: "previous",
    foulSpot: props.state.ball,
    yards: preset?.yards ?? 5,
    halfDistance: false,
    mode: preset?.mode ?? "repeat",
    keepStats: false,
    safety: false,
  });
}
function setTiming(foul: Penalty, timing: Penalty["timing"]) {
  if (timing === foul.timing) return;
  foul.timing = timing;
  if (timing === "dead" && foul.spot === "previous") foul.spot = "end";
  if (timing === "before") {
    foul.spot = "previous";
    foul.afterChange = false;
    foul.carryOver = false;
  }
}
const editor = ref<HTMLDivElement>();
const lastLeg = computed(() => (props.draft.returns?.length ?? 0) - 1);
function setPoint(index: number, key: "from" | "to", spot: number) {
  moveReturnPoint(props.draft.returns ?? [], index, key, spot);
}
function selectEnd(r: ReturnLeg, decision?: ReturnLeg["endZone"]) {
  r.to = 0;
  r.endZone = decision;
}
const endChoices = computed(() => (props.draft.returns ?? []).map((r, i, legs) =>
  i === legs.length - 1 ? endZoneOption(r, legs[i - 1]) : undefined));
async function leg() {
  const type = returnType(props.draft, props.state);
  if (!type) return;
  addReturn(props.draft, props.state, type);
  await nextTick();
  const field = editor.value?.querySelector<HTMLElement>(".return-field");
  field?.querySelector<HTMLElement>(".playing-field")?.focus({ preventScroll: true });
  field?.scrollIntoView({ block: "center" });
}
const returnable = computed(
  () =>
    !!returnType(props.draft, props.state) &&
    !(
      props.draft.returns?.length &&
      [0, 100].includes(props.draft.returns.at(-1)!.to)
    ),
);
const lateralable = computed(
  () =>
    ["run", "pass"].includes(props.draft.kind) &&
    !["interception", "incomplete"].includes(props.draft.result),
);
</script>
<template>
  <div ref="editor" class="ruling-editor" :class="{ 'return-editor': returns }">
    <div v-if="penalties" class="foul-presets">
      <fieldset v-for="group in foulGroups" :key="group.side">
        <legend>
          {{ group.side }} · {{ group.team === "home" ? home : away }}
        </legend>
        <div class="ruling-actions">
          <button
            v-for="preset in group.fouls"
            :key="preset.name"
            type="button"
            class="button light"
            @click="addPenalty(group.team, preset)"
          >
            {{ preset.name }}
          </button>
          <button
            type="button"
            class="button light"
            @click="addPenalty(group.team)"
          >
            <Plus :size="15" /> {{ t("Anderes Foul") }}
          </button>
        </div>
      </fieldset>
    </div>
    <div class="ruling-actions" v-if="laterals && lateralable">
      <button
        type="button"
        class="button light"
        @click="(draft.laterals ||= []).push({ player: '', yards: 0 })"
      >
        <Plus :size="18" /> Lateral
      </button>
    </div>
    <template v-if="penalties">
      <p class="ruling-hint">
        {{
          t(
            "Entscheidung der Officials übernehmen. Statistik-Yards enden am legalen Fortschritt, vor der Strafdistanz.",
          )
        }}
      </p>
      <fieldset v-for="(f, i) in draft.penalties" :key="i" class="ruling-card">
        <legend>{{ t("Strafe {n}", { n: i + 1 }) }}</legend>
        <button
          type="button"
          class="remove-rule"
          :aria-label="t('Strafe {n} entfernen', { n: i + 1 })"
          @click="draft.penalties?.splice(i, 1)"
        >
          <X :size="18" />
        </button>
        <div class="ruling-grid">
          <label
            >Foul<input
              v-model="f.name"
              maxlength="100"
              placeholder="Holding, DPI …"
          /></label>
          <RuleChoice
            v-model="f.team"
            :label="t('Gegen')"
            :options="[
              ['home', home],
              ['away', away],
            ]"
          />
          <RuleChoice
            v-model="f.status"
            :label="t('Entscheidung')"
            :options="statusOptions"
          />
          <template v-if="f.status === 'accepted'">
            <RuleChoice
              :model-value="f.timing"
              @update:model-value="setTiming(f, $event)"
              :label="t('Zeitpunkt')"
              :options="timingOptions"
            />
            <RuleChoice
              v-model="f.spot"
              :label="t('Enforcement')"
              :options="spotOptions"
            />
            <BallSpotInput
              v-if="f.spot === 'foul'"
              v-model="f.foulSpot"
              :label="t('Foul Spot')"
              :min="0"
              :max="100"
            />
            <label
              >{{ t("Straf-Yards") }}
              <input v-if="f.halfDistance" type="number" disabled :value="assessed?.[i]?.yards" placeholder="—" />
              <input v-else v-model.number="f.yards" type="number" min="0" max="99" />
            </label>
            <RuleChoice v-model="f.mode" label="Down" :options="downOptions" />
            <label class="check-label"
              ><input v-model="f.halfDistance" type="checkbox" />
              {{ t("Half Distance") }}</label
            >
            <label v-if="f.timing === 'live'" class="check-label"
              ><input v-model="f.keepStats" type="checkbox" />
              {{ t("Play-Statistik zählt") }}</label
            >
            <label class="check-label"
              ><input v-model="f.safety" type="checkbox" />
              {{ t("Safety verhängt") }}</label
            >
          </template>
          <template v-if="state.overtime && f.status !== 'declined'">
            <label class="check-label"
              ><input v-model="f.afterChange" type="checkbox" />
              {{ t("Nach Ballwechsel") }}</label
            >
            <label v-if="f.afterChange" class="check-label"
              ><input v-model="f.carryOver" type="checkbox" />
              {{ t("Übertrag laut Officials") }}</label
            >
            <small v-if="f.afterChange">{{
              t(
                "OT: gewöhnliche Fouls werden per Regel abgelehnt; ein eigener Live-Ball-Foul annulliert den Score. Übertrag nur für die Ausnahmen nach 3-1-3g.",
              )
            }}</small>
          </template>
        </div>
      </fieldset>
      <label v-if="draft.penalties?.length" class="check-label">
        <input v-model="draft.untimedAfter" type="checkbox" />
        {{ t("Untimed Down angeordnet") }}
      </label>
    </template>
    <fieldset
      v-for="(r, i) in returns ? draft.returns : []"
      :key="`r${i}`"
      class="ruling-card return-card"
    >
      <legend>{{ i === 0 ? "Return" : r.type === "fumble" ? t("Recovery") : "Lateral" }} {{ i + 1 }} · {{ r.team === 'home' ? home : away }}</legend>
      <button
        type="button"
        class="remove-rule"
        v-if="i === lastLeg"
        :aria-label="t('Return {n} entfernen', { n: i + 1 })"
        @click="draft.returns?.splice(i, 1)"
      >
        <X :size="18" />
      </button>
      <ReturnField v-if="i === lastLeg" :follow="i > 0" :leg="r" :state="state" :home="home" :away="away"
        :direction="fieldDirection" @change="(key, spot) => setPoint(i, key, spot)" />
      <div class="ruling-grid return-grid">
        <label v-if="i === lastLeg && draft.returns?.[i - 1]?.fumbled"
          >Team<select :value="r.team" @change="changeRecoveryTeam(draft.returns ?? [], i, ($event.target as HTMLSelectElement).value as Team)">
            <option value="home">{{ home }}</option>
            <option value="away">{{ away }}</option>
          </select></label
        >
        <JerseySelect :model-value="r.player" :label="t('Returner')" :players="roster.filter(p => p.team === r.team)"
          @update:model-value="changeReturner(draft, i, $event)" />
        <label v-if="i === lastLeg" class="check-label"
          ><input v-model="r.fumbled" type="checkbox" @change="r.endZone = undefined" />
          {{ t("Fumble am Ende") }}</label
        >
        <BallSpotInput
          :model-value="r.from" @update:model-value="setPoint(i, 'from', $event)"
          :label="t('Return von')"
          :min="0"
          :max="100"
        />
        <BallSpotInput
          :model-value="r.to" @update:model-value="setPoint(i, 'to', $event)"
          :label="t('Return bis')"
          :min="0"
          :max="100"
        />
      </div>
      <div v-if="endChoices[i]" class="end-decision" role="group" :aria-label="t('Endzonenentscheidung')">
        <button type="button" class="button light" :aria-pressed="!!r.endZone" @click="selectEnd(r, endChoices[i])">
          {{ endChoices[i] === "touchback" ? "Touchback" : t("Momentum-Regel") }}
        </button>
        <button type="button" class="button light" :aria-pressed="!r.endZone && r.to === 0" @click="selectEnd(r)">Safety</button>
      </div>
      <p v-if="r.endZone" role="status">
        <strong>{{ spotLabel(returnEnd(r)) }} · </strong>
        {{ t(r.endZone === "momentum"
          ? "Nur bei bestätigter Entscheidung. Ball am ursprünglichen Fang- oder Recovery-Spot."
          : "An der eigenen Goal Line gesichert. Touchback nur nach Entscheidung der Officials.") }}
      </p>
      <p v-else>
        {{ r.to - r.from }} {{ Math.abs(r.to - r.from) === 1 ? "Yard" : "Yards" }} ·
        {{
          r.to === 100
            ? "Touchdown"
            : r.to === 0
              ? "Safety"
              : t("Ball im Feld")
        }}. <span v-if="r.fumbled">{{ t("Nach Fumble eine Recovery ergänzen.") }}</span>
      </p>
    </fieldset>
    <div v-if="returns && returnable" class="ruling-actions">
      <button type="button" class="button light" @click="leg">
        <Repeat2 :size="18" /> {{ draft.returns?.length ? draft.returns.at(-1)?.fumbled ? t("Recovery") : "Lateral" : "Return" }}
      </button>
    </div>
    <template v-if="laterals">
      <fieldset
        v-for="(l, i) in draft.laterals"
        :key="`l${i}`"
        class="ruling-card"
      >
        <legend>Lateral {{ i + 1 }}</legend>
        <button
          type="button"
          class="remove-rule"
          :aria-label="t('Lateral {n} entfernen', { n: i + 1 })"
          @click="draft.laterals?.splice(i, 1)"
        >
          <X :size="18" />
        </button>
        <div class="ruling-grid">
          <JerseySelect v-model="l.player" :label="t('Empfänger')" :players="roster.filter(p => p.team === state.possession)" />
          <label
            >{{ t("Yards ab Lateral")
            }}<input v-model.number="l.yards" type="number"
          /></label>
        </div>
        <p>
          {{
            t(
              "Teil der gesamten Play-Yards. Keine zusätzliche Reception oder Rush Attempt.",
            )
          }}
        </p>
      </fieldset>
    </template>
  </div>
</template>
<style scoped>
.end-decision { display: flex; flex-wrap: wrap; gap: 8px; margin-block: 10px 0; }
.end-decision .button { min-height: 46px; padding-inline: 12px; }
.end-decision .button[aria-pressed="true"] { color: var(--on-primary); background: var(--club-primary); }
.ruling-editor.return-editor { padding-block: 0; }
.ruling-editor.return-editor .return-card { margin-block: 8px; padding-block: 24px 8px; }
.return-card p { margin-block: 8px 0; font-size: 14px; }
.return-grid { align-items: end; }
.return-grid .jersey-select + .ball-spot-input { grid-column-start: 1; }
.return-grid :deep(.ball-spot-controls) { gap: 5px; }
.return-grid :deep(.ball-side) { gap: 4px; }
.return-grid :deep(.ball-side button) { padding-inline: 5px; }
.return-grid :deep(.situation-stepper input) { padding: 2px; min-height: 44px; width: 52px; }
.ruling-editor .check-label { min-height: 48px; font-size: 14px; cursor: pointer; }
.ruling-editor .ruling-actions button { min-height: 44px; }
@media (max-width: 700px) {
  .ruling-editor { padding: 10px; }
  .ruling-card { margin: 10px 0; padding: 20px 10px 10px; min-width: 0; }
  .ruling-grid { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .return-grid :deep(.situation-stepper input) { width: 44px; }
  .return-grid :deep(.ball-side button) { padding-inline: 2px; }
}
.foul-presets {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr));
  gap: 12px;
}
.foul-presets fieldset {
  min-width: 0;
  border: 0;
  padding: 0;
}
.foul-presets legend {
  font-weight: 700;
  margin-block-end: 8px;
}
.foul-presets .ruling-actions {
  gap: 5px;
}
.foul-presets button {
  min-height: 44px;
  padding: 5px 9px;
  font-size: 0.85rem;
}
</style>

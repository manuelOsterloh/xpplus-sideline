<script setup lang="ts">
import { Plus, X, Repeat2 } from "@lucide/vue";
import {
  other,
  returnType,
  type PlayInput,
  type Team,
  type Penalty,
  type State,
  type ReturnLeg,
} from "#shared/game";
const { t } = useMidfieldI18n();
const props = defineProps<{
  draft: PlayInput;
  live?: boolean;
  penaltiesOpen?: boolean;
  lateralsOpen?: boolean;
  state: State;
  roster: { number: string; name: string; team: string }[];
  home: string;
  away: string;
}>();
type Preset = {
  name: string;
  yards: number;
  mode?: Penalty["mode"];
  timing?: Penalty["timing"];
};
const offenseFouls: Preset[] = [
  { name: "False Start", yards: 5, timing: "before" },
  { name: "Holding", yards: 10 },
  { name: "Illegal Formation", yards: 5 },
  { name: "Illegal Motion", yards: 5 },
  { name: "Delay of Game", yards: 5, timing: "before" },
  { name: "Offensive Pass Interference", yards: 15 },
];
const defenseFouls: Preset[] = [
  { name: "Offside", yards: 5 },
  { name: "Defensive Holding", yards: 10, mode: "first" },
  { name: "Defensive Pass Interference", yards: 15, mode: "first" },
  { name: "Roughing the Passer", yards: 15, mode: "first" },
  { name: "Facemask", yards: 15, mode: "first" },
];
const foulGroups = computed(() => [
  { side: "Offense", team: props.state.possession, fouls: offenseFouls },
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
function leg() {
  const list = (props.draft.returns ||= []);
  const last = list.at(-1);
  const team = last
    ? last.fumbled
      ? other(last.team)
      : last.team
    : other(props.state.possession);
  const from = last ? (team === last.team ? last.to : 100 - last.to) : 20;
  const type: ReturnLeg["type"] = last
    ? last.fumbled
      ? "fumble"
      : "lateral"
    : returnType(props.draft, props.state)!;
  list.push({ team, from, to: from, player: "", type, fumbled: false });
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
  <div
    v-if="
      !live ||
      penaltiesOpen ||
      lateralsOpen ||
      returnable ||
      draft.returns?.length
    "
    class="ruling-editor"
  >
    <div v-if="!live || penaltiesOpen" class="foul-presets">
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
    <div class="ruling-actions">
      <button v-if="returnable" type="button" class="button light" @click="leg">
        <Repeat2 :size="18" /> Return
      </button>
      <button
        v-if="lateralable && (!live || lateralsOpen)"
        type="button"
        class="button light"
        @click="(draft.laterals ||= []).push({ player: '', yards: 0 })"
      >
        <Plus :size="18" /> Lateral
      </button>
    </div>
    <template v-if="!live || penaltiesOpen">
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
              v-model="f.timing"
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
              >{{ t("Straf-Yards")
              }}<input
                v-model.number="f.yards"
                type="number"
                min="0"
                max="99"
                :disabled="f.halfDistance"
            /></label>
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
      v-for="(r, i) in draft.returns"
      :key="`r${i}`"
      class="ruling-card"
    >
      <legend>Return {{ i + 1 }}</legend>
      <button
        type="button"
        class="remove-rule"
        :aria-label="t('Return {n} entfernen', { n: i + 1 })"
        @click="draft.returns?.splice(i, 1)"
      >
        <X :size="18" />
      </button>
      <div class="ruling-grid">
        <label
          >Team<select v-model="r.team" @change="r.player = ''">
            <option value="home">{{ home }}</option>
            <option value="away">{{ away }}</option>
          </select></label
        >
        <label
          >{{ t("Spieler")
          }}<select v-model="r.player">
            <option value="">{{ t("Offen") }}</option>
            <option
              v-for="p in roster.filter((p) => p.team === r.team)"
              :key="p.number"
              :value="p.number"
            >
              #{{ p.number }} {{ p.name }}
            </option>
          </select></label
        >
        <label
          >{{ t("Typ")
          }}<select v-model="r.type">
            <option value="punt">Punt</option>
            <option value="kickoff">Kickoff</option>
            <option value="fieldgoal">Field Goal</option>
            <option value="interception">Interception</option>
            <option value="fumble">Recovery</option>
            <option value="lateral">Lateral</option>
          </select></label
        >
        <BallSpotInput
          v-model="r.from"
          :label="t('Return von')"
          :min="0"
          :max="100"
        />
        <BallSpotInput
          v-model="r.to"
          :label="t('Return bis')"
          :min="0"
          :max="100"
        />
        <label class="check-label"
          ><input v-model="r.fumbled" type="checkbox" />
          {{ t("Fumble am Ende") }}</label
        >
      </div>
      <p>
        {{ r.to - r.from }} Yards ·
        {{
          r.to === 100
            ? "Touchdown"
            : r.to === 0
              ? "Safety"
              : t("Ball im Feld")
        }}. {{ t("Nach Fumble eine Recovery ergänzen.") }}
      </p>
    </fieldset>
    <template v-if="!live || lateralsOpen">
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
          <label
            >{{ t("Empfänger")
            }}<select v-model="l.player">
              <option value="">{{ t("Wählen") }}</option>
              <option
                v-for="p in roster.filter((p) => p.team === state.possession)"
                :key="p.number"
                :value="p.number"
              >
                #{{ p.number }} {{ p.name }}
              </option>
            </select></label
          >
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
  min-height: 42px;
  padding: 5px 9px;
  font-size: 0.85rem;
}
</style>

<script setup lang="ts">
import { X } from "@lucide/vue";
import { canEndRegulation, other, parseClockInput, type Play, type State, type Team } from "#shared/game";
import type { ReplayChallenge } from "#shared/play-log";
const kicking = defineModel<Team>("kicking", { required: true });
const props = defineProps<{
  state: State;
  left: boolean;
  section: "score" | "field" | "clock" | "controls";
  home: string;
  away: string;
  clockLimit: number;
  playClockDefault: number;
  canUndo: boolean;
  latest?: Play;
  challenges?: Record<Team, number>;
}>();
const emit = defineEmits<{
  close: [];
  section: [section: typeof props.section];
  change: [values: Partial<State>];
  timeout: [team: Team];
  challenge: [playId: string, team: Team, outcome: ReplayChallenge["outcome"]];
  undo: [];
  advance: [];
  overtime: [first: Team];
  nextFirst: [first: Team];
  end: [];
  endClock: [seconds: number];
}>();
const { t } = useMidfieldI18n();
const tabs = {
  field: "Spielsituation",
  score: "Spielstand",
  clock: "Spieluhr",
  controls: "Timeouts & Quarter",
} as const;
const hashes = { left: "Links", middle: "Mitte", right: "Rechts" } as const;
const first = ref<Team>("home");
const challengeTarget = ref<Team | null>(null);
watch([() => props.latest?.id, () => props.challenges], () => { challengeTarget.value = null; });
function chooseChallenge(outcome: ReplayChallenge["outcome"]) {
  const team = challengeTarget.value;
  challengeTarget.value = null;
  if (team && props.latest) emit("challenge", props.latest.id, team, outcome);
}
const clockAfter = ref("");
const clockError = ref("");
function setEndClock() {
  const time = parseClockInput(clockAfter.value);
  if (time === null) {
    clockError.value = "Uhrzeit als MM:SS oder MMSS eingeben.";
    return;
  }
  if (time > props.state.clock) {
    clockError.value = "Endzeit muss vor der aktuellen Uhrzeit liegen.";
    return;
  }
  clockError.value = "";
  emit("endClock", props.state.clock - time);
}
</script>
<template>
  <section
    id="inline-situation"
    class="inline-situation"
    :aria-label="t('Spielsituation bearbeiten')"
  >
    <div
      class="situation-tabs"
      role="group"
      :aria-label="t('Spielsituation bearbeiten')"
    >
      <button
        v-for="(label, name) in tabs"
        :key="name"
        type="button"
        :aria-pressed="section === name"
        @click="emit('section', name)"
      >
        {{ t(label) }}
      </button>
      <button
        class="dismiss"
        type="button"
        :aria-label="t('Schließen')"
        @click="emit('close')"
      >
        <X :size="18" />
      </button>
    </div>
    <div v-if="section === 'score'" class="situation-fields">
      <SituationStepper
        v-for="team in ['home', 'away'] as const"
        :key="team"
        :label="(team === 'home' ? home : away) + ' · ' + t('Punkte')"
        :model-value="state[team]"
        :min="0"
        :max="10000"
        :increments="[1, 3, 6, 7]"
        @update:model-value="emit('change', { [team]: $event })"
      />
    </div>
    <div v-else-if="section === 'field'" class="situation-fields">
      <BallSpotInput
        :left="left"
        :model-value="state.ball"
        :label="t('Ballposition')"
        slider
        @update:model-value="
          emit('change', {
            ball: $event,
            distance: Math.min(state.distance, 100 - $event),
          })
        "
      />
      <div class="situation-stack">
        <fieldset>
          <legend>{{ t("Hashmark") }}</legend>
          <div class="choice-row">
            <button
              v-for="(label, hash) in hashes"
              :key="hash"
              type="button"
              :aria-pressed="(state.hash ?? 'middle') === hash"
              @click="emit('change', { hash })"
            >
              {{ t(label) }}
            </button>
          </div>
        </fieldset>
        <fieldset>
          <legend>
            {{ t(state.phase === "kickoff" ? "Kickendes Team" : "Ballbesitz") }}
          </legend>
          <div class="choice-row">
            <button
              v-for="team in ['home', 'away'] as const"
              :key="team"
              type="button"
              :aria-pressed="state.possession === team"
              @click="emit('change', { possession: team })"
            >
              {{ team === "home" ? home : away }}
            </button>
          </div>
        </fieldset>
      </div>
      <template v-if="state.phase === 'scrimmage'">
        <SituationStepper
          :label="t('Down')"
          :model-value="state.down"
          :min="1"
          :max="4"
          @update:model-value="emit('change', { down: $event })"
        />
        <SituationStepper
          :label="t('Distanz')"
          :model-value="state.distance"
          :min="1"
          :max="100 - state.ball"
          @update:model-value="emit('change', { distance: $event })"
        />
      </template>
    </div>
    <div v-else-if="section === 'clock'" class="situation-fields">
      <template v-if="!state.overtime">
        <SituationStepper
          :label="t('Spieluhr')"
          :model-value="state.clock"
          :min="0"
          :max="clockLimit"
          clock
          @update:model-value="emit('change', { clock: $event })"
        />
        <SituationStepper
          :label="t('Quarter')"
          :model-value="state.quarter"
          :min="1"
          :max="4"
          @update:model-value="emit('change', { quarter: $event })"
        />
      </template>
      <SituationStepper
        :label="t('Play Clock (Sek.)')"
        :model-value="state.playClock ?? playClockDefault"
        :min="0"
        :max="40"
        @update:model-value="emit('change', { playClock: $event })"
      />
      <form
        v-if="state.clock > 0 && state.phase !== 'try'"
        @submit.prevent="setEndClock"
      >
        <label
          >{{ t("Uhrzeit nach diesem Play")
          }}<input v-model="clockAfter" inputmode="numeric" enterkeyhint="done" placeholder="04:12 / 412" required @input="clockError = ''"
        /></label>
        <button type="submit">{{ t("Zeit setzen") }}</button>
        <p v-if="clockError" role="alert">{{ t(clockError) }}</p>
      </form>
    </div>
    <div v-else class="situation-fields controls">
      <fieldset>
        <legend>{{ t("Timeouts") }}</legend>
        <div class="choice-row">
          <button
            v-for="team in ['home', 'away'] as const"
            :key="team"
            type="button"
            :disabled="state.ended || !(state.timeouts?.[team] ?? 3)"
            @click="emit('timeout', team)"
          >
            {{
              t("{team} · Timeout ({remaining} übrig)", {
                team: team === "home" ? home : away,
                remaining: state.timeouts?.[team] ?? 3,
              })
            }}
          </button>
        </div>
      </fieldset>
      <fieldset v-if="challenges && latest" class="challenge-teams">
        <legend>{{ t("Challenges übrig") }}</legend>
        <div class="choice-row">
          <button v-for="team in ['home', 'away'] as const" :key="team"
            type="button" aria-haspopup="dialog"
            :disabled="!challenges[team] || !(state.timeouts?.[team] ?? 3)"
            :aria-label="t('{team} · Challenge ({count} übrig)', { team: team === 'home' ? home : away, count: challenges[team] })"
            @click="challengeTarget = team">
            {{ team === "home" ? home : away }} · {{ challenges[team] }}
          </button>
        </div>
      </fieldset>
      <ChallengeDialog v-if="challengeTarget && challenges && latest"
        :team-name="challengeTarget === 'home' ? home : away" :remaining="challenges[challengeTarget]"
        :play="latest" @close="challengeTarget = null" @choose="chooseChallenge" />
      <div v-if="state.overtime && !state.ended">
        <label
          >{{ t("Nächste OT · erster Ball")
          }}<select
            :value="state.overtime.nextFirst ?? other(state.overtime.first)"
            @change="
              emit(
                'nextFirst',
                ($event.target as HTMLSelectElement).value as Team,
              )
            "
          >
            <option value="home">{{ home }}</option>
            <option value="away">{{ away }}</option>
          </select></label
        >
      </div>
      <div v-else-if="!state.ended && state.quarter < 4">
        <label v-if="state.quarter === 2">
          {{ t("Kickoff zur zweiten Halbzeit") }}
          <select v-model="kicking">
            <option value="home">{{ home }}</option>
            <option value="away">{{ away }}</option>
          </select>
        </label>
        <button
          :disabled="state.clock > 0 || state.phase === 'try' || state.untimed"
          @click="emit('advance')"
        >
          {{ t("Q{quarter} starten", { quarter: state.quarter + 1 }) }}
        </button>
      </div>
      <div
        v-else-if="!state.ended && state.quarter === 4 && state.clock === 0"
        class="choice-row"
      >
        <template v-if="state.home === state.away">
          <label
            >{{ t("OT · erster Ball")
            }}<select v-model="first">
              <option value="home">{{ home }}</option>
              <option value="away">{{ away }}</option>
            </select></label
          >
          <button :disabled="state.phase === 'try' || state.untimed" @click="emit('overtime', first)">
            {{ t("OT starten") }}
          </button>
        </template>
        <button v-else :disabled="!canEndRegulation(state)" @click="emit('end')">{{ t("Abpfiff") }}</button>
      </div>
    </div>
    <div v-if="canUndo" class="situation-footer">
      <button type="button" @click="emit('undo')">
        {{ t("Korrektur zurück") }}
      </button>
    </div>
  </section>
</template>
<style scoped>
.inline-situation {
  margin-block: 8px;
  padding: 12px 16px;
  border: 1px solid var(--line);
  background: var(--surface);
  border-radius: 12px;
}
.situation-tabs,
.choice-row,
.situation-stack,
form,
.situation-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 5px;
}
.situation-tabs {
  align-items: center;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--line);
}
.inline-situation button,
.inline-situation select,
.inline-situation form input {
  min-height: 44px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  font-size: 0.85rem;
  font-weight: 650;
}
.inline-situation button[aria-pressed="true"] {
  background: var(--club-primary);
  color: var(--on-primary);
}
.situation-tabs .dismiss {
  margin-left: auto;
  display: grid;
  place-items: center;
  border: 0;
}
.situation-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
  align-items: start;
  gap: 14px;
  padding-block: 12px 2px;
}
fieldset {
  min-width: 0;
  border: 0;
  margin: 0;
  padding: 0;
}
legend,
label {
  display: grid;
  gap: 4px;
  padding: 0;
  margin-bottom: 5px;
  color: var(--ink);
  font-size: 0.82rem;
  font-weight: 700;
}
.challenge-teams button { flex: 1; }
.situation-stack {
  gap: 12px;
}
.inline-situation form input {
  width: 7em;
}
.situation-footer {
  justify-content: flex-end;
  margin-top: 6px;
}
@media (max-width: 540px) {
  .inline-situation {
    padding: 10px;
  }
  .situation-tabs {
    gap: 3px;
  }
  .situation-tabs button {
    font-size: 0.75rem;
    padding: 0 6px;
  }
}
</style>

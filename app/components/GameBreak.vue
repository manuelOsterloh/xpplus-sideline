<script setup lang="ts">
import { ArrowRight, BarChart3, ClipboardList, HardDriveDownload, Printer, Timer } from "@lucide/vue";
import { type State, type Team } from "#shared/game";
import { periodText, situationText } from "#shared/play-report";

const props = defineProps<{ state: State; home: string; away: string; kickDistance?: number }>();
const kicking = defineModel<Team>("kicking", { required: true });
const emit = defineEmits<{
  kick: [];
  advance: [];
  overtime: [first: Team];
  end: [];
  clock: [];
  navigate: [page: string];
  report: [];
  backup: [];
}>();
const { t, locale } = useMidfieldI18n();
const first = ref<Team>("home");
const overtime = computed(() => props.state.quarter === 4 && props.state.home === props.state.away);
const title = computed(() => {
  if (props.state.ended) return t("Spiel beendet");
  if (props.state.quarter === 2) return t("Halbzeit");
  if (overtime.value) return "Overtime";
  return t("{period} beendet", { period: periodText(props.state) });
});
</script>

<template>
  <section class="game-break" :aria-label="title">
    <div class="break-head">
      <h2>{{ title }}</h2>
      <slot name="history" />
    </div>
    <template v-if="!state.ended">
      <button v-if="kickDistance !== undefined" type="button" class="button light" @click="emit('kick')">
        Fair Catch Kick · {{ kickDistance }} Yds · {{ t("Ohne Spieluhr") }}
      </button>
      <div v-if="state.quarter === 2" class="first-possession" role="group" :aria-label="t('Kickoff zur zweiten Halbzeit')">
        <span>{{ t("Kickoff zur zweiten Halbzeit") }}</span>
        <button v-for="team in ['home', 'away'] as const" :key="team"
          class="button" :class="kicking === team ? 'primary' : 'light'" type="button"
          :aria-pressed="kicking === team" @click="kicking = team">
          {{ team === "home" ? home : away }}
        </button>
      </div>
      <p v-else-if="state.quarter < 4">
        {{ t("Weiter mit {team} · {situation}", {
          team: state.possession === 'home' ? home : away, situation: situationText(state, locale),
        }) }}
      </p>
      <div v-if="overtime" class="first-possession" role="group" :aria-label="t('OT · erster Ball')">
        <span>{{ t("OT · erster Ball") }}</span>
        <button v-for="team in ['home', 'away'] as const" :key="team"
          class="button" :class="first === team ? 'primary' : 'light'" type="button"
          :aria-pressed="first === team" @click="first = team">
          {{ team === "home" ? home : away }}
        </button>
      </div>
      <div class="play-on">
        <button type="button" class="button light" @click="emit('clock')">
          <Timer :size="18" /> {{ t("Spieluhr") }}
        </button>
        <button v-if="state.quarter < 4" type="button" class="button primary" @click="emit('advance')">
          {{ t("Q{quarter} starten", { quarter: state.quarter + 1 }) }} <ArrowRight :size="18" />
        </button>
        <button v-else-if="overtime" type="button" class="button primary" @click="emit('overtime', first)">
          {{ t("OT starten") }} <ArrowRight :size="18" />
        </button>
        <button v-else type="button" class="button primary" @click="emit('end')">{{ t("Abpfiff") }}</button>
      </div>
    </template>
    <div class="play-on">
      <button type="button" class="button light" @click="emit('navigate', 'history')">
        <ClipboardList :size="18" /> {{ t("Verlauf") }}
      </button>
      <button type="button" class="button light" aria-haspopup="dialog" @click="emit('report')">
        <Printer :size="18" /> {{ t("Spielbericht") }}
      </button>
      <button v-if="state.ended || state.quarter === 2" type="button" class="button light" @click="emit('backup')">
        <HardDriveDownload :size="19" /> {{ t("JSON sichern") }}
      </button>
      <button type="button" class="button" :class="state.ended ? 'primary' : 'light'" @click="emit('navigate', 'dashboard')">
        <BarChart3 :size="18" /> {{ t("Analyse") }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.game-break {
  max-width: 700px;
  margin: clamp(14px, 3vw, 36px) auto;
  padding: clamp(12px, 2.4vw, 28px);
  display: grid;
  gap: 18px;
  background: var(--surface);
  color: var(--ink);
  border: 1px solid var(--line);
  border-radius: 14px;
}
.game-break h2 {
  margin: 0;
  font: 700 clamp(28px, 4vw, 40px)/1.1 var(--sport-type);
}
.game-break p { margin: 0; }
.break-head, .play-on, .first-possession {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}
.first-possession span { font-weight: 650; margin-right: auto; }
.first-possession .button { min-width: 86px; }
.play-on .button {
  flex: 1 1 120px;
  font-size: 16px;
  min-height: 54px;
}
</style>

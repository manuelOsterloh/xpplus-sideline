<script setup lang="ts">
import { ArrowRight } from "@lucide/vue";
import { captureKind, firstDownCredit, kindLabel, spotLabel, teamStats, type Play, type State } from "#shared/game";
import type { GameSnapshot, StoredPlayer } from "#shared/storage";
import { gainText, outcomeText, situationText } from "#shared/play-report";

const props = defineProps<{ plays: Play[]; drive: Play[]; number: number; count: number; state: State; team: string; yards: number;
  club: GameSnapshot["club"]; roster: StoredPlayer[]; formation: string;
}>();
const emit = defineEmits<{ close: []; analysis: []; drives: []; history: []; review: [play: Play] }>();
const { t, locale, playCount } = useMidfieldI18n();
const firstDowns = computed(() => props.drive.reduce((count, p) =>
  count + firstDownCredit(p, props.state.possession).total, 0));
const stats = computed(() => teamStats(props.plays, props.state.possession));
</script>

<template>
  <FieldlineDialog :title="team + ' · Drive ' + number" @close="emit('close')">
    <div class="drive-total">
      <strong>{{ playCount(count) }}</strong>
      <strong>{{ yards }} {{ Math.abs(yards) === 1 ? "Yard" : "Yards" }}</strong>
      <strong>{{ firstDowns }} {{ firstDowns === 1 ? "First Down" : "First Downs" }}</strong>
    </div>
    <LiveTendencies :plays="plays" :state="state" :club="club" :roster="roster" :formation="formation" @review="emit('review', $event)" />
    <h3 v-if="drive.length">{{ t("Dieser Drive") }}</h3>
    <div v-if="drive.length" class="drive-list">
      <button v-for="play in [...drive].reverse()" :key="play.id" type="button" @click="emit('review', play)">
        <span>{{ situationText(play.before, locale) }} <small>{{ spotLabel(play.before.ball) }}</small></span>
        <span>{{ t(kindLabel(captureKind(play))) }} {{ play.player ? "#" + play.player : "" }}
          <small>{{ outcomeText(play, locale) }}</small>
        </span>
        <b>{{ gainText(play) }} <small v-if="gainText(play) !== '—'">Yds</small></b>
        <ArrowRight :size="17" />
      </button>
    </div>
    <p v-else>{{ t("Dieser Drive beginnt mit dem nächsten Spielzug.") }}</p>
    <h3>{{ t("Gesamtes Spiel") }} · {{ team }}</h3>
    <div class="match-stats">
      <span>Passing <b>{{ stats.passYards }} Yds</b></span>
      <span>Rushing <b>{{ stats.rushYards }} Yds</b></span>
      <span>{{ t("3rd Down") }} <b>{{ stats.thirdAttempts ? stats.thirdMade + "/" + stats.thirdAttempts : "—" }}</b></span>
    </div>
    <div class="drive-actions">
      <button type="button" class="button light" @click="emit('history')">{{ t("Alle Spielzüge") }}</button>
      <button type="button" class="button light" @click="emit('drives')">{{ t("Alle Drives") }}</button>
      <button type="button" class="button primary" @click="emit('analysis')">{{ t("Analyse") }} <ArrowRight :size="17" /></button>
    </div>
  </FieldlineDialog>
</template>

<style scoped>
.drive-total, .match-stats, .drive-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: space-between;
}
.drive-total {
  padding: 14px;
  font: 700 24px/1.1 var(--sport-type);
  border-radius: 9px;
  color: var(--on-primary);
  background: var(--club-primary);
}
.drive-list button {
  display: grid;
  width: 100%;
  grid-template-columns: minmax(64px, 1fr) 2fr auto auto;
  align-items: center;
  gap: 10px;
  min-height: 60px;
  padding: 8px 4px;
  border-bottom: 1px solid var(--line);
  font-size: 15px;
  font-weight: 650;
  color: var(--ink);
  text-align: left;
}
.drive-list span, .match-stats span { display: grid; gap: 3px; }
.drive-list small, .match-stats span { font-size: 13px; color: var(--muted); }
.match-stats b { font: 700 25px/1.05 var(--sport-type); color: var(--ink); }
h3 { margin: 20px 0 12px; font-size: 17px; }
.drive-actions { margin-top: 20px; }
.drive-actions .button { flex: 1 1 130px; min-height: 48px; }
</style>

<script setup lang="ts">
import { ArrowRight } from "@lucide/vue";
import { gameScore } from "#shared/season";
import { periodText, situationText } from "#shared/play-report";
import type { ArchivedGame, GameSnapshot } from "#shared/storage";

const props = defineProps<{
  entry: ArchivedGame;
  demo: boolean;
  current: GameSnapshot["club"];
  pending: boolean;
  error: string;
}>();
const emit = defineEmits<{ close: []; confirm: []; capture: [] }>();
const { t, locale, playCount } = useMidfieldI18n();
const score = computed(() => gameScore(props.entry.game));
</script>

<template>
  <FieldlineDialog :title="t('Spiel fortsetzen')" @close="emit('close')">
    <div class="resume-summary">
      <strong>{{ entry.game.club.name }} vs. {{ entry.game.club.opponent }}</strong>
      <span>
        {{ entry.season }} · {{ playCount(entry.game.plays.length) }}
        <template v-if="score"> · {{ periodText(score) }} · {{ situationText(score, locale) }}</template>
      </span>
      <b v-if="score">{{ score.home }} : {{ score.away }}</b>
    </div>
    <p v-if="pending">{{ t("Bitte zuerst die nächste Ballposition bestätigen.") }}</p>
    <template v-else>
      <p>{{ t("Du lädst dieses Spiel mit seinem Kader, Playbook und den damaligen Einstellungen.") }}</p>
      <p>{{ demo ? t("Die Demo bleibt außerhalb der Saisonbilanz.") :
        t("{home} vs. {away} wechselt ins Archiv und kann dort wieder geöffnet werden.",
          { home: current.short, away: current.opponentShort }) }}</p>
    </template>
    <p v-if="error" role="alert" class="error-message">{{ t(error) }}</p>
    <div class="resume-actions">
      <button type="button" class="button light" @click="emit('close')">{{ t("Abbrechen") }}</button>
      <button v-if="pending" type="button" class="button primary" @click="emit('capture')">{{ t("Zur Erfassung") }}</button>
      <button v-else type="button" class="button primary" @click="emit('confirm')">
        {{ t("Fortsetzen") }} <ArrowRight :size="18" />
      </button>
    </div>
  </FieldlineDialog>
</template>

<style scoped>
.resume-summary {
  display: grid;
  padding: 14px;
  gap: 5px 16px;
  grid-template-columns: minmax(0, 1fr) auto;
  background: var(--surface-soft);
  color: var(--ink);
  overflow-wrap: anywhere;
  border-radius: 12px;
}
.resume-summary b { grid-column: 2; grid-row: 1 / 3; align-self: center; font: 700 32px/1 var(--sport-type); }
.resume-summary strong { font-size: 17px; }
p { font-size: 16px; line-height: 1.5; }
.resume-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.resume-actions .button { flex: 1 1 144px; min-height: 50px; font-size: 16px; }
</style>

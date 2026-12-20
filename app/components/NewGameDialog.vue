<script setup lang="ts">
import { ArrowRight } from "@lucide/vue";
import { localMatchDate, type NewGameOptions } from "#shared/new-game";
import { isSample } from "#shared/sample-roster";
import type { GameSnapshot, StoredPlayer } from "#shared/storage";

const props = defineProps<{
  club: GameSnapshot["club"];
  roster: StoredPlayer[];
  season: string;
  minutes: number;
  hasGame: boolean;
  demo: boolean;
  pending: boolean;
  error: string;
}>();
const emit = defineEmits<{ close: []; start: [options: NewGameOptions]; resume: [] }>();
const { t } = useMidfieldI18n();
const form = reactive<NewGameOptions>({
  home: props.club.name,
  homeShort: props.club.short,
  opponent: props.club.opponent,
  opponentShort: props.club.opponentShort,
  season: props.season,
  playedOn: localMatchDate(),
  kicking: "home",
  quarterMinutes: props.minutes,
  keepAwayRoster: true,
  keepSamples: false,
});
const samples = computed(() => props.demo && props.roster.some(isSample));
const players = computed(() => props.roster.filter((p) => !samples.value || form.keepSamples || !isSample(p)));
const guests = computed(() => players.value.filter((p) => p.team === "away").length);
</script>

<template>
  <FieldlineDialog :title="t('Neues Spiel')" @close="emit('close')">
    <div v-if="pending" class="new-game-blocked">
      <p>{{ t("Bitte zuerst die nächste Ballposition bestätigen.") }}</p>
      <button type="button" class="button primary" @click="emit('resume')">{{ t("Zur Erfassung") }}</button>
    </div>
    <form v-else class="new-game-form" @submit.prevent="emit('start', { ...form })">
      <p v-if="hasGame || demo" class="game-notice">
        {{ demo ? t("Das Demospiel bleibt außerhalb der Saisonbilanz.") :
          t("{home} vs. {away} wird in der Saison {year} archiviert.", {
            home: club.short, away: club.opponentShort, year: season,
          }) }}
      </p>
      <div v-if="demo" class="home-fields">
        <label>{{ t("Clubname") }}<input v-model="form.home" required maxlength="40" @focus="($event.target as HTMLInputElement).select()" /></label>
        <label>{{ t("Kürzel") }}<input v-model="form.homeShort" required maxlength="4" autocapitalize="characters" @focus="($event.target as HTMLInputElement).select()" /></label>
      </div>
      <div class="new-fields">
        <label>{{ t("Gegner") }}<input v-model="form.opponent" required maxlength="40" @focus="($event.target as HTMLInputElement).select()" /></label>
        <label>{{ t("Gegner-Kürzel") }}<input v-model="form.opponentShort" required maxlength="4" autocapitalize="characters" @focus="($event.target as HTMLInputElement).select()" /></label>
        <div class="game-format">
        <label>{{ t("Quarterlänge") }}
          <select v-model.number="form.quarterMinutes">
            <option v-for="minutes in [8, 10, 12, 15]" :key="minutes" :value="minutes">{{ minutes }} min</option>
          </select>
        </label>
        <label>{{ t("Saison") }}<input v-model="form.season" inputmode="numeric" required maxlength="4" @focus="($event.target as HTMLInputElement).select()" /></label>
        <label>{{ t("Spieldatum") }}<input v-model="form.playedOn" type="date" required /></label>
        </div>
      </div>
      <fieldset>
        <legend>{{ t("Kickendes Team") }}</legend>
        <div>
          <button v-for="team in ['home', 'away'] as const" :key="team" type="button"
            class="button" :class="form.kicking === team ? 'primary' : 'light'"
            :aria-pressed="form.kicking === team" @click="form.kicking = team">
            {{ team === "home" ? form.homeShort || t("Heim") : form.opponentShort || t("Gast") }}
          </button>
        </div>
      </fieldset>
      <div class="roster-options" v-if="samples || guests">
        <label class="keep-roster" v-if="samples">
          <input v-model="form.keepSamples" type="checkbox" />
          {{ t("Beispielspieler übernehmen") }}
        </label>
        <label class="keep-roster" v-if="guests">
          <input v-model="form.keepAwayRoster" type="checkbox" />
          {{ t("Gastkader übernehmen") }} ({{ guests }})
        </label>
      </div>
      <p v-if="!players.length" class="guest-hint">{{ t("Du kannst sofort mit Trikotnummern starten und Namen später ergänzen.") }}</p>
      <p v-if="(!demo || guests) && (!form.keepAwayRoster || form.opponent.trim() !== club.opponent)" class="guest-hint">
        {{ t("Das Gastprofil und offene Einladungen des bisherigen Gegners werden nicht übernommen.") }}
      </p>
      <p v-if="error" role="alert" class="error-message">{{ t(error) }}</p>
      <div class="match-actions">
        <button type="button" class="button light" @click="emit('close')">{{ t("Abbrechen") }}</button>
        <button class="button primary" type="submit">{{ t("Spiel starten") }} <ArrowRight :size="18" /></button>
      </div>
    </form>
  </FieldlineDialog>
</template>

<style scoped>
.new-game-form, .new-fields, .home-fields, .new-game-form label {
  display: grid;
  gap: 14px;
}
.new-fields, .home-fields {
  grid-template-columns: minmax(0, 1.65fr) minmax(110px, 1fr);
}
.game-format {
  display: grid;
  grid-column: 1 / -1;
  gap: 14px;
  grid-template-columns: minmax(0, 1fr) minmax(0, .8fr) minmax(0, 1.3fr);
}
@media (max-width: 500px) {
  .game-format { grid-template-columns: repeat(2, minmax(0,1fr)); gap: 8px; }
  .game-format label:last-child { grid-column: 1 / -1; }
}
.new-game-form label, legend {
  gap: 6px;
  min-width: 0;
  font-size: 15px;
  font-weight: 650;
}
:is(.new-fields, .home-fields) :is(input, select) {
  width: 100%;
  min-width: 0;
  border: 1px solid var(--line);
  padding-inline: 12px;
  font-size: 16px;
  min-height: 48px;
  border-radius: 8px;
}
.new-game-form fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
.new-game-form legend { padding: 0; margin-bottom: 6px; }
.new-game-form fieldset > div, .match-actions {
  display: flex;
  gap: 10px;
}
.new-game-form .button {
  flex: 1;
  min-height: 50px;
  font-size: 16px;
}
.new-game-form .keep-roster {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
}
.roster-options { display: flex; flex-wrap: wrap; gap: 6px 18px; }
.keep-roster input { width: 22px; height: 22px; min-height: 0; accent-color: var(--club-primary); }
.game-notice, .guest-hint {
  font-size: 14px;
  margin: 0;
  line-height: 1.5;
}
.game-notice {
  padding: 12px;
  background: var(--surface-soft);
  border-radius: 9px;
}
.guest-hint { color: var(--muted); }
@media (max-width: 420px) {
  .new-fields, .home-fields { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .new-game-form .button { font-size: 15px; padding-inline: 8px; }
}
</style>

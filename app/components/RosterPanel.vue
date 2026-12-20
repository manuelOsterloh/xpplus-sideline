<script setup lang="ts">
import { FileSpreadsheet, Pencil, Plus, Trash2, Search, X } from "@lucide/vue";
import { findPlayers } from "#shared/roster";
import { playerPositions } from "#shared/profiles";
import type { Team } from "#shared/game";
import type { StoredPlayer } from "#shared/storage";

const props = defineProps<{
  missing: StoredPlayer[];
  game: Pick<ReturnType<typeof useGame>, "roster" | "club" | "profiles" | "storageError" |
    "saveTeamProfile" | "invitePlayer" | "revokeInvite" | "acceptProfile" | "addRosterPlayers" | "editRosterPlayer" | "removeRosterPlayer">;
}>();
const emit = defineEmits<{
  renumber: [team: Team, from: string, to: string];
  notice: [message: string];
}>();
const { t } = useMidfieldI18n();
const { club, roster, profiles } = props.game;
const query = ref("");
const filter = ref<Team | "all">("all");
const teamCode = (team: Team) => team === "home" ? club.value.short : club.value.opponentShort;
const teams: Team[] = ["home", "away"];
const visible = computed(() => teams.filter((team) => filter.value === "all" || team === filter.value)
  .map((team) => {
    const players = roster.value.filter((p) => p.team === team);
    return {
      team, name: team === "home" ? club.value.name : club.value.opponent,
      count: players.length, matches: findPlayers(players, query.value),
      missing: findPlayers(props.missing.filter((p) => p.team === team), query.value),
    };
  }));
const csvOpen = ref(false);
const form = ref<StoredPlayer | null>(null);
const original = ref<StoredPlayer | null>(null);
const error = ref("");
const busy = ref(false);
const removing = ref(false);
const hasPlays = computed(() => form.value && form.value.number && !original.value &&
  props.missing.some((p) => p.team === form.value!.team && Number(p.number) === Number(form.value!.number)));
function complete(player: StoredPlayer) {
  openEditor();
  form.value = { ...player, position: "ATH", bio: "" };
}
async function remove() {
  if (!removing.value || !original.value || busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    await props.game.removeRosterPlayer(original.value);
    form.value = null;
    emit("notice", "Profil entfernt. Spielzüge bleiben erhalten.");
  } catch (e) { error.value = (e as Error).message; }
  finally { busy.value = false; }
}

function openEditor(player?: StoredPlayer) {
  removing.value = false;
  error.value = "";
  original.value = player ? { ...player } : null;
  form.value = player ? { ...player } : {
    name: "", number: "", position: "WR", bio: "",
    team: filter.value === "away" ? "away" : "home",
  };
}
async function submit() {
  const draft = form.value;
  if (!draft || busy.value) return;
  error.value = "";
  if (!/^\d{1,2}$/.test(draft.number) || !draft.name.trim()) {
    error.value = "Name und Trikotnummer 0–99 eingeben.";
    return;
  }
  const player = { ...draft, name: draft.name.trim(), bio: draft.bio?.trim() || "" };
  const old = original.value;
  busy.value = true;
  try {
    if (old) {
      const current = roster.value.find((p) => p.team === old.team && p.number === old.number);
      if (!current || current.name !== old.name || current.position !== old.position || current.bio !== old.bio) {
        throw new Error("Der Spieler wurde inzwischen geändert. Öffne ihn erneut.");
      }
      props.game.editRosterPlayer(old.team, old.number, player);
      if (player.number !== old.number) emit("renumber", old.team, old.number, player.number);
    } else await props.game.addRosterPlayers(player.team, [player]);
    form.value = null;
    if (filter.value !== "all") filter.value = player.team;
    if (!findPlayers([player], query.value).length) query.value = "";
    if (!props.game.storageError.value) emit("notice", old ? "Spieler aktualisiert" : "Spieler zum Kader hinzugefügt");
  } catch (e) { error.value = (e as Error).message; }
  finally { busy.value = false; }
}
function imported(count: number, team: Team) {
  csvOpen.value = false;
  filter.value = team;
  query.value = "";
  emit("notice", count === 1 ? "Spieler zum Kader hinzugefügt" : t("{count} Spieler hinzugefügt", { count }));
}
</script>
<template>
  <section class="roster-manager">
    <div class="page-heading view-heading">
      <h1>{{ t("Gameday Roster") }}</h1>
      <div class="heading-actions">
        <button type="button" class="button light" aria-haspopup="dialog" :aria-label="t('Kader als CSV')" @click="csvOpen = true">
          <FileSpreadsheet :size="19" />CSV
        </button>
        <button type="button" class="button primary" aria-haspopup="dialog" @click="openEditor()">
          <Plus :size="20" />{{ t("Spieler") }}
        </button>
      </div>
    </div>
    <div class="roster-tools">
      <div class="team-switch" role="group" :aria-label="t('Team')">
        <button v-for="team in ['all', ...teams] as const" :key="team" type="button" :aria-pressed="filter === team" @click="filter = team">
          {{ team === "all" ? t("Alle") : teamCode(team) }}
        </button>
      </div>
      <label class="player-search">
        <Search :size="20" />
        <input v-model="query" type="search" :aria-label="t('Spieler suchen')" :placeholder="t('Nummer, Name oder Position')" />
        <button v-if="query" type="button" :aria-label="t('Suche löschen')" @click="query = ''"><X :size="19" /></button>
      </label>
    </div>
    <div class="squads" :class="{ single: filter !== 'all' }">
      <section v-for="squad in visible" :key="squad.team" class="squad">
        <header>
          <h2>{{ squad.name }}</h2>
          <span>{{ query ? squad.matches.length + " / " : "" }}{{ squad.count }} {{ t(squad.count === 1 ? "Spieler" : "Spieler gesamt") }}</span>
        </header>
        <TeamProfilePanel
          :team="squad.team" :name="squad.name" :short="teamCode(squad.team)"
          :profiles="profiles" :save-profile="game.saveTeamProfile"
          :invitations="game" @notice="emit('notice', $event)"
        />
        <div v-if="squad.missing.length" class="open-numbers">
          <h3>{{ t("Nummern ohne Profil") }}</h3>
          <button v-for="player in squad.missing" :key="player.number" type="button" class="button light"
            aria-haspopup="dialog" :aria-label="t('Profil für #{number} ergänzen', { number: player.number })"
            @click="complete(player)"><Plus :size="17" />#{{ player.number }}</button>
        </div>
        <p v-if="!squad.matches.length && !squad.missing.length" role="status" class="empty-state">
          {{ t(squad.count ? "Keine Spieler gefunden." : "Noch keine Spieler. Über „Spieler“ den Kader ergänzen.") }}
        </p>
        <div class="squad-list">
          <button v-for="player in squad.matches" :key="player.number" class="squad-player" type="button"
            :aria-label="t('{name} bearbeiten', {name: '#' + player.number + ' ' + player.name + ', ' + player.position})"
            aria-haspopup="dialog" @click="openEditor(player)">
            <b class="squad-number">{{ player.number }}</b>
            <span class="player-name">{{ player.name }}<small v-if="player.bio">{{ player.bio }}</small></span>
            <span class="player-position">{{ player.position }}</span>
            <Pencil :size="17" />
          </button>
        </div>
      </section>
    </div>
    <RosterImport v-if="csvOpen" :initial-team="filter === 'away' ? 'away' : 'home'" :club="club" :roster="roster"
      :save="game.addRosterPlayers" @saved="imported" @close="csvOpen = false" />
    <FieldlineDialog v-if="form" :title="t(removing ? 'Spieler entfernen?' : original ? 'Spieler bearbeiten' : 'Spieler hinzufügen')" @close="!busy && (form = null)">
      <div v-if="removing && original" class="player-editor">
        <p class="shirt-warning">{{ t("Das Profil von #{number} {name} wird aus diesem Kader entfernt. Seine Spielzüge behalten die Nummer. Im Archiv bleibt der Name erhalten.", { number: original.number, name: original.name }) }}</p>
        <p v-if="error" class="error-message" role="alert">{{ t(error) }}</p>
        <div class="edit-actions">
          <button class="button light" type="button" :disabled="busy" @click="removing = false">{{ t("Abbrechen") }}</button>
          <button class="button primary" type="button" :disabled="busy" @click="remove">{{ t("Aus Kader nehmen") }}</button>
        </div>
      </div>
      <form v-else class="player-editor" @submit.prevent="submit">
        <div class="edit-shirt">
          <label>{{ t("Nummer") }}
            <input v-model="form.number" inputmode="numeric" name="number" maxlength="2" placeholder="00" autocomplete="off" />
          </label>
          <label>{{ t("Name") }}
            <input v-model="form.name" name="player" maxlength="60" autocomplete="off" />
          </label>
        </div>
        <p v-if="hasPlays" class="shirt-warning">{{ t("Die Nummer ist bereits im Spiel erfasst. Der Name erscheint auch bei diesen Spielzügen.") }}</p>
        <p v-if="original && form.number !== original.number" class="shirt-warning">
          {{ t("Die neue Nummer gilt auch für bisherige Spielzüge dieses Spiels. Archivspiele bleiben unverändert.") }}
        </p>
        <div v-if="!original" class="team-switch" role="group" :aria-label="t('Team')">
          <button v-for="team in teams" :key="team" type="button" :aria-pressed="form.team === team" @click="form.team = team">{{ teamCode(team) }}</button>
        </div>
        <fieldset>
          <legend>{{ t("Position") }} · {{ teamCode(form.team) }}</legend>
          <div class="position-grid">
            <button type="button" v-for="position in playerPositions" :key="position" :aria-pressed="form.position === position" @click="form.position = position">{{ position }}</button>
          </div>
        </fieldset>
        <label>{{ t("Kurzprofil (optional)") }}
          <textarea v-model="form.bio" name="bio" maxlength="240" rows="2"></textarea>
        </label>
        <p v-if="error" class="error-message" role="alert">{{ t(error) }}</p>
        <div class="edit-actions">
          <button v-if="original" class="button light" type="button" :disabled="busy" @click="removing = true; error = ''"><Trash2 :size="18" />{{ t("Entfernen") }}</button>
          <button class="button light" type="button" :disabled="busy" @click="form = null">{{ t("Abbrechen") }}</button>
          <button class="button primary" :disabled="busy">{{ t("Speichern") }}</button>
        </div>
      </form>
    </FieldlineDialog>
  </section>
</template>

<style scoped>
.roster-tools, .squad header, .edit-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}
.roster-tools { margin-bottom: 16px; }
.team-switch { display: flex; padding: 4px; background: var(--surface-soft); border-radius: 9px; gap: 4px; }
.team-switch button, .position-grid button {
  min-height: 46px; min-width: 46px; border: 0; border-radius: 7px;
  color: var(--ink); background: transparent; font-size: 15px; font-weight: 700;
}
.team-switch button { flex: 1; padding-inline: 22px; }
.player-search {
  display: flex; flex: 1 1 240px; max-width: 440px; min-width: 0; gap: 8px; align-items: center;
  border-radius: 9px; border: 1px solid var(--line); background: var(--surface); padding-left: 14px; color: var(--muted);
}
.player-search input { width: 100%; min-width: 0; height: 48px; color: var(--ink); background: transparent; border: 0; font-size: 16px; }
.player-search input::-webkit-search-cancel-button { display: none; }
.player-search button { flex: none; width: 46px; height: 46px; display: grid; place-items: center; color: inherit; background: transparent; border: 0; }
.squads { display: grid; gap: 16px; align-items: start; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.squad { padding: clamp(12px, 1.8vw, 22px); border-radius: 12px; background: var(--surface); border: 1px solid var(--line); min-width: 0; }
.squad header { gap: 6px 12px; margin-bottom: 8px; }
.squad h2 { font: 700 26px/1.1 var(--sport-type); margin: 0; overflow-wrap: anywhere; }
.squad header span, .player-name small { color: var(--muted); font-size: 14px; font-weight: 550; }
.open-numbers { display: flex; flex-wrap: wrap; gap: 8px; padding-block: 12px; }
.open-numbers h3 { width: 100%; margin: 0; font-size: 15px; color: var(--muted); }
.open-numbers .button { min-height: 48px; font-size: 16px; }
.squad-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0 24px; }
.squads.single { grid-template-columns: minmax(0, 1fr); }
.squads.single .squad-list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.squad-player {
  background: transparent; color: var(--ink); display: grid; align-items: center;
  grid-template-columns: 44px minmax(0, 1fr) auto 22px; gap: 12px; min-height: 64px;
  text-align: left; padding: 8px 0; border: 0; border-bottom: 1px solid var(--line);
}
.squad-player:active { background: var(--surface-soft); }
.squad-number {
  display: grid; place-items: center; background: var(--club-secondary); color: var(--on-secondary);
  border-radius: 8px; height: 44px; font: 700 25px/1 var(--sport-type);
}
.squad-player .player-name { font-size: 17px; font-weight: 680; overflow-wrap: anywhere; }
.player-name small { display: block; margin-top: 4px; }
.player-position { font-weight: 700; font-size: 15px; color: var(--muted); max-width: 56px; overflow-wrap: anywhere; }
.player-editor { display: grid; gap: 16px; }
.player-editor .edit-shirt { display: grid; grid-template-columns: 90px minmax(0, 1fr); gap: 12px; }
.player-editor :is(label, legend) { display: grid; gap: 6px; font-size: 15px; font-weight: 650; }
.player-editor :is(input, textarea) {
  background: var(--surface); color: var(--ink); border: 1px solid var(--line); border-radius: 8px;
  min-height: 50px; width: 100%; min-width: 0; padding: 9px 12px; font-size: 17px; font-weight: 500;
}
.player-editor input[name=number] { font: 700 25px/1 var(--sport-type); text-align: center; }
.player-editor fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
.position-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; margin-top: 8px; }
.position-grid button { background: var(--surface); border: 1px solid var(--line); }
.roster-manager button[aria-pressed=true] { background: var(--club-primary); color: var(--on-primary); }
.edit-actions { position: sticky; bottom: -1px; background: var(--canvas); padding-block: 10px; }
.edit-actions button { min-height: 48px; flex: 1 1 100px; }
.shirt-warning { font-size: 15px; margin: 0; line-height: 1.4; }
@media (max-width: 740px) {
  .squads, .squads.single .squad-list { grid-template-columns: minmax(0, 1fr); }
  .team-switch, .player-search { width: 100%; max-width: none; }
  .team-switch button { padding-inline: 8px; }
  .roster-manager .view-heading { flex-wrap: wrap; }
  .roster-manager .heading-actions { display: flex; flex: auto; }
  .roster-manager .heading-actions button { flex: auto; }
}
@media (max-width: 480px) {
  .position-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .player-editor .edit-shirt { grid-template-columns: 68px minmax(0, 1fr); }
}
</style>

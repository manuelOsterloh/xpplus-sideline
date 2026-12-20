<script setup lang="ts">
import { Plus, X } from "@lucide/vue";
import type { Team } from "#shared/game";
import { profileLink, readProfileReply, type ProfileDirectory, type ProfileReply } from "#shared/profiles";

const props = defineProps<{
  team: Team;
  name: string;
  short: string;
  profiles: ProfileDirectory;
  invitations: Pick<ReturnType<typeof useGame>, "invitePlayer" | "revokeInvite" | "acceptProfile">;
}>();
const emit = defineEmits<{ close: []; notice: [message: string] }>();
const { t } = useMidfieldI18n();
const waiting = computed(() => props.profiles.invites.filter((i) => i.team === props.team).reverse());
const current = ref(waiting.value[0]?.id ?? "");
const link = computed(() => profileLink(location.href, { kind: "invite", id: current.value, teamName: props.name }));
const replying = ref(false);
const pasted = ref("");
const parsed = ref<ProfileReply>();
const revoking = ref("");
const busy = ref(false);
const error = ref("");

watch(waiting, (invites) => {
  if (invites.some((invitation) => invitation.id === current.value)) return;
  current.value = invites[0]?.id ?? "";
  revoking.value = "";
});
function switchView(incoming: boolean) {
  replying.value = incoming;
  error.value = revoking.value = "";
}
async function create() {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    const invitation = await props.invitations.invitePlayer(props.team);
    current.value = invitation.id;
  } catch (e) { error.value = (e as Error).message; }
  finally { busy.value = false; }
}
async function revoke() {
  if (busy.value || !revoking.value || revoking.value !== current.value) return;
  busy.value = true;
  error.value = "";
  try {
    await props.invitations.revokeInvite(current.value);
    revoking.value = "";
    if (!waiting.value.length) {
      emit("notice", "Einladung zurückgezogen");
      emit("close");
    }
  } catch (e) { error.value = (e as Error).message; }
  finally { busy.value = false; }
}
function inspect() {
  error.value = "";
  try {
    parsed.value = readProfileReply(pasted.value, location.href, props.profiles, props.team);
  } catch (e) { error.value = (e as Error).message; }
}
function accepted() {
  emit("notice", "Spieler zum Kader hinzugefügt");
  emit("close");
}
onMounted(() => { if (!waiting.value.length) void create(); });
</script>

<template>
  <FieldlineDialog :title="t('Einladungen') + ' · ' + short" @close="emit('close')">
    <div class="invitation-panel">
      <div class="segmented" role="group" :aria-label="t('Einladungen')">
        <button type="button" :class="{ selected: !replying }" :aria-pressed="!replying" @click="switchView(false)">{{ t("Einladung") }}</button>
        <button type="button" :class="{ selected: replying }" :aria-pressed="replying" @click="switchView(true)">{{ t("Antwort") }}</button>
      </div>
      <template v-if="!replying">
        <p>{{ t("Sende pro Spieler eine eigene Einladung. Unter „Antwort“ kannst du den Profillink einfügen, den du zurückbekommst.") }}</p>
        <label v-if="waiting.length > 1">{{ t("Offene Einladungen ({count})", { count: waiting.length }) }}
          <select v-model="current" :disabled="busy" @change="revoking = error = ''">
            <option v-for="i in waiting" :key="i.id" :value="i.id">{{ i.id.slice(0, 8).toUpperCase() }}</option>
          </select>
        </label>
        <ProfileShareLink v-if="current" :link="link" :label="t('Einladungslink') + ' · ' + current.slice(0, 8).toUpperCase()" />
        <div v-if="!revoking" class="invitation-actions">
          <button v-if="current" type="button" class="button light" :disabled="busy" @click="revoking = current">
            <X :size="18" />{{ t("Zurückziehen") }}
          </button>
          <button type="button" class="button light" :disabled="busy" @click="create">
            <Plus :size="18" />{{ t("Neue Einladung") }}
          </button>
        </div>
        <div v-else class="invitation-actions">
          <p>{{ t("Mit diesem Link kannst du dann kein Profil mehr aufnehmen.") }}</p>
          <button type="button" class="button light" :disabled="busy" @click="revoking = ''">{{ t("Abbrechen") }}</button>
          <button type="button" class="button primary" :disabled="busy" @click="revoke">{{ t("Einladung zurückziehen") }}</button>
        </div>
      </template>
      <template v-else-if="parsed">
        <ProfileAcceptance :key="parsed.id" :reply="parsed" :team-name="name" :accept="invitations.acceptProfile" @accepted="accepted" />
        <button type="button" class="button light" @click="parsed = undefined">{{ t("Zurück") }}</button>
      </template>
      <form v-else class="reply-form" @submit.prevent="inspect">
        <p>{{ t("Kopiere den zurückgesendeten Profillink hierher. Vor der Aufnahme kannst du die Nummer ändern.") }}</p>
        <label>{{ t("Profillink") }}
          <textarea v-model="pasted" rows="3" maxlength="10000" inputmode="url"
            autocomplete="off" autocapitalize="off" spellcheck="false" @input="error = ''" />
        </label>
        <button type="submit" class="button primary" :disabled="!pasted.trim()">{{ t("Profil prüfen") }}</button>
      </form>
      <p v-if="error" role="alert" class="error-message">{{ t(error) }}</p>
    </div>
  </FieldlineDialog>
</template>

<style scoped>
.invitation-panel, .reply-form, .invitation-panel label { display: grid; gap: 15px; grid-template-columns: minmax(0, 1fr); overflow-wrap: anywhere; }
.invitation-panel p { margin: 0; font-size: 15px; line-height: 1.45; }
.invitation-panel .segmented { display: flex; gap: 5px; }
.invitation-panel .segmented button { flex: 1 1 0; font-size: 15px; min-height: 46px; }
.invitation-panel .segmented button:not(.selected) { color: var(--ink); }
.invitation-panel label { gap: 6px; font-size: 15px; font-weight: 650; }
.invitation-panel :is(textarea, select) { width: 100%; font-size: 16px; color: var(--ink); background-color: var(--surface); }
.reply-form textarea { border: 1px solid var(--line); padding: 12px; border-radius: 8px; resize: vertical; }
.invitation-panel .button { font-size: 15px; min-height: 48px; white-space: normal; }
.invitation-actions { display: flex; flex-wrap: wrap; gap: 8px; padding-top: 16px; border-top: 1px solid var(--line); }
.invitation-actions p { width: 100%; }
.invitation-actions .button { flex: 1 1 auto; }
</style>

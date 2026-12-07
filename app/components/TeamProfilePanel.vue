<script setup lang="ts">
import type { Team } from "#shared/game";
import {
  profileLink,
  type ProfileDirectory,
  type TeamProfile,
  type PlayerInvite,
} from "#shared/profiles";
const props = defineProps<{
  team: Team;
  name: string;
  short: string;
  profiles: ProfileDirectory;
  saveProfile: (
    team: Team,
    name: string,
    short: string,
    profile: TeamProfile,
  ) => Promise<void>;
  createInvitation: (team: Team) => Promise<PlayerInvite>;
  revokeInvitation: (id: string) => Promise<void>;
}>();
const { t } = useMidfieldI18n();
const editing = ref(false);
const form = reactive({ name: "", short: "", city: "", league: "" });
const error = ref("");
const openInvites = ref(false);
const profile = computed(() => props.profiles.teams[props.team]);
const invites = computed(() =>
  props.profiles.invites
    .filter((i) => i.team === props.team)
    .slice()
    .reverse(),
);
function edit() {
  Object.assign(form, {
    name: props.name,
    short: props.short,
    city: profile.value?.city ?? "",
    league: profile.value?.league ?? "",
  });
  editing.value = true;
  error.value = "";
}
async function save() {
  try {
    await props.saveProfile(props.team, form.name, form.short, form);
    editing.value = false;
    error.value = "";
  } catch (e) {
    error.value = (e as Error).message;
  }
}
async function invite() {
  try {
    await props.createInvitation(props.team);
    openInvites.value = true;
    error.value = "";
  } catch (e) {
    error.value = (e as Error).message;
  }
}
async function revoke(id: string) {
  try {
    await props.revokeInvitation(id);
    error.value = "";
  } catch (e) {
    error.value = (e as Error).message;
  }
}
function link(id: string) {
  return profileLink(location.href, {
    kind: "invite",
    id,
    teamName: props.name,
  });
}
</script>
<template>
  <section class="team-profile">
    <p v-if="profile?.city || profile?.league" class="team-description">
      {{ [profile?.city, profile?.league].filter(Boolean).join(" · ") }}
    </p>
    <div v-if="!editing" class="actions">
      <button type="button" class="button light" @click="edit">
        {{ t(profile ? "Teamprofil bearbeiten" : "Teamprofil erstellen") }}
      </button>
      <button type="button" class="button outline" @click="invite">
        {{ t("Spieler einladen") }}
      </button>
    </div>
    <form v-else class="team-form" @submit.prevent="save">
      <label
        >{{ t("Teamname") }}<input v-model="form.name" required maxlength="200"
      /></label>
      <label
        >{{ t("Kürzel") }}<input v-model="form.short" required maxlength="4"
      /></label>
      <label
        >{{ t("Standort") }}<input v-model="form.city" maxlength="80"
      /></label>
      <label
        >{{ t("Liga") }}<input v-model="form.league" maxlength="80"
      /></label>
      <div class="actions">
        <button class="button primary">{{ t("Speichern") }}</button>
        <button type="button" class="button light" @click="editing = false">
          {{ t("Abbrechen") }}
        </button>
      </div>
    </form>
    <details
      v-if="invites.length"
      :open="openInvites"
      @toggle="openInvites = ($event.target as HTMLDetailsElement).open"
    >
      <summary>
        {{ t("Offene Einladungen ({count})", { count: invites.length }) }}
      </summary>
      <p>
        {{
          t(
            "Sende pro Spieler einen eigenen Link. Öffne den zurückgesendeten Profillink in diesem Browser, um den Spieler aufzunehmen.",
          )
        }}
      </p>
      <div v-for="i in invites" :key="i.id" class="invitation-row">
        <ProfileShareLink
          :link="link(i.id)"
          :label="t('Einladungslink') + ' · ' + i.id.slice(0, 6)"
        />
        <button type="button" class="revoke" @click="revoke(i.id)">
          {{ t("Einladung zurückziehen") }}
        </button>
      </div>
    </details>
    <p v-if="error" class="error-message" role="alert">{{ t(error) }}</p>
  </section>
</template>
<style scoped>
.team-profile {
  display: grid;
  gap: 0.7rem;
  margin: 0.4rem 0 1rem;
}
.team-description {
  margin: 0;
  color: var(--muted);
  font-size: 0.9rem;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  grid-column: 1 / -1;
}
.team-form {
  display: grid;
  gap: 0.7rem;
  grid-template-columns: repeat(auto-fit, minmax(min(9rem, 100%), 1fr));
}
.team-form label {
  display: grid;
  gap: 0.25rem;
  font-size: 0.82rem;
}
.team-form input {
  width: 100%;
}
details {
  min-width: 0;
}
summary {
  cursor: pointer;
  font-weight: 650;
}
details p {
  font-size: 0.86rem;
  line-height: 1.45;
  margin: 0.6rem 0;
}
.invitation-row {
  padding: 0.6rem 0;
  border-top: 1px solid var(--line);
}
.revoke {
  background: transparent;
  padding: 0.5rem 0;
  color: var(--muted);
  text-decoration: underline;
  font-size: 0.8rem;
}
</style>

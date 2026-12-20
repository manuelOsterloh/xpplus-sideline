<script setup lang="ts">
import { Pencil, UserPlus } from "@lucide/vue";
import type { Team } from "#shared/game";
import type { TeamProfile, ProfileDirectory } from "#shared/profiles";

const props = defineProps<{
  team: Team;
  name: string;
  short: string;
  profiles: ProfileDirectory;
  saveProfile: (team: Team, name: string, short: string, profile: TeamProfile) => Promise<void>;
  invitations: Pick<ReturnType<typeof useGame>, "invitePlayer" | "revokeInvite" | "acceptProfile">;
}>();
const emit = defineEmits<{ notice: [message: string] }>();
const { t } = useMidfieldI18n();
const editing = ref(false);
const form = reactive({ name: "", short: "", city: "", league: "" });
const busy = ref(false);
const error = ref("");
const inviting = ref(false);
const profile = computed(() => props.profiles.teams[props.team]);
const count = computed(() => props.profiles.invites.filter((i) => i.team === props.team).length);
const heading = computed(() => t(profile.value ? "Teamprofil bearbeiten" : "Teamprofil erstellen"));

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
  if (busy.value) return;
  busy.value = true;
  try {
    await props.saveProfile(props.team, form.name, form.short, form);
    editing.value = false;
    error.value = "";
    emit("notice", "Teamprofil gespeichert");
  } catch (e) {
    error.value = (e as Error).message;
  } finally { busy.value = false; }
}
</script>

<template>
  <div class="team-profile">
    <p v-if="profile?.city || profile?.league" class="team-description">
      {{ [profile?.city, profile?.league].filter(Boolean).join(" · ") }}
    </p>
    <div class="team-actions">
      <button type="button" class="button light" aria-haspopup="dialog" :aria-label="heading" @click="edit">
        <Pencil :size="17" /> {{ t("Teamprofil") }}
      </button>
      <button type="button" class="button light open-invites" aria-haspopup="dialog" @click="inviting = true">
        <UserPlus :size="18" /> {{ t(count ? "Einladungen · {count}" : "Spieler einladen", { count }) }}
      </button>
    </div>
    <FieldlineDialog v-if="editing" :title="heading" @close="editing = false">
      <form class="team-form" @submit.prevent="save">
        <label>{{ t("Teamname") }}<input v-model="form.name" required maxlength="200" name="club" /></label>
        <label>{{ t("Kürzel") }}<input v-model="form.short" required maxlength="4" name="short" /></label>
        <label>{{ t("Standort") }}<input v-model="form.city" maxlength="80" name="city" /></label>
        <label>{{ t("Liga") }}<input v-model="form.league" maxlength="80" name="league" /></label>
        <p v-if="error" class="error-message" role="alert">{{ t(error) }}</p>
        <div class="team-actions">
          <button type="button" class="button light" @click="editing = false">{{ t("Abbrechen") }}</button>
          <button class="button primary" :disabled="busy">{{ t("Speichern") }}</button>
        </div>
      </form>
    </FieldlineDialog>
    <TeamInvitations v-if="inviting" :invitations="invitations" :profiles="profiles"
      :name="name" :short="short" :team="team" @notice="emit('notice', $event)" @close="inviting = false" />
  </div>
</template>

<style scoped>
.team-profile { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; margin: 6px 0 16px; }
.team-description { margin: 0; color: var(--muted); font-size: 15px; overflow-wrap: anywhere; }
.team-actions { display: flex; flex-wrap: wrap; gap: 8px; grid-column: 1 / -1; }
.team-actions .button { min-height: 46px; gap: 8px; font-size: 14px; padding-inline: 12px; }
.team-form { display: grid; gap: 14px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.team-form label { display: grid; gap: 6px; font-size: 15px; font-weight: 650; }
.team-form input { width: 100%; font-size: 16px; background: var(--surface); }
.team-form .button { flex: 1 1 auto; min-height: 48px; font-size: 16px; }
.team-form .error-message { grid-column: 1/-1; }
@media (max-width: 470px) {
  .team-actions .button { flex: 1 1 auto; }
  .team-form { grid-template-columns: minmax(0, 1fr); }
}
</style>

<script setup lang="ts">
import { CheckCircle, Pencil } from "@lucide/vue";
import {
  playerPositions, profileLink, readProfileHash, validPlayerProfile,
  type PlayerProfile, type ProfileDirectory,
} from "#shared/profiles";

const props = defineProps<{
  hash: string;
  profiles: ProfileDirectory;
  home: string;
  away: string;
  night: boolean;
  accept: (id: string, profile: PlayerProfile) => Promise<void>;
}>();
defineEmits<{ close: [] }>();
const { t, locale, setLocale } = useMidfieldI18n();
const error = ref("");
let incoming: ReturnType<typeof readProfileHash> = null;
try {
  incoming = readProfileHash(props.hash);
} catch (e) {
  error.value = (e as Error).message;
}
const form = reactive<PlayerProfile>({ name: "", number: "", position: "WR", bio: "" });
const resultLink = ref("");
const remember = ref(false);
const accepted = ref(false);
const replyLink = incoming?.kind === "player" ? profileLink(location.href, incoming) : "";
const key = "midfield-profile-" + incoming?.id;
let hasCopy = false;

if (incoming?.kind === "invite") {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) || "null");
    if (validPlayerProfile(saved)) {
      Object.assign(form, saved);
      resultLink.value = profileLink(location.href, { kind: "player", id: incoming.id, player: saved });
      remember.value = hasCopy = true;
    }
  } catch { /* Sharing works even if the device has no storage. */ }
}

const pending = computed(() => props.profiles.invites.find((i) => i.id === incoming?.id));
async function acceptReply(id: string, player: PlayerProfile) {
  // Accepting removes the invitation, so the child may be gone before its success event.
  await props.accept(id, player);
  accepted.value = true;
}

function submit() {
  error.value = "";
  if (incoming?.kind !== "invite" || !validPlayerProfile(form)) {
    error.value = "Spielerprofil prüfen.";
    return;
  }
  const player = { ...form, name: form.name.trim(), bio: form.bio.trim() };
  resultLink.value = profileLink(location.href, { kind: "player", id: incoming.id, player });
  try {
    if (remember.value) localStorage.setItem(key, JSON.stringify(player));
    else if (hasCopy) localStorage.removeItem(key);
    hasCopy = remember.value;
  } catch {
    error.value = remember.value
      ? "Speichere den Profillink, um dein Profil zu behalten."
      : "Die gespeicherte Kopie konnte nicht entfernt werden.";
  }
}
</script>

<template>
  <main class="profile-page app-shell" :class="{ 'night-mode': night }">
    <header>
      <img :src="night ? '/midfield-logo-white.png' : '/midfield-logo-black.png'" alt="MIDFIELD" width="144" />
      <select :value="locale" :aria-label="t('Sprache')" @change="setLocale(($event.target as HTMLSelectElement).value === 'en' ? 'en' : 'de')">
        <option value="de" lang="de">DE</option>
        <option value="en" lang="en">EN</option>
      </select>
    </header>
    <section>
      <h1>{{ t(incoming?.kind === "invite" && !resultLink ? "Spielerprofil erstellen" : "Spielerprofil") }}</h1>
      <template v-if="incoming?.kind === 'invite'">
        <h2>{{ incoming.teamName }}</h2>
        <form v-if="!resultLink" class="player-profile" @submit.prevent="submit">
          <label>{{ t("Name") }}
            <input v-model="form.name" required maxlength="60" name="player" autocomplete="name" />
          </label>
          <div class="columns">
            <label>{{ t("Trikotnummer") }}
              <input v-model="form.number" required pattern="[0-9]{1,2}" maxlength="2" name="jersey"
                inputmode="numeric" autocomplete="off" />
            </label>
            <label>{{ t("Position") }}
              <select v-model="form.position" name="position">
                <option v-for="pos in playerPositions" :key="pos">{{ pos }}</option>
              </select>
            </label>
          </div>
          <label>{{ t("Kurzprofil (optional)") }}
            <textarea v-model="form.bio" name="bio" maxlength="240" rows="3" />
          </label>
          <label class="remember">
            <input v-model="remember" type="checkbox" /> {{ t("Profil auf diesem Gerät merken") }}
          </label>
          <p>{{ t("Der Link enthält deine Angaben. Teile ihn nur mit deinem Team.") }}</p>
          <button type="submit" class="button primary">{{ t("Profillink erstellen") }}</button>
        </form>
        <template v-else>
          <strong>{{ form.name }} · #{{ form.number }} · {{ form.position }}</strong>
          <p>{{ t("Sende diesen Link an dein Team. Dein Coach kann dich damit in den Kader aufnehmen.") }}</p>
          <ProfileShareLink :link="resultLink" :label="t('Dein Profillink')" />
          <button type="button" class="button light" @click="resultLink = ''; error = ''">
            <Pencil :size="18" />{{ t("Profil bearbeiten") }}
          </button>
        </template>
      </template>
      <template v-else-if="incoming?.kind === 'player'">
        <p v-if="accepted" class="accepted" role="status">
          <CheckCircle :size="21" /> {{ t("Spieler zum Kader hinzugefügt") }}
        </p>
        <ProfileAcceptance v-else-if="pending" :reply="incoming" :team-name="pending.team === 'home' ? home : away"
          :accept="acceptReply" />
        <template v-else>
          <p>{{ t("Diese Einladung ist auf diesem Gerät nicht offen. Öffne den Profillink im Browser des einladenden Teams.") }}</p>
          <p>{{ t("In der installierten App kannst du den Link im Kader unter „Einladungen“ und „Antwort“ einfügen.") }}</p>
          <ProfileShareLink :link="replyLink" :label="t('Profillink')" />
        </template>
      </template>
      <p v-if="error" class="error-message" role="alert">{{ t(error) }}</p>
      <button type="button" class="button light" @click="$emit('close')">{{ t("Zum Kader") }}</button>
    </section>
  </main>
</template>

<style scoped>
.profile-page {
  min-height: 100dvh;
  padding: max(16px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right))
    max(20px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
}
.profile-page > * { max-width: 560px; margin-inline: auto; }
header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 16px; }
header select { width: auto; min-width: 70px; }
section, .player-profile, .player-profile label { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
section {
  padding: clamp(14px, 4vw, 26px); background: var(--surface);
  color: var(--ink); border: 1px solid var(--line); border-radius: 14px; overflow-wrap: anywhere;
}
.profile-page :is(h1, h2, p) { margin: 0; }
.profile-page h1 { font: 700 clamp(30px, 5vw, 40px)/1.08 var(--sport-type); }
.profile-page h2 { font-size: 19px; }
.profile-page p { font-size: 15px; line-height: 1.45; }
.profile-page .button { font-size: 16px; min-height: 48px; white-space: normal; gap: 8px; }
.player-profile label { gap: 6px; font-size: 15px; font-weight: 650; }
.profile-page :is(input, select, textarea) { font-size: 16px; }
.player-profile textarea { width: 100%; padding: 10px 12px; border: 1px solid var(--line); border-radius: 8px; resize: vertical; }
.player-profile .remember, .accepted { display: flex; align-items: center; gap: 10px; min-height: 44px; }
.remember input { width: 22px; height: 22px; min-height: 0; margin: 0; accent-color: var(--club-primary); }
.columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
</style>

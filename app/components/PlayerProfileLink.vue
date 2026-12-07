<script setup lang="ts">
import {
  playerPositions,
  profileLink,
  readProfileHash,
  validPlayerProfile,
  type PlayerProfile,
  type ProfileDirectory,
} from "#shared/profiles";
const props = defineProps<{
  hash: string;
  profiles: ProfileDirectory;
  home: string;
  away: string;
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
const form = reactive<PlayerProfile>({
  name: "",
  number: "",
  position: "WR",
  bio: "",
});
const resultLink = ref("");
const accepted = ref(false);
if (incoming?.kind === "player") Object.assign(form, incoming.player);
if (incoming?.kind === "invite") {
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem("midfield-profile-" + incoming.id) || "null",
    );
    if (validPlayerProfile(saved)) {
      Object.assign(form, saved);
      resultLink.value = profileLink(location.href, {
        kind: "player",
        id: incoming.id,
        player: saved,
      });
    }
  } catch {
    /* Form and share link also work without browser storage. */
  }
}
const pending = computed(() =>
  props.profiles.invites.find((i) => i.id === incoming?.id),
);
async function submit() {
  error.value = "";
  if (!incoming || !validPlayerProfile(form)) {
    error.value = "Spielerprofil prüfen.";
    return;
  }
  if (incoming.kind === "invite") {
    const player = { ...form, name: form.name.trim(), bio: form.bio.trim() };
    resultLink.value = profileLink(location.href, {
      kind: "player",
      id: incoming.id,
      player,
    });
    try {
      localStorage.setItem(
        "midfield-profile-" + incoming.id,
        JSON.stringify(player),
      );
    } catch {
      error.value = "Speichere den Profillink, um dein Profil zu behalten.";
    }
  } else {
    try {
      await props.accept(incoming.id, form);
      accepted.value = true;
    } catch (e) {
      error.value = (e as Error).message;
    }
  }
}
</script>
<template>
  <main class="profile-page">
    <header>
      <strong>MIDFIELD</strong>
      <select
        :value="locale"
        :aria-label="t('Sprache')"
        @change="
          setLocale(
            ($event.target as HTMLSelectElement).value === 'en' ? 'en' : 'de',
          )
        "
      >
        <option value="de">DE</option>
        <option value="en">EN</option>
      </select>
    </header>
    <section>
      <h1>
        {{
          t(
            incoming?.kind === "invite"
              ? "Spielerprofil erstellen"
              : "Spielerprofil",
          )
        }}
      </h1>
      <template v-if="incoming?.kind === 'invite'">
        <h2>{{ incoming.teamName }}</h2>
        <form v-if="!resultLink" @submit.prevent="submit">
          <label
            >{{ t("Name")
            }}<input
              v-model="form.name"
              required
              maxlength="60"
              autocomplete="name"
          /></label>
          <div class="columns">
            <label
              >{{ t("Trikotnummer")
              }}<input
                v-model="form.number"
                required
                pattern="[0-9]{1,2}"
                maxlength="2"
                inputmode="numeric"
            /></label>
            <label
              >{{ t("Position")
              }}<select v-model="form.position">
                <option v-for="pos in playerPositions" :key="pos">
                  {{ pos }}
                </option>
              </select></label
            >
          </div>
          <label
            >{{ t("Kurzprofil (optional)")
            }}<textarea v-model="form.bio" maxlength="240" rows="3" />
          </label>
          <button type="submit" class="button primary">
            {{ t("Profillink erstellen") }}
          </button>
        </form>
        <template v-else>
          <p>
            {{
              t(
                "Sende diesen Link an dein Team. Dein Coach kann dich damit in den Kader aufnehmen.",
              )
            }}
          </p>
          <ProfileShareLink :link="resultLink" :label="t('Dein Profillink')" />
          <button
            class="button light"
            @click="
              resultLink = '';
              error = '';
            "
          >
            {{ t("Profil bearbeiten") }}
          </button>
        </template>
      </template>
      <template v-else-if="incoming?.kind === 'player'">
        <h2>{{ form.name }}</h2>
        <p>#{{ form.number }} · {{ form.position }}</p>
        <p v-if="form.bio">{{ form.bio }}</p>
        <p v-if="accepted" role="status">
          {{ t("Spieler zum Kader hinzugefügt") }}
        </p>
        <form v-else-if="pending" @submit.prevent="submit">
          <p>
            {{ t("Team") }} ·
            <strong>{{ pending.team === "home" ? home : away }}</strong>
          </p>
          <label
            >{{ t("Trikotnummer")
            }}<input
              v-model="form.number"
              required
              pattern="[0-9]{1,2}"
              maxlength="2"
              inputmode="numeric"
          /></label>
          <button class="button primary">
            {{ t("In den Kader aufnehmen") }}
          </button>
        </form>
        <p v-else>
          {{
            t(
              "Diese Einladung ist auf diesem Gerät nicht offen. Öffne den Profillink im Browser des einladenden Teams.",
            )
          }}
        </p>
      </template>
      <p v-if="error" class="error-message" role="alert">{{ t(error) }}</p>
      <button type="button" class="button light" @click="$emit('close')">
        {{ t("Zum Kader") }}
      </button>
    </section>
  </main>
</template>
<style scoped>
.profile-page {
  min-height: 100dvh;
  padding: clamp(1rem, 5vw, 3rem);
  color: #172f25;
  background: #f3f5ef;
}
.profile-page > * {
  max-width: 34rem;
  margin: 0 auto;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 1rem;
}
header strong {
  font:
    800 2rem/1 "Barlow Condensed",
    sans-serif;
  letter-spacing: -0.03em;
}
header select {
  width: auto;
}
section {
  display: grid;
  gap: 1rem;
  padding: clamp(1rem, 4vw, 2rem);
  background: white;
  border: 1px solid #d5dcd3;
  border-radius: 12px;
}
h1,
h2,
p {
  margin: 0;
}
h1 {
  font-size: 1.5rem;
}
h2 {
  font-size: 1.1rem;
}
form,
label {
  display: grid;
  gap: 0.5rem;
}
form {
  gap: 1rem;
}
label {
  font-size: 0.85rem;
  font-weight: 600;
}
input,
select,
textarea {
  width: 100%;
  min-width: 0;
  border: 1px solid #adb9b0;
  border-radius: 6px;
  padding: 0.6rem;
  font: inherit;
}
.columns {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
}
.profile-page button {
  justify-self: start;
}
.profile-page .primary {
  background: #193c32;
  color: white;
}
</style>

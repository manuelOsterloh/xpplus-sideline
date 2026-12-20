<script setup lang="ts">
import { UserRound, UserRoundCheck } from "@lucide/vue";
import { registerScorer, signInScorer, type Scorer } from "#shared/scorer";
const scorer = defineModel<Scorer | null>({ required: true });
const { t } = useMidfieldI18n();
const open = ref(false);
const creating = ref(false);
const busy = ref(false);
const name = ref("");
const club = ref("");
const password = ref("");
const error = ref("");
const title = computed(() => t(scorer.value ? "Mein Profil" : creating.value ? "Profil erstellen" : "Anmelden"));
let attempt = 0;
function close() {
  attempt++;
  open.value = creating.value = busy.value = false;
  name.value = club.value = password.value = error.value = "";
}
async function submit() {
  if (busy.value) return;
  const id = ++attempt;
  busy.value = true;
  error.value = "";
  try {
    const account = creating.value
      ? await registerScorer(localStorage, { name: name.value, club: club.value }, password.value)
      : await signInScorer(localStorage, name.value, password.value);
    if (attempt === id) { scorer.value = account; close(); }
  } catch (e) {
    if (attempt !== id) return;
    error.value = e instanceof Error && e.constructor === Error ? e.message : "Profil auf diesem Gerät nicht verfügbar.";
    busy.value = false;
  }
}
</script>

<template>
  <button type="button" class="scorer-button" :title="scorer?.name || t('Anmelden')"
    :aria-label="scorer ? t('Mein Profil') + ' · ' + scorer.name : t('Anmelden')" aria-haspopup="dialog" @click="open = true">
    <UserRoundCheck v-if="scorer" :size="21" /><UserRound v-else :size="20" />
  </button>
  <FieldlineDialog v-if="open" :title="title" @close="close">
    <form class="scorer-form" @submit.prevent="submit">
      <p>{{ t("Lokales Profil auf diesem Gerät. Alle nutzen dasselbe Spiel. Dein Name steht bei deinen neuen Spielzügen.") }}</p>
      <template v-if="scorer">
        <strong>{{ scorer.name }}</strong>
        <p v-if="scorer.club">{{ scorer.club }}</p>
        <button class="button light" type="button" @click="scorer = null; close()">{{ t("Abmelden") }}</button>
      </template>
      <template v-else>
        <label>{{ t("Profilname") }}<input v-model="name" autocomplete="username" required maxlength="48" /></label>
        <label v-if="creating">{{ t("Club (optional)") }}<input v-model="club" autocomplete="organization" maxlength="60" /></label>
        <label>{{ t("Passwort") }}<input v-model="password" type="password" :autocomplete="creating ? 'new-password' : 'current-password'" required minlength="8" maxlength="128" /></label>
        <small v-if="creating">{{ t("Mindestens 8 Zeichen. Nach dem Neuladen erneut anmelden.") }}</small>
        <p v-if="error" role="alert">{{ t(error) }}</p>
        <button class="button primary" type="submit" :disabled="busy">{{ title }}</button>
        <button class="button light" type="button" :disabled="busy" @click="creating = !creating; error = password = ''">{{ t(creating ? "Zur Anmeldung" : "Profil erstellen") }}</button>
      </template>
    </form>
  </FieldlineDialog>
</template>

<style scoped>
.scorer-button { display: grid; place-items: center; min-width: 44px; min-height: 44px; color: var(--ink); border-radius: 50%; background: var(--surface-soft); }
.scorer-form, .scorer-form label { display: grid; gap: 12px; min-width: 0; overflow-wrap: anywhere; }
.scorer-form input { width: 100%; min-width: 0; min-height: 46px; font-size: 16px; }
.scorer-form button { min-height: 46px; }
</style>

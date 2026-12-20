<script setup lang="ts">
import { Check, Shield } from "@lucide/vue";
const { t } = useMidfieldI18n();
const mode = ref<"unknown" | "active" | "available" | "declined" | "error">("unknown");
const pending = ref(false);
const hint = computed(() => {
  if (mode.value === "active") return "Der Browser schützt diese Daten vor automatischer Bereinigung. Bewahre trotzdem eine JSON-Sicherung außerhalb der App auf.";
  if (mode.value === "declined") return "Der Browser hat den Schutz nicht gewährt. Sichere dein Spiel als JSON.";
  if (mode.value === "error") return "Der Speicherstatus lässt sich gerade nicht prüfen. Sichere dein Spiel als JSON.";
  return "Der Browser kann lokale Daten bei Platzmangel löschen. Du kannst einen Schutz vor automatischer Bereinigung anfragen.";
});
onMounted(async () => {
  try {
    if (!navigator.storage?.persisted || !navigator.storage.persist) return;
    mode.value = await navigator.storage.persisted() ? "active" : "available";
  } catch { mode.value = "error"; }
});
async function request() {
  if (pending.value) return;
  pending.value = true;
  try {
    mode.value = await navigator.storage.persist() ? "active" : "declined";
  } catch { mode.value = "error"; }
  finally { pending.value = false; }
}
</script>

<template>
  <div v-if="mode !== 'unknown'" class="storage-protection">
    <strong><Shield :size="18" /> {{ t("Speicherschutz") }} <Check v-if="mode === 'active'" :size="18" /></strong>
    <p role="status">{{ t(hint) }}</p>
    <button v-if="mode !== 'active'" type="button" class="button light" :disabled="pending" @click="request">
      {{ t(mode === "available" ? "Schutz anfragen" : "Erneut versuchen") }}
    </button>
  </div>
</template>

<style scoped>
.storage-protection { margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--line); }
.storage-protection strong { display: flex; align-items: center; gap: 8px; color: var(--ink); }
.storage-protection .button { min-height: 46px; }
</style>

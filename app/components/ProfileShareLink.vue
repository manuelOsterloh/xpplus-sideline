<script setup lang="ts">
import { Copy, QrCode, Share2 } from "@lucide/vue";

const props = defineProps<{ link: string; label: string }>();
const { t } = useMidfieldI18n();
const input = ref<HTMLInputElement>();
const status = ref("");
const busy = ref(false);
const qr = ref("");
const localOnly = computed(() => /^(?:127\.|\[::1\]$|(?:.+\.)?localhost$)/i.test(new URL(props.link).hostname));
const nativeSharing = computed(() => {
  try {
    return typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare({ url: props.link }));
  } catch { return false; }
});

async function copy() {
  const link = props.link;
  try {
    await navigator.clipboard.writeText(link);
    if (props.link === link) status.value = "Link kopiert";
  } catch {
    if (props.link !== link) return;
    input.value?.focus();
    input.value?.select();
    status.value = "Markierten Link kopieren.";
  }
}
async function share() {
  if (busy.value) return;
  status.value = "";
  busy.value = true;
  try {
    await navigator.share({ title: "MIDFIELD", url: props.link });
  } catch (e) {
    if ((e as Error).name !== "AbortError") status.value = "Teilen nicht möglich. Kopiere den Link.";
  } finally { busy.value = false; }
}
async function showQr() {
  if (busy.value) return;
  const value = props.link;
  status.value = "";
  busy.value = true;
  try {
    const { renderSVG } = await import("uqr");
    if (props.link !== value) return;
    // Render on the tablet. Profile fields never go to an external QR service.
    const svg = renderSVG(value, { border: 4, ecc: "M" });
    qr.value = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  } catch {
    status.value = "QR-Code nicht verfügbar. Kopiere den Link.";
  } finally { busy.value = false; }
}
watch(() => props.link, () => { qr.value = status.value = ""; });
</script>

<template>
  <div class="share-link">
    <label>{{ label }}
      <input ref="input" type="text" readonly :value="link" autocomplete="off" spellcheck="false" @focus="input?.select()" />
    </label>
    <div class="share-actions">
      <button v-if="nativeSharing" class="button primary" type="button" :disabled="busy" @click="share">
        <Share2 :size="18" />{{ t("Teilen") }}
      </button>
      <button class="button light" type="button" @click="copy">
        <Copy :size="18" /> {{ t("Link kopieren") }}
      </button>
      <button class="button light" type="button" :disabled="busy" aria-haspopup="dialog" @click="showQr">
        <QrCode :size="19" /> {{ t("QR-Code") }}
      </button>
    </div>
    <p v-if="status" role="status">{{ t(status) }}</p>
    <p v-if="localOnly" class="local-only">{{ t("Lokale Vorschau. Dieser Link öffnet MIDFIELD nur auf diesem Gerät.") }}</p>
    <FieldlineDialog v-if="qr" :title="label" @close="qr = ''">
      <div class="profile-qr">
        <img :src="qr" :alt="t('QR-Code für {label}', { label })" />
        <p>{{ t(localOnly ? "Lokale Vorschau. Dieser Link öffnet MIDFIELD nur auf diesem Gerät." : "Code mit der Kamera scannen und den Link öffnen.") }}</p>
      </div>
    </FieldlineDialog>
  </div>
</template>

<style scoped>
.share-link, .share-link label { display: grid; min-width: 0; gap: 10px; grid-template-columns: minmax(0, 1fr); }
.share-link label { font-size: 14px; font-weight: 650; gap: 6px; }
.share-link input { width: 100%; min-height: 48px; background: var(--surface); font-size: 16px; }
.share-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.share-actions .button { min-height: 48px; font-size: 15px; flex: 1 1 auto; padding-inline: 12px; }
.share-link p { font-size: 15px; margin: 0; line-height: 1.4; }
.share-link .local-only { font-size: 14px; color: var(--muted); }
.profile-qr { display: grid; justify-items: center; text-align: center; gap: 10px; }
.profile-qr img { width: min(440px, 100%, 64dvh); aspect-ratio: 1; background: white; }
</style>

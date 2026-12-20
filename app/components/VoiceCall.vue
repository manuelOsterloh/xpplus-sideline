<script setup lang="ts">
import { Mic, Square } from "@lucide/vue";
import { describeCall, type CallEntry, type CallSide, type CallTags } from "#shared/playbook";
import type { CallTemplate } from "#shared/call-templates";
import { recognizeCall } from "#shared/voice-call";

const props = defineProps<{ entries: CallEntry[]; templates: CallTemplate[]; side: CallSide }>();
const emit = defineEmits<{ apply: [tags: CallTags] }>();
const { t, locale } = useMidfieldI18n();
interface Recognizer {
  lang: string;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
  start(): void;
  stop(): void;
  abort(): void;
}
type Browser = Window & { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer };
const browser = window as Browser;
const Engine = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
const open = ref(false);
const listening = ref(false);
const transcript = ref("");
const warning = ref("");
const tags = computed(() => recognizeCall(transcript.value, props.side, props.entries, props.templates));
const summary = computed(() => describeCall(tags.value, props.side));
let active: Recognizer | undefined;
function close() {
  open.value = false;
  const previous = active;
  active = undefined;
  previous?.abort();
  listening.value = false;
  warning.value = transcript.value = "";
}
function listen() {
  if (!Engine || active) return;
  warning.value = transcript.value = "";
  try {
    const engine = new Engine();
    active = engine;
    engine.lang = locale.value === "en" ? "en-US" : "de-DE";
    engine.onresult = (event) => {
      if (engine === active) transcript.value = event.results[0]?.[0]?.transcript.trim().slice(0, 250) ?? "";
    };
    engine.onerror = (event) => {
      if (engine !== active) return;
      warning.value = ["not-allowed", "service-not-allowed"].includes(event.error)
        ? "Mikrofonzugriff nicht erlaubt." : "Keine Sprache erkannt. Erneut versuchen oder Call eingeben.";
    };
    engine.onend = () => {
      if (engine !== active) return;
      listening.value = false;
      active = undefined;
      if (!transcript.value && !warning.value) warning.value = "Keine Sprache erkannt. Erneut versuchen oder Call eingeben.";
    };
    listening.value = true;
    engine.start();
  } catch {
    active = undefined;
    listening.value = false;
    warning.value = "Spracherkennung nicht verfügbar. Call eingeben.";
  }
}
watch(() => props.side, close);
onBeforeUnmount(close);
</script>

<template>
  <button type="button" class="button light voice-open" aria-haspopup="dialog" @click="open = true">
    <Mic :size="17" /> {{ t("Call diktieren") }}
  </button>
  <FieldlineDialog v-if="open" :title="t('Call diktieren')" @close="close">
    <div class="speech">
      <p>{{ t("Vorlagenname oder Playbook-Begriffe, z. B.") }} {{ side === "offense" ? "11 Shotgun Trips Right Jet" : "Cover 2 Mike" }}</p>
      <p v-if="Engine">{{ t("Die Spracherkennung deines Browsers kann Audio online verarbeiten.") }}</p>
      <button v-if="Engine" class="button primary" type="button" :aria-pressed="listening" @click="listening ? active?.stop() : listen()">
        <Square v-if="listening" :size="17" /><Mic v-else :size="17" /> {{ t(listening ? "Zuhören beenden" : "Aufnahme starten") }}
      </button>
      <p v-else>{{ t("Spracherkennung nicht verfügbar. Call eingeben.") }}</p>
      <p v-if="warning" role="alert">{{ t(warning) }}</p>
      <label>{{ t("Gesprochener Call") }}<input v-model="transcript" :disabled="listening" maxlength="250" /></label>
      <strong role="status">{{ summary || (transcript ? t("Keine passenden Begriffe.") : "") }}</strong>
      <button class="button primary" type="button" :disabled="!summary || listening" @click="emit('apply', tags); close()">{{ t("Call übernehmen") }}</button>
    </div>
  </FieldlineDialog>
</template>

<style scoped>
.speech, .speech label { display: grid; gap: 12px; }
.speech input { min-width: 0; width: 100%; font-size: 16px; height: 48px; }
.speech strong { overflow-wrap: anywhere; }
.speech button, .voice-open { min-height: 46px; }
</style>

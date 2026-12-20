<script setup lang="ts">
import { ArrowRight, ChevronDown, Clock3, Flag, HardDrive, ListChecks, RotateCcw, Users } from "@lucide/vue";
const emit = defineEmits<{
  navigate: [page: string];
  settings: [section: "tablet" | "data"];
  start: [];
}>();
defineProps<{ demo: boolean }>();
const { t } = useMidfieldI18n();

const steps = [
  ["Spielzug wählen", "Wähle Lauf oder Pass und tippe auf die Trikotnummer. Punt, Field Goal und Sack findest du unter „Mehr“."],
  ["Ergebnis erfassen", "Tippe die Yards ein oder wähle „Spot“. Im Spot-Modus bestätigst du nach dem Speichern die nächste Ballposition."],
  ["Vorschau prüfen", "Unten siehst du den aktuellen Down und was danach folgt. „Speichern“ übernimmt den Spielzug und öffnet die nächste Eingabe."],
] as const;
const topics = [
  {
    icon: Users, name: "Kader & Playcalls", label: "Kader", go: () => emit("navigate", "roster"),
    lines: [
      "Über „Alle“ kannst du auch ohne Kader eine Nummer eingeben. Fehlende Namen ergänzt du später im Kader. Mit #2 suchst du genau die Nummer 2.",
      "„Letzter Call“ übernimmt nur die Tags. Bei eigener Defense erfasst du zuerst euren Call, dann den Angriff des Gegners.",
    ],
  },
  {
    icon: Clock3, name: "Uhr & Spielzugdauer", label: "Erfassen", go: () => emit("navigate", "live"),
    lines: [
      "Tippe auf die Spieluhr. Für 04:12 reicht die Eingabe 412. Mit der Endzeit kannst du die Dauer des Spielzugs bestimmen.",
      "Unter „Tablet“ kannst du statt der Stoppuhr die Endzeit wählen. So trägst du direkt vor dem Speichern die Restzeit ein.",
      "Tippe auf „Start“ und „Stopp“ oder halte „Start“ während des Spielzugs gedrückt. Die Analyse kennzeichnet diese Zeit als Schätzung.",
    ],
  },
  {
    icon: Flag, name: "Strafen, Returns & Challenges", label: "Erfassen", go: () => emit("navigate", "live"),
    lines: [
      "Wähle erst das Ergebnis, dann „Strafe“ oder „Return erfassen“. Prüfe den neuen Spot und bestätige mit „Übernehmen“.",
      "Ab der Saison 2026 kannst du unter „Timeouts“ die Challenge zum letzten Spielzug erfassen. Bei Erfolg öffnet sich die Korrektur. Maßgeblich ist die Entscheidung der Officials.",
    ],
  },
  {
    icon: RotateCcw, name: "Spielzüge korrigieren", label: "Verlauf", go: () => emit("navigate", "history"),
    lines: [
      "„Rückgängig“ öffnet den letzten Spielzug zur Korrektur. Mit „Wiederholen“ holst du ihn und den vorherigen Entwurf zurück. Das geht bis zur nächsten Änderung am Spiel oder einem Neustart.",
      "Ältere Spielzüge bearbeitest du unter „Verlauf“ und „Prüfen“. Gib einen Grund an und prüfe die Folgesituation vor dem Speichern.",
    ],
  },
  {
    icon: ListChecks, name: "Statistik verstehen", label: "Analyse", go: () => emit("navigate", "dashboard"),
    lines: [
      "Tippe in der Analyse auf eine Kennzahl oder einen Drive, um die zugehörigen Spielzüge zu sehen. Unter „Details“ erfasst du Tackles, Assists und Air Yards.",
      "Die Erfolgsquote zählt 50 % der Distanz beim ersten Down, 70 % beim zweiten und 100 % beim dritten oder vierten. Explosive Plays beginnen bei 10 Yards für Läufe und 20 für Pässe.",
      "Sacks zählen zur Laufstatistik. Die Zeit beim Kickoff zählt für das empfangende Team. Bei fehlenden Zeiten oder Distanzen zeigt die Analyse die Lücken.",
    ],
  },
  {
    icon: HardDrive, name: "Offline am Spielfeld", label: "Tablet", go: () => emit("settings", "tablet"),
    lines: [
      "Öffne die App vor dem Spiel auf deinem Tablet mit Netz. Warte auf „Offline bereit“. Prüfe nach der Installation auch den Start über das App-Symbol.",
      "Sichere das Spiel regelmäßig unter „Daten“ als JSON. Mit „Datei wählen“ prüfst du die Sicherung. Unter „Saison“ und „Übertragen“ kannst du einzelne Spiele ergänzen.",
    ],
  },
] as const;
</script>

<template>
  <div class="guide">
    <ol class="guide-steps">
      <li v-for="([title, copy], index) in steps" :key="title">
        <b aria-hidden="true">{{ index + 1 }}</b>
        <div><h3>{{ t(title) }}</h3><p>{{ t(copy) }}</p></div>
      </li>
    </ol>
    <div class="guide-actions">
      <button v-if="demo" class="button primary" @click="emit('start')">{{ t("Neues Spiel") }} <ArrowRight :size="17" /></button>
      <button v-else class="button primary" @click="emit('navigate', 'live')">{{ t("Erfassen") }} <ArrowRight :size="17" /></button>
      <button class="button light" @click="emit('settings', 'data')">{{ t("Spiel sichern") }}</button>
    </div>
    <details v-for="topic in topics" :key="topic.name" name="guide">
      <summary><component :is="topic.icon" :size="20" />{{ t(topic.name) }}<ChevronDown :size="18" /></summary>
      <p v-for="line in topic.lines" :key="line">{{ t(line) }}</p>
      <button class="button light" @click="topic.go">{{ t(topic.label) }} <ArrowRight :size="16" /></button>
    </details>
  </div>
</template>

<style scoped>
.guide { padding-block: 6px 12px; }
.guide-steps { display: grid; gap: 18px; margin: 0; padding: 0; list-style: none; }
.guide-steps li { display: grid; grid-template-columns: auto 1fr; align-items: start; gap: 12px; }
.guide-steps b {
  display: grid;
  place-items: center;
  font: 700 22px/1 var(--sport-type);
  width: 34px;
  height: 34px;
  border-radius: 9px;
  color: var(--on-primary);
  background: var(--club-primary);
}
.guide-steps h3 { margin: 0 0 4px; font-size: 17px; }
.guide p { color: var(--muted); font-size: 15px; line-height: 1.48; margin: 0; }
.guide-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-block: 20px; }
.guide-actions button { min-height: 48px; flex: 1 1 130px; }
.guide details { border-top: 1px solid var(--line); }
.guide summary {
  display: grid;
  align-items: center;
  grid-template-columns: auto 1fr auto;
  gap: 10px;
  padding-block: 10px;
  min-height: 56px;
  list-style: none;
  cursor: pointer;
  font-size: 16px;
  font-weight: 700;
}
.guide summary::-webkit-details-marker { display: none; }
.guide details[open] summary svg:last-child { transform: rotate(180deg); }
.guide details p { margin-bottom: 12px; }
.guide details button { margin: 0 0 16px; }
</style>

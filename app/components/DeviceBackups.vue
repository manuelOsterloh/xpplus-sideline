<script setup lang="ts">
import { ArrowDownToLine, CheckCircle, HardDriveDownload, Printer, RotateCcw } from "@lucide/vue";
import { exportReceipt, type ExportReceipt } from "#shared/backup-receipt";
import type { RecoveredCopies } from "#shared/device-storage";
import { gameScore } from "#shared/season";
import { MAX_BACKUP_BYTES, type GameSnapshot } from "#shared/storage";
import { downloadText } from "~/utils/download";

const props = defineProps<{
  game: ReturnType<typeof useGame>;
  draft: () => string;
  receipt: ExportReceipt | null;
}>();
const emit = defineEmits<{
  report: [];
  csv: [];
  players: [];
  backup: [];
  restored: [message: string];
}>();
const { t, locale, playCount } = useMidfieldI18n();
const { club, plays, state, recoveryData } = props.game;
const recovered = computed(() => props.game.recoveryCopies());
const fromFile = shallowRef<RecoveredCopies>();
const importInput = ref<HTMLInputElement>();
const feedback = ref<HTMLElement>();
const backupFile = ref("");
const backupText = ref("");
const backupPreview = shallowRef<GameSnapshot | null>(null);
const score = computed(() => backupPreview.value && gameScore(backupPreview.value));
const backupError = ref("");
const checking = ref(false);
const digest = ref<string>();
const isLastExport = computed(() => !!digest.value && digest.value === props.receipt?.digest);
const matchesDevice = ref(false);
const receiptText = computed(() => {
  if (!props.receipt) return "";
  const time = new Intl.DateTimeFormat(locale.value, {
    dateStyle: "medium", timeStyle: "short",
  }).format(props.receipt.at);
  const size = new Intl.NumberFormat(locale.value, {
    maximumFractionDigits: 1,
  }).format(props.receipt.bytes / 1024);
  return t("JSON-Export gestartet am {time} · {size} KiB", { time, size });
});
function rosterCount(count: number) {
  return t(count === 1 ? "1 Spieler im Kader" : "{count} Spieler im Kader", {
    count,
  });
}

let selection = 0;
function resetPreview() {
  selection++;
  checking.value = false;
  fromFile.value = undefined;
  backupPreview.value = null;
  matchesDevice.value = false;
  digest.value = undefined;
  backupError.value = backupText.value = backupFile.value = "";
}
watch(props.game.externalUpdate, resetPreview);
onBeforeUnmount(resetPreview);

async function inspect(file?: File, copy?: string) {
  resetPreview();
  const id = selection;
  checking.value = true;
  let raw = "";
  try {
    if (file && file.size > MAX_BACKUP_BYTES)
      throw new Error("Datei zu groß. Eine MIDFIELD-JSON-Datei bis 32 MB wählen.");
    raw = file ? await file.text() : copy ?? props.game.previousBackup.value ?? "";
    if (id !== selection) return;
    const preview = props.game.previewRestore(raw);
    const fingerprint = file && props.receipt?.digest
      ? (await exportReceipt(raw, Date.now())).digest : undefined;
    if (id !== selection) return;
    backupFile.value = file?.name ?? (copy ? t("Gerettete Kopie") : "");
    backupText.value = raw;
    backupPreview.value = preview;
    digest.value = fingerprint;
    // Keep an existing recovery copy intact when verification is all that is needed.
    matchesDevice.value = !props.game.storageError.value && props.game.recoveryData.value === null &&
      raw === props.game.exportSnapshot(props.draft());
  } catch (error) {
    if (id !== selection) return;
    backupError.value = error instanceof DOMException
      ? "Die Datei konnte nicht gelesen werden." : (error as Error).message;
    // A copy from another tablet or a previous damaged original may still
    // contain complete matches. This never borrows the local device draft.
    if (raw && !copy) fromFile.value = props.game.recoveryCopies(raw);
  } finally {
    if (id === selection) {
      checking.value = false;
      await nextTick();
      if (id === selection) feedback.value?.scrollIntoView({ block: "nearest" });
    }
  }
}

function readBackup(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) void inspect(file);
}

function restoreBackup() {
  if (!backupPreview.value || matchesDevice.value || checking.value) return;
  try {
    props.game.restore(backupText.value, props.draft());
    emit("restored", "Sicherung wiederhergestellt");
  } catch (error) {
    backupError.value = (error as Error).message;
  }
}
</script>

<template>
  <div class="preference-body data-panel">
    <div v-if="recoveryData !== null" class="drawer-section recovery-section">
      <h3>{{ t("Daten retten") }}</h3>
      <p>{{ t("Das angezeigte Demospiel gehört nicht zum beschädigten Stand. Sichere zuerst das Original.") }}</p>
      <button type="button" class="button light full-backup" @click="downloadText(recoveryData, 'midfield-originaldaten.json')">
        <HardDriveDownload :size="18" /> {{ t("Originaldaten sichern") }}
      </button>
      <RecoveryFiles v-if="recovered && (recovered.backup || recovered.archive)" :files="recovered" @check="inspect(undefined, $event)" />
      <p v-else>{{ t("Keine vollständigen Spiele zur Wiederherstellung gefunden.") }}</p>
    </div>
    <div v-else class="drawer-section">
      <h3>{{ t("Spiel sichern") }}</h3>
      <p>{{ club.short }} {{ state.home }} : {{ state.away }} {{ club.opponentShort }} · {{ playCount(plays.length) }}</p>
      <div class="drawer-actions">
        <button class="button light" type="button" aria-haspopup="dialog" @click="emit('report')">
          <Printer :size="17" /> {{ t("Spielbericht") }}
        </button>
        <button class="button light" type="button" @click="emit('csv')">
          <ArrowDownToLine :size="17" /> {{ t("Spiel als CSV") }}
        </button>
        <button class="button light" type="button" @click="emit('players')">
          <ArrowDownToLine :size="17" /> {{ t("Spieler-CSV") }}
        </button>
      </div>
      <p>{{ t("Die JSON-Sicherung enthält das Spiel, den aktuellen Entwurf, alle Archivspiele, Kader, Playbook und Einstellungen.") }}</p>
      <button type="button" class="button primary full-backup" @click="emit('backup')">
        <HardDriveDownload :size="18" /> {{ t("JSON sichern") }}
      </button>
      <p v-if="receipt" class="receipt" role="status">{{ receiptText }}</p>
    </div>
    <div class="drawer-section backup-section">
      <h3>{{ t("Prüfen und wiederherstellen") }}</h3>
      <p>{{ t("Wähle die JSON-Datei aus. Dein Spiel bleibt beim Prüfen unverändert.") }}</p>
      <input ref="importInput" hidden type="file" accept=".json,application/json"
        :aria-label="t('MIDFIELD-Sicherung auswählen')" @change="readBackup" />
      <div class="drawer-actions">
        <button type="button" class="button light" @click="importInput?.click()">{{ t("Datei wählen") }}</button>
        <button v-if="game.previousBackup.value" type="button" class="button light" @click="inspect()">
          <RotateCcw :size="17" />{{ t("Vorheriger Stand") }}
        </button>
      </div>
      <div ref="feedback" aria-live="polite" :aria-busy="checking">
        <p v-if="checking">{{ t("Prüfung läuft") }}</p>
        <p v-if="backupError" role="alert" class="error-message">{{ t(backupError) }}</p>
        <div v-if="fromFile && (fromFile.backup || fromFile.archive)" class="backup-preview file-recovery">
          <strong>{{ t("Daten aus Datei retten") }}</strong>
          <RecoveryFiles :files="fromFile" @check="inspect(undefined, $event)" />
        </div>
        <div v-if="backupPreview" class="backup-preview">
          <strong>{{ backupPreview.club.short }} {{ score?.home ?? 0 }} : {{ score?.away ?? 0 }} {{ backupPreview.club.opponentShort }}</strong>
          <p>
            {{ playCount(backupPreview.plays.length) }} · {{ rosterCount(backupPreview.roster.length) }}{{ backupPreview.isDemo ? " · Demo" : "" }}
          </p>
          <p>
            <template v-if="backupPreview.season">{{ t("Saison") }} {{ backupPreview.season }} · </template>
            {{ t("Archivspiele") }} · {{ backupPreview.archive?.length ?? 0 }}
          </p>
          <p v-if="backupPreview.draft">{{ t("Die nächste Eingabe ist mitgesichert.") }}</p>
          <small>{{ backupFile || t("Vorheriger Stand") }}</small>
          <p v-if="isLastExport" class="check-result">
            <CheckCircle :size="19" /> {{ t("Entspricht dem letzten JSON-Export.") }}
          </p>
          <template v-if="matchesDevice">
            <p class="check-result"><CheckCircle :size="19" />{{ t("Die Sicherung stimmt mit diesem Gerät überein.") }}</p>
            <button type="button" class="button primary full-backup" @click="resetPreview">{{ t("Fertig") }}</button>
          </template>
          <template v-else>
            <p>{{ t("Ersetzt das aktuelle Spiel, das gesamte Archiv, den Kader, das Playbook und die Club-Einstellungen.") }}</p>
            <p v-if="recoveryData !== null">{{ t("Die Originaldaten ersetzen auf diesem Gerät die vorherige Sicherung.") }}</p>
            <p v-else>{{ t("Der aktuelle Stand bleibt auf diesem Gerät als vorherige Sicherung erhalten.") }}</p>
            <div class="drawer-actions">
              <button type="button" class="button primary" @click="restoreBackup">{{ t("Übernehmen") }}</button>
              <button type="button" class="button light" @click="resetPreview">{{ t("Abbrechen") }}</button>
            </div>
          </template>
        </div>
      </div>
      <button v-if="game.previousBackup.value" type="button" class="button light recovery-download"
        @click="downloadText(game.previousBackup.value, 'midfield-vorheriger-stand.json')">
        {{ t("Vorherigen Stand sichern") }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.check-result { display: flex; align-items: flex-start; gap: 7px; font-weight: 700; }
.check-result svg { flex: 0 0 auto; margin-top: 1px; }
.app-shell .drawer p.receipt { font-size: 13px; margin-bottom: 0; font-variant-numeric: tabular-nums; }
</style>

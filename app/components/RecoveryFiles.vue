<script setup lang="ts">
import { ArrowDownToLine } from "@lucide/vue";
import type { RecoveredCopies } from "#shared/device-storage";
import { downloadText } from "~/utils/download";

defineProps<{ files: RecoveredCopies }>();
const emit = defineEmits<{ check: [raw: string] }>();
const { t } = useMidfieldI18n();
</script>

<template>
  <div class="recovery-files">
    <p>{{ t("Die Kopie enthält nur vollständig lesbare Spiele. Unlesbare Teile bleiben im Original.") }}</p>
    <div v-if="files.backup" class="drawer-actions">
      <button type="button" class="button light" @click="downloadText(files.backup, 'midfield-recovery.json')">
        <ArrowDownToLine :size="17" /> {{ t("Kopie sichern") }}
      </button>
      <button type="button" class="button primary" @click="emit('check', files.backup)">
        {{ t("Kopie prüfen") }}
      </button>
    </div>
    <template v-if="files.archive">
      <p>{{ t("Die Archivdatei lässt sich später unter Saison → Übertragen einlesen.") }}</p>
      <button type="button" class="button light full-backup" @click="downloadText(files.archive, 'midfield-archive.json')">
        <ArrowDownToLine :size="17" /> {{ t("Archiv sichern") }} · {{ files.archiveCount }}
      </button>
    </template>
  </div>
</template>

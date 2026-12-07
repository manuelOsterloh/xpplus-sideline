<script setup lang="ts">
import { X } from "@lucide/vue";
import type { TryChoice } from "#shared/game";
const props = defineProps<{ choice: TryChoice | null; twoOnly: boolean }>();
const emit = defineEmits<{ choose: [choice: TryChoice | null]; close: [] }>();
const { t } = useMidfieldI18n();
const dialog = ref<HTMLDialogElement>();
const title = useId();
const kind = ref<TryChoice["kind"]>(
  props.twoOnly ? "two" : (props.choice?.kind ?? "pat"),
);
onMounted(() => dialog.value?.showModal());
</script>
<template>
  <dialog
    ref="dialog"
    class="review-dialog conversion-dialog"
    :aria-labelledby="title"
    @cancel.prevent="emit('close')"
  >
    <div class="review-head">
      <h2 :id="title">{{ t("Try nach Touchdown") }}</h2>
      <button type="button" :aria-label="t('Schließen')" @click="emit('close')">
        <X :size="20" />
      </button>
    </div>
    <div class="segmented">
      <button
        v-if="!twoOnly"
        type="button"
        :class="{ selected: kind === 'pat' }"
        :aria-pressed="kind === 'pat'"
        @click="kind = 'pat'"
      >
        PAT
      </button>
      <button
        type="button"
        :class="{ selected: kind === 'two' }"
        :aria-pressed="kind === 'two'"
        @click="kind = 'two'"
      >
        {{ t("2-Point") }}
      </button>
    </div>
    <div class="try-results">
      <button
        type="button"
        class="button primary"
        @click="emit('choose', { kind, result: 'good' })"
      >
        {{ t("Good") }}
      </button>
      <button
        type="button"
        class="button light"
        @click="emit('choose', { kind, result: 'missed' })"
      >
        {{ t("Nicht erfolgreich") }}
      </button>
    </div>
    <button type="button" class="subtle-button" @click="emit('choose', null)">
      {{ t("Try später erfassen") }}
    </button>
  </dialog>
</template>
<style scoped>
.conversion-dialog {
  max-width: min(390px, calc(100vw - 32px));
}
.try-results {
  display: flex;
  gap: 8px;
  margin-block: 14px;
}
.try-results > * {
  flex: 1;
}
</style>

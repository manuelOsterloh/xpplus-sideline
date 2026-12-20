<script setup lang="ts">
import { X } from "@lucide/vue";
const props = defineProps<{ initialSpot: number; allowEndZone?: boolean }>();
const emit = defineEmits<{ confirm: [spot: number]; close: [] }>();
const { t } = useMidfieldI18n();
const dialog = ref<HTMLDialogElement>();
const title = useId();
const spot = ref(props.initialSpot);
onMounted(() => dialog.value?.showModal());
</script>
<template>
  <dialog
    ref="dialog"
    class="review-dialog return-td-dialog"
    :aria-labelledby="title"
    @cancel.prevent="emit('close')"
  >
    <div class="review-head">
      <h2 :id="title">{{ t("Return-Touchdown") }}</h2>
      <button type="button" :aria-label="t('Schließen')" @click="emit('close')">
        <X :size="20" />
      </button>
    </div>
    <BallSpotInput
      v-model="spot"
      :min="0"
      :max="allowEndZone ? 100 : 99"
      :label="t('Returnbeginn')"
    />
    <button type="button" class="button primary" @click="emit('confirm', spot)">
      {{ t("Returnbeginn bestätigen") }}
    </button>
  </dialog>
</template>
<style scoped>
.return-td-dialog {
  max-width: min(440px, calc(100vw - 32px));
}
.return-td-dialog > .button {
  margin-block-start: 16px;
}
</style>

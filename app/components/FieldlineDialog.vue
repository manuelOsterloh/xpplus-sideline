<script setup lang="ts">
import { X } from "@lucide/vue";

defineProps<{ title: string; wide?: boolean }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useMidfieldI18n();
const element = ref<HTMLDialogElement>();
const heading = useId();
onMounted(() => element.value?.showModal());
onBeforeUnmount(() => element.value?.close());
</script>

<template>
  <dialog
    ref="element"
    class="fl-dialog"
    :class="{ wide }"
    :aria-labelledby="heading"
    @cancel.prevent="emit('close')"
    @click.self="emit('close')"
  >
    <div class="fl-dialog-body">
      <header>
        <h2 :id="heading">{{ title }}</h2>
        <slot name="actions" />
        <button type="button" class="icon-button" :aria-label="t('Schließen')" @click="emit('close')">
          <X :size="22" />
        </button>
      </header>
      <slot />
    </div>
  </dialog>
</template>

<style scoped>
.fl-dialog {
  width: min(680px, calc(100vw - 24px));
  max-width: none;
  max-height: calc(100dvh - 44px);
  margin: auto;
  padding: 0;
  overflow: auto;
  overscroll-behavior: contain;
  color: var(--ink);
  background: var(--canvas);
  border: 1px solid var(--line);
  border-radius: 16px;
  box-shadow: 0 16px 50px #0003;
}
.fl-dialog.wide { width: min(1060px, calc(100vw - 24px)); }
.fl-dialog::backdrop {
  background: #07180f88;
}
.fl-dialog-body {
  padding: 0 clamp(12px, 2vw, 22px) 18px;
}
.fl-dialog-body > header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--canvas);
  padding-block: 10px;
  gap: 12px;
}
.fl-dialog-body h2 {
  margin: 0;
  font: 700 28px/1.1 var(--sport-type);
  text-align: left;
  overflow-wrap: anywhere;
}
.fl-dialog-body .icon-button {
  flex: none;
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  color: var(--ink);
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 10px;
}
</style>

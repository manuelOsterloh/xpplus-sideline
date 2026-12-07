<script setup lang="ts">
const props = defineProps<{ link: string; label: string }>();
const { t } = useMidfieldI18n();
const input = ref<HTMLInputElement>();
const status = ref("");
async function copy() {
  try {
    await navigator.clipboard.writeText(props.link);
    status.value = "Link kopiert";
  } catch {
    input.value?.focus();
    input.value?.select();
    status.value = "Markierten Link kopieren.";
  }
}
watch(
  () => props.link,
  () => {
    status.value = "";
  },
);
</script>
<template>
  <div class="share-link">
    <label
      >{{ label
      }}<input
        ref="input"
        type="text"
        readonly
        :value="link"
        @focus="input?.select()"
    /></label>
    <button class="button light" type="button" @click="copy">
      {{ t("Link kopieren") }}
    </button>
    <small v-if="status" role="status">{{ t(status) }}</small>
  </div>
</template>
<style scoped>
.share-link {
  display: flex;
  align-items: end;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.share-link label {
  display: grid;
  flex: 1 1 12rem;
  min-width: 0;
  gap: 0.3rem;
  font-size: 0.8rem;
}
.share-link input {
  width: 100%;
  min-width: 0;
}
.share-link small {
  flex-basis: 100%;
}
</style>

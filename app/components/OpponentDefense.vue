<script setup lang="ts">
import { ChevronDown, Shield } from "@lucide/vue";
import type { PlayInput } from "#shared/game";
import type { CallEntry, Category } from "#shared/playbook";
import { describeCall } from "#shared/playbook";

const { t } = useMidfieldI18n();
const props = defineProps<{ draft: PlayInput; entries: CallEntry[] }>();
const emit = defineEmits<{
  select: [category: Category, value: string, type?: string];
}>();
const open = ref(false);
const summary = computed(() => describeCall(props.draft, "defense"));
function select(category: Category, value: string, type?: string) {
  emit("select", category, value, type);
}
</script>

<template>
  <div class="opponent-defense">
    <button class="button light" :aria-expanded="open" @click="open = !open">
      <Shield :size="17" /> {{ t("Gegnerische Defense") }}
      <span v-if="summary">{{ summary }}</span>
      <ChevronDown :size="16" />
    </button>
    <CallPicker
      v-if="open"
      :draft="draft"
      :entries="entries"
      side="defense"
      @select="select"
      @done="open = false"
    />
  </div>
</template>

<style scoped>
.opponent-defense {
  padding-block: 8px;
}
.opponent-defense > button {
  flex-wrap: wrap;
  min-height: 44px;
}
.opponent-defense > button span {
  font-weight: 500;
}
</style>

<script setup lang="ts">
import { ChevronDown, Shield } from "@lucide/vue";
import type { PlayInput } from "#shared/game";
import type { CallEntry, Category } from "#shared/playbook";
import type { CallTemplate } from "#shared/call-templates";
import { describeCall } from "#shared/playbook";

const { t } = useMidfieldI18n();
const props = defineProps<{ draft: PlayInput; previous?: PlayInput; team: string; entries: CallEntry[]; side: "offense" | "defense" }>();
const emit = defineEmits<{
  select: [category: Category, value: string, type?: string];
}>();
const templates = defineModel<CallTemplate[]>("templates", { required: true });
const open = ref(false);
const summary = computed(() => describeCall(props.draft, props.side));
const title = computed(() => t(props.side === "defense" ? "Gegnerische Defense" : "Gegnerische Offense"));
function select(category: Category, value: string, type?: string) {
  emit("select", category, value, type);
}
</script>

<template>
  <div class="opponent-defense">
    <button class="button light" type="button" :aria-label="[team, title, summary].filter(Boolean).join(' · ')" aria-haspopup="dialog" :aria-expanded="open" @click="open = true">
      <Shield :size="17" /> {{ team }} · {{ side === "defense" ? "Defense" : "Offense" }}
      <span v-if="summary">{{ summary }}</span>
      <ChevronDown :size="16" />
    </button>
    <FieldlineDialog v-if="open" :title="title" @close="open = false">
      <CallShortcut :draft="draft" :side="side" :previous="previous" />
      <LiveCalls v-model:templates="templates" :draft="draft" :entries="entries" :side="side" @select="select" @done="open = false" />
    </FieldlineDialog>
  </div>
</template>

<style scoped>
.opponent-defense {
  padding-block: 8px;
  min-width: 0;
}
.opponent-defense .call-shortcut { margin-bottom: 10px; min-height: 46px; }
.opponent-defense > button {
  max-width: 100%;
  min-height: 46px;
}
.opponent-defense > button span {
  font-weight: 500;
  max-width: 28vw;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.opponent-defense > button svg {
  flex: none;
}
@media (max-width: 760px) {
  .opponent-defense > button span {
    display: none;
  }
  .opponent-defense > button:has(span) {
    box-shadow: inset 0 -4px 0 var(--club-secondary);
  }
}
</style>

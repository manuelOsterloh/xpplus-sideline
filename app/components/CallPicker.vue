<script setup lang="ts">
import { Check, ChevronRight, Search } from "@lucide/vue";
import { snapOptions, categories, findCalls, quickCalls, type CallEntry, type Category, type CallSide } from "#shared/playbook";
import type { PlayInput } from "#shared/game";
const { t } = useMidfieldI18n();
const props = defineProps<{
  draft: PlayInput;
  entries: CallEntry[];
  side: CallSide;
  doneLabel?: string;
}>();
const emit = defineEmits<{
  done: [];
  select: [category: Category, value: string, type?: string];
}>();
const groups = computed(() => categories.filter((c) => c.side === props.side && c.id !== "snap").map((category) => {
  const values = props.entries.filter((entry) => entry.category === category.id);
  const selected = props.draft[category.id];
  return { ...category, values, selected, ...quickCalls(values, selected) };
}));
const open = ref<Category | null>(null);
const query = ref("");
const limit = ref(48);
const current = computed(() => groups.value.find((group) => group.id === open.value));
const matches = computed(() => findCalls(current.value?.values ?? [], query.value));
watch(open, () => { query.value = ""; limit.value = 48; });
watch(query, () => { limit.value = 48; });
function choose(entry: CallEntry) {
  const value = props.draft[entry.category] === entry.name ? "" : entry.name;
  emit("select", entry.category, value, entry.coverageType);
  open.value = null;
}
</script>

<template>
  <div class="call-picker">
    <slot name="favorites" />
    <div v-for="group in groups" :key="group.id" class="call-category" role="group" :aria-label="t(group.name)">
      <span>{{ t(group.name) }}</span>
      <div>
        <button v-for="entry in group.shortlist" :key="entry.id" type="button"
          :class="{ selected: group.selected === entry.name }"
          :aria-pressed="group.selected === entry.name" @click="choose(entry)">
          <Check v-if="group.selected === entry.name" :size="15" />
          {{ entry.name }}<small v-if="entry.coverageType">{{ entry.coverageType }}</small>
        </button>
        <button v-if="group.extra" type="button" class="selected" aria-pressed="true" @click="emit('select', group.id, '')">
          <Check :size="15" />{{ group.selected }}<small v-if="group.id === 'coverage'">{{ draft.coverageType }}</small>
        </button>
        <button v-if="group.values.length > group.shortlist.length" type="button" class="show-calls"
          aria-haspopup="dialog" :aria-label="t('Alle Begriffe · {category}', { category: t(group.name) })"
          @click="open = group.id">
          {{ t("Alle") }} ({{ group.values.length }}) <ChevronRight :size="16" />
        </button>
        <label v-if="group.id === 'personnel'" class="snap-choice">
          Snap
          <select :value="draft.snap || ''" @change="emit('select', 'snap', ($event.target as HTMLSelectElement).value)">
            <option value="">{{ t("Offen") }}</option>
            <option v-for="name in snapOptions" :key="name" :value="name">{{ name }}</option>
          </select>
        </label>
        <small v-if="!group.values.length && !group.extra">{{ t("Noch keine Begriffe. Im Playbook ergänzen.") }}</small>
      </div>
    </div>
    <div class="call-actions">
      <slot name="actions" />
      <button type="button" class="button primary" @click="emit('done')">{{ doneLabel || t("Fertig") }}</button>
    </div>
    <FieldlineDialog v-if="current" :title="t(current.name)" @close="open = null">
      <label class="call-search">
        <Search :size="20" />
        <input v-model="query" type="search" autocapitalize="off" autocomplete="off"
          :placeholder="t('Begriff suchen')" :aria-label="t('Begriff suchen')" />
      </label>
      <div class="call-grid">
        <button v-for="entry in matches.slice(0, limit)" :key="entry.id" type="button"
          :aria-pressed="current.selected === entry.name" @click="choose(entry)">
          <Check v-if="current.selected === entry.name" :size="16" />
          {{ entry.name }}<small v-if="entry.coverageType">{{ entry.coverageType }}</small>
        </button>
        <button v-if="matches.length > limit" type="button" @click="limit += 48">{{ t("Mehr anzeigen") }}</button>
      </div>
      <p v-if="!matches.length" role="status">{{ t("Keine Begriffe gefunden.") }}</p>
    </FieldlineDialog>
  </div>
</template>

<style scoped>
.call-picker {
  padding: 4px 12px 12px;
  background: var(--surface);
  color: var(--ink);
  border: 1px solid var(--line);
  border-radius: 12px;
}
.call-category {
  display: grid;
  grid-template-columns: minmax(92px, 14%) minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 8px 0;
  border-bottom: 1px solid var(--line);
}
.snap-choice { display: inline-flex; gap: 7px; align-items: center; margin-inline-start: auto; font-size: 14px; font-weight: 650; }
.snap-choice select { min-height: 46px; font-size: 16px; max-width: 100%; }
.call-category > span {
  color: var(--muted);
  font-size: 14px;
  font-weight: 650;
  margin: 0;
  overflow-wrap: anywhere;
}
.call-category button, .call-grid button {
  min-width: 54px;
  max-width: 100%;
  min-height: 46px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 11px;
  border: 1px solid var(--line);
  background: var(--canvas);
  color: var(--ink);
  font-size: 15px;
  font-weight: 650;
  border-radius: 8px;
  overflow-wrap: anywhere;
}
.call-category button svg, .call-grid svg { flex: none; }
.call-category button.selected, .call-grid button[aria-pressed=true] {
  color: var(--on-primary);
  background: var(--club-primary);
  border-color: var(--club-primary);
}
.call-category button small { font-size: 12px; opacity: 1; }
.call-category button.show-calls { background: var(--surface-soft); }
.call-actions {
  display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; margin-top: 10px;
}
.call-actions .button { min-width: 140px; min-height: 46px; }
.call-search {
  display: flex; gap: 8px; align-items: center; padding-inline: 12px;
  background: var(--surface); border-radius: 8px; border: 1px solid var(--line);
}
.call-search input {
  min-width: 0; flex: 1; font-size: 16px; height: 48px;
  color: var(--ink); background: transparent; border: none;
}
.call-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(min(150px, 100%), 1fr));
  gap: 8px; margin-top: 12px;
}
.call-grid button { min-height: 54px; background: var(--surface); }
@media (max-width: 560px) {
  .call-category { grid-template-columns: minmax(0, 1fr); }
  .call-actions .button { flex: 1 1 90px; min-width: 0; }
}
</style>

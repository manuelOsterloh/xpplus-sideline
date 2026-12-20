<script setup lang="ts">
import { Check, ChevronRight, Star } from "@lucide/vue";
import { applyCall, describeCall, termKey, type CallEntry, type CallSide, type Category } from "#shared/playbook";
import { selectedTemplate, type CallTemplate } from "#shared/call-templates";
import type { PlayInput } from "#shared/game";

const props = defineProps<{ draft: PlayInput; entries: CallEntry[]; side: CallSide }>();
const emit = defineEmits<{ done: []; select: [category: Category, value: string, type?: string] }>();
const templates = defineModel<CallTemplate[]>("templates", { required: true });
const { t } = useMidfieldI18n();
const creating = ref(false);
const browsing = ref(false);
const query = ref("");
const items = computed(() => templates.value.filter((template) => template.side === props.side));
const selected = computed(() => selectedTemplate(items.value, props.draft, props.side));
const shortcuts = computed(() => {
  const first = items.value.slice(0, 4);
  if (selected.value && !first.includes(selected.value)) first[3] = selected.value;
  return first;
});
const results = computed(() => items.value.filter((item) =>
  termKey(item.name + " " + describeCall(item.tags, props.side)).includes(termKey(query.value))));
function choose(item: CallTemplate) {
  applyCall(props.draft, props.side, selected.value?.id === item.id ? undefined : item.tags);
  browsing.value = false;
}
</script>

<template>
  <CallPicker :draft="draft" :entries="entries" :side="side" @done="emit('done')"
    @select="(category, value, type) => emit('select', category, value, type)">
    <template #favorites>
      <VoiceCall :entries="entries" :templates="templates" :side="side" @apply="Object.assign(draft, $event)" />
      <div v-if="items.length" class="quick-templates" role="group" :aria-label="t('Vorlagen')">
        <Star :size="19" aria-hidden="true" />
        <button v-for="item in shortcuts" :key="item.id" type="button" class="button"
          :class="selected?.id === item.id ? 'primary' : 'light'" :aria-pressed="selected?.id === item.id"
          :title="describeCall(item.tags, side)" @click="choose(item)">
          <Check v-if="selected?.id === item.id" :size="16" />{{ item.name }}
        </button>
        <button v-if="items.length > 4" type="button" class="button light" aria-haspopup="dialog"
          :aria-label="t('Alle Vorlagen')" @click="query = ''; browsing = true">
          {{ t("Alle") }} ({{ items.length }}) <ChevronRight :size="17" />
        </button>
      </div>
      <FieldlineDialog v-if="browsing" :title="t('Vorlagen')" @close="browsing = false">
        <div class="template-options">
          <input v-model="query" type="search" :aria-label="t('Vorlage suchen')" :placeholder="t('Vorlage suchen')" />
          <button v-for="item in results" :key="item.id" type="button" class="button"
            :class="selected?.id === item.id ? 'primary' : 'light'" :aria-pressed="selected?.id === item.id"
            @click="choose(item)">
            {{ item.name }} <small>{{ describeCall(item.tags, side) }}</small>
          </button>
          <p v-if="!results.length" role="status">{{ t("Keine Vorlagen gefunden.") }}</p>
        </div>
      </FieldlineDialog>
    </template>
    <template #actions>
      <button v-if="!selected && describeCall(draft, side)" type="button" class="button light save-template"
        aria-haspopup="dialog" @click="creating = true"><Star :size="17" /> {{ t("Als Vorlage") }}</button>
      <CallTemplateEditor v-if="creating" v-model="templates" :entries="entries" :side="side" :source="draft"
        @close="creating = false" @saved="creating = false" />
    </template>
  </CallPicker>
</template>

<style scoped>
.quick-templates { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; padding: 7px 0; border-bottom: 1px solid var(--line); }
.quick-templates .button, .save-template { min-height: 46px; padding-inline: 12px; font-size: 15px; }
.quick-templates button, .template-options .button { max-width: 100%; white-space: normal; overflow-wrap: anywhere; }
.template-options { display: grid; gap: 8px; }
.template-options input { width: 100%; font-size: 16px; height: 48px; }
.template-options .button { min-height: 62px; display: grid; text-align: left; justify-content: start; padding: 10px 12px; }
.template-options small { font-size: 14px; font-weight: 500; }
@media (max-width: 560px) {
  .save-template { flex: 1 1 110px; padding-inline: 6px; }
}
</style>

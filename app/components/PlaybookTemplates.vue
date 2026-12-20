<script setup lang="ts">
import { Pencil, Plus, Search } from "@lucide/vue";
import { describeCall, termKey, type CallEntry, type CallSide } from "#shared/playbook";
import type { CallTemplate } from "#shared/call-templates";

const props = defineProps<{ entries: CallEntry[]; side: CallSide }>();
const templates = defineModel<CallTemplate[]>({ required: true });
const { t } = useMidfieldI18n();
const editing = ref<CallTemplate>();
const open = ref(false);
const saved = ref("");
const query = ref("");
const active = computed(() => templates.value.filter((item) => item.side === props.side));
const matches = computed(() => active.value.filter((item) =>
  termKey(item.name + " " + describeCall(item.tags, props.side)).includes(termKey(query.value))));
function edit(item?: CallTemplate) {
  editing.value = item;
  saved.value = "";
  open.value = true;
}
function finish(message: string) {
  open.value = false;
  query.value = "";
  saved.value = message;
}
</script>

<template>
  <div class="template-list">
    <div class="template-toolbar">
      <button type="button" class="button primary" aria-haspopup="dialog" @click="edit()">
        <Plus :size="19" /> {{ t("Neue Vorlage") }}
      </button>
      <label v-if="active.length">
        <Search :size="18" />
        <input v-model="query" type="search" :aria-label="t('Vorlage suchen')" :placeholder="t('Vorlage suchen')" />
      </label>
    </div>
    <p>{{ t("Eine Vorlage setzt die Begriffe einer Spielseite mit einem Tipp. Die ersten vier sind direkt sichtbar. Änderungen an einzelnen Playbook-Begriffen lassen Vorlagen unverändert.") }}</p>
    <p v-if="saved" role="status">{{ saved }}</p>
    <div v-if="matches.length" class="template-cards">
      <button v-for="(item, index) in matches" :key="item.id" type="button" class="template-card" aria-haspopup="dialog"
        :aria-label="t('{name} bearbeiten', {name: item.name})" @click="edit(item)">
        <span>{{ item.name }}</span><Pencil :size="17" />
        <small>{{ describeCall(item.tags, item.side) }}</small>
        <b v-if="!query && index < 4">{{ t("Schnellwahl") }}</b>
      </button>
    </div>
    <p v-else-if="query">{{ t("Keine Vorlagen gefunden.") }}</p>
    <CallTemplateEditor v-if="open" v-model="templates" :entries="entries" :side="side" :original="editing"
      @close="open = false" @saved="finish" />
  </div>
</template>

<style scoped>
.template-list { display: grid; gap: 14px; min-width: 0; padding: 0 18px 18px; }
.template-toolbar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.template-toolbar label { min-width: 0; flex: 1 1 240px; display: flex; align-items: center; gap: 8px; background: var(--surface); padding-inline: 12px; border: 1px solid var(--line); border-radius: 9px; }
.template-toolbar label input[type=search] { flex: 1; width: 100%; min-width: 0; padding-inline: 0; background: transparent; border: 0; min-height: 47px; font-size: 16px; }
.template-list p { margin: 0; color: var(--muted); line-height: 1.4; }
.template-list [role=status] { font-weight: 700; color: var(--ink); }
.template-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(282px, 100%), 1fr)); gap: 10px; }
.template-card {
  display: grid; grid-template-columns: 1fr auto; text-align: left; align-content: start; gap: 8px;
  min-height: 100px; padding: 15px; overflow-wrap: anywhere; border-radius: 10px;
  background: var(--canvas); border: 1px solid var(--line); color: var(--ink); font-size: 18px; font-weight: 700;
}
.template-card small { font-size: 15px; grid-column: 1 / -1; color: var(--muted); font-weight: 520; }
.template-card b { justify-self: start; background: var(--club-primary); color: var(--on-primary); font-size: 13px; padding: 4px 8px; border-radius: 6px; }
</style>

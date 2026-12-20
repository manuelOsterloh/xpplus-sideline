<script setup lang="ts">
import type { CallTemplate } from "#shared/call-templates";
import { createId } from "#shared/id";
import { ArrowUpToLine, Check, ClipboardPaste, Pencil, Plus, Search, Star, Trash2 } from "@lucide/vue";
import {
  categories, editCall, findCalls, MAX_CALL_NAME, planCallNames, QUICK_CALLS,
  type CallEntry, type CallSide, type Category,
} from "#shared/playbook";
const { t } = useMidfieldI18n();
const entries = defineModel<CallEntry[]>({ required: true });
const side = ref<CallSide>("offense");
const templates = defineModel<CallTemplate[]>("templates", { required: true });
const inTemplates = ref(false);
const active = ref<Category>("formation");
const categoryName = computed(() => t(categories.find((c) => c.id === active.value)!.name));
const inputId = useId();
const name = ref("");
const coverageType = ref<"Man" | "Zone">("Zone");
const editing = ref<CallEntry>();
const bulk = ref(false);
const confirming = ref(false);
const text = ref("");
const error = ref("");
const query = ref("");
const saved = ref("");
const current = computed(() => entries.value.filter((e) => e.category === active.value));
const list = computed(() => findCalls(current.value, query.value));
const batch = computed(() => planCallNames(entries.value, active.value, text.value));
const many = computed(() => current.value.length > QUICK_CALLS);
function reset() {
  name.value = error.value = text.value = "";
  editing.value = undefined;
  bulk.value = confirming.value = false;
}
function chooseCategory(category: Category) {
  inTemplates.value = false;
  if (active.value === category) return;
  reset();
  active.value = category;
  query.value = saved.value = "";
}
function setSide(value: CallSide) {
  if (value === side.value) return;
  side.value = value;
  if (!inTemplates.value) chooseCategory(value === "offense" ? "formation" : "alignment");
}
function edit(entry: CallEntry) {
  reset();
  editing.value = { ...entry };
  name.value = entry.name;
  coverageType.value = entry.coverageType || "Zone";
  saved.value = "";
}
function entry(name: string, id: string = createId()): CallEntry {
  return {
    id, name, category: active.value,
    ...(active.value === "coverage" ? { coverageType: coverageType.value } : {}),
  };
}
function save(action: "save" | "first" | "remove" = "save") {
  saved.value = "";
  try {
    if (action !== "save") {
      const original = editing.value;
      if (!original) return;
      entries.value = editCall(entries.value, original, action);
      saved.value = t(action === "remove" ? "{name} entfernt." : "{name} steht jetzt am Anfang.", { name: original.name });
    } else {
      const plan = bulk.value ? batch.value : planCallNames(entries.value, active.value, name.value, editing.value?.id);
      if (plan.error) { error.value = plan.error; return; }
      const first = plan.names[0]!;
      if (editing.value) {
        entries.value = editCall(entries.value, editing.value, entry(first, editing.value.id));
        saved.value = t("{name} aktualisiert.", { name: first });
      } else {
        entries.value = [...entries.value, ...plan.names.map((item) => entry(item))];
        saved.value = plan.names.length === 1 ? t("{name} hinzugefügt.", { name: first }) :
          t("{count} Begriffe hinzugefügt.", { count: plan.names.length });
      }
    }
    reset();
    query.value = "";
  } catch (e) { error.value = (e as Error).message; }
}
</script>
<template>
  <section class="panel playbook-panel">
    <div class="panel-heading">
      <h2>{{ t("Playbook") }}</h2>
      <div class="segmented" role="group" :aria-label="t('Spielseite')">
        <button v-for="unit in (['offense','defense'] as const)" :key="unit" type="button"
          :class="{ selected: side === unit }" :aria-pressed="side === unit" @click="setSide(unit)">
          {{ unit === "offense" ? "Offense" : "Defense" }}
        </button>
      </div>
    </div>
    <div class="playbook-tabs">
      <button v-for="category in categories.filter((c) => c.side === side && c.id !== 'snap')" :key="category.id" type="button"
        :class="{ selected: !inTemplates && active === category.id }" :aria-pressed="!inTemplates && active === category.id"
        @click="chooseCategory(category.id)">
        {{ t(category.name) }} <span>{{ entries.filter((e) => e.category === category.id).length }}</span>
      </button>
      <button type="button" class="templates-tab" :class="{ selected: inTemplates }" :aria-pressed="inTemplates"
        @click="inTemplates = true"><Star :size="16" /> {{ t("Vorlagen") }}</button>
    </div>
    <PlaybookTemplates v-if="inTemplates" :key="side" v-model="templates" :entries="entries" :side="side" />
    <template v-else>
      <form class="playbook-form" @submit.prevent="save()">
        <label>{{ t("Neuer Begriff") }}
          <input v-model="name" autocomplete="off" :maxlength="MAX_CALL_NAME"
            :aria-invalid="!!error && !editing && !bulk" :aria-describedby="error && !editing && !bulk ? inputId : undefined"
            :placeholder="t('Team-Bezeichnung')" @input="error = saved = ''" />
        </label>
        <label v-if="active === 'coverage'">{{ t("Coverage-Typ") }}
          <select v-model="coverageType"><option>Man</option><option>Zone</option></select>
        </label>
        <button class="button primary" type="submit"><Plus :size="18" />{{ t("Hinzufügen") }}</button>
        <button class="button light" type="button" aria-haspopup="dialog" @click="reset(); saved = ''; bulk = true">
          <ClipboardPaste :size="18" />{{ t("Liste einfügen") }}
        </button>
      </form>
      <p v-if="!editing && !bulk && error" :id="inputId" class="error-message" role="alert">{{ t(error) }}</p>
      <p v-if="saved" class="book-notice" role="status"><Check :size="17" />{{ saved }}</p>
      <div class="call-inventory">
        <label v-if="many" class="book-lookup">
          <Search :size="20" />
          <input v-model="query" type="search" autocapitalize="off" :aria-label="t('Begriff suchen')" :placeholder="t('Begriff suchen')" />
        </label>
        <p>{{ t("Die ersten acht Begriffe jeder Kategorie sind direkt beim Erfassen sichtbar. Änderungen gelten für neue Spielzüge.") }}</p>
      </div>
      <p v-if="!list.length" class="section-description">{{ t(query ? "Keine Begriffe gefunden." :
        "Noch keine Begriffe in dieser Kategorie. Lege oben den ersten an.") }}</p>
      <div class="playbook-entries">
        <template v-for="(item, i) in list" :key="item.id">
          <h3 v-if="many && !query && (i === 0 || i === QUICK_CALLS)">{{ t(i ? "Weitere Begriffe" : "Schnellauswahl") }}</h3>
          <button type="button" :aria-label="t('{name} bearbeiten', { name: item.name })" aria-haspopup="dialog" @click="edit(item)">
            <span>{{ item.name }}<small v-if="item.coverageType">{{ item.coverageType }}</small></span><Pencil :size="17" />
          </button>
        </template>
      </div>

      <FieldlineDialog v-if="bulk || editing" :title="confirming ? t('Begriff entfernen?') :
        categoryName + ' · ' + t(bulk ? 'Liste einfügen' : 'Begriff bearbeiten')" @close="reset">
        <form class="call-form" @submit.prevent="save(confirming ? 'remove' : 'save')">
          <template v-if="confirming && editing">
            <p>{{ t("„{name}“ aus dem Playbook entfernen? Erfasste Spielzüge und dein Entwurf behalten den Begriff.", { name: editing.name }) }}</p>
            <div class="book-buttons">
              <button type="button" class="button light" @click="confirming = false">{{ t("Abbrechen") }}</button>
              <button type="submit" class="button primary"><Trash2 :size="18" />{{ t("Entfernen") }}</button>
            </div>
          </template>
          <template v-else>
            <template v-if="bulk">
              <label>{{ t("Begriffe") }}
                <textarea v-model="text" rows="6" maxlength="102000" spellcheck="false" @input="error = ''" />
              </label>
              <p>{{ t("Ein Begriff pro Zeile. Doppelte Begriffe werden übersprungen.") }}</p>
              <p v-if="text.trim() && !batch.error" role="status">
                {{ t("{count} neu", { count: batch.names.length }) }} · {{ t("{count} übersprungen", { count: batch.duplicates }) }}
              </p>
            </template>
            <label v-else>{{ t("Begriff bearbeiten") }}
              <input v-model="name" :maxlength="MAX_CALL_NAME" autocomplete="off" @input="error = ''" />
            </label>
            <label v-if="active === 'coverage'">{{ t("Coverage-Typ") }}
              <select v-model="coverageType"><option>Man</option><option>Zone</option></select>
            </label>
            <div class="book-buttons">
              <button v-if="editing" type="button" class="button light remove-term" @click="error = ''; confirming = true">
                <Trash2 :size="18" />{{ t("Entfernen") }}
              </button>
              <button v-if="editing && editing.id !== current[0]?.id" type="button" class="button light" @click="save('first')"
                :disabled="name !== editing.name || (active === 'coverage' && coverageType !== editing.coverageType)">
                <ArrowUpToLine :size="18" />{{ t("An den Anfang") }}
              </button>
              <button type="submit" class="button primary" :disabled="bulk && !!batch.error">
                <Check :size="18" />{{ bulk ? t("{count} hinzufügen", { count: batch.names.length }) : t("Speichern") }}
              </button>
            </div>
          </template>
          <p v-if="error || (bulk && text.trim() && batch.error)" class="error-message" role="alert">{{ t(error || batch.error) }}</p>
        </form>
      </FieldlineDialog>
    </template>
  </section>
</template>

<style scoped>
.playbook-panel .playbook-tabs {
  display: grid;
  gap: 8px;
  padding: 8px 18px 16px;
  grid-template-columns: repeat(auto-fit, minmax(min(126px, 100%), 1fr));
}
.playbook-tabs button { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 6px; }
.playbook-tabs span { font-size: 13px; font-variant-numeric: tabular-nums; }
.playbook-panel .playbook-form { flex-wrap: wrap; gap: 12px; padding: 16px 18px; }
.playbook-panel .playbook-form label { flex: 1 1 116px; max-width: none; min-width: 0; font-weight: 650; }
.playbook-panel .playbook-form label:first-child { flex-basis: 210px; }
.playbook-form .button { font-size: 15px; }
.playbook-panel :is(input, select, textarea) {
  min-height: 48px; min-width: 0; width: 100%; font-size: 16px; padding: 10px 12px;
  border: 1px solid var(--line); border-radius: 8px; color: var(--ink); background: var(--surface);
}
.playbook-panel .playbook-entries {
  display: grid; padding: 8px 18px 18px; gap: 10px;
  grid-template-columns: repeat(auto-fill, minmax(min(198px, 100%), 1fr));
}
.playbook-panel .playbook-entries button {
  min-height: 60px; padding: 10px 14px; font-size: 16px; border-radius: 9px;
  font-weight: 650; line-height: 1.3;
}
.playbook-entries h3 { margin: 8px 0; font-size: 17px; grid-column: 1 / -1; color: var(--ink); }
.playbook-entries svg { flex: none; }
.playbook-panel .playbook-entries button small { font-size: 13px; opacity: 1; }
.call-inventory, .book-notice, .book-lookup, .book-buttons { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.call-inventory { padding: 14px 18px; }
.call-inventory p, .book-notice, .call-form p, .playbook-panel .error-message {
  font-size: 15px; line-height: 1.48; margin: 0; color: var(--ink); overflow-wrap: anywhere;
}
.call-inventory p { flex: 1 1 320px; color: var(--muted); }
.book-lookup { flex: 1 1 190px; flex-wrap: nowrap; gap: 8px; }
.book-notice, .playbook-panel > .error-message { padding: 14px 18px 0; font-weight: 650; }
.call-form, .call-form label { display: grid; gap: 12px; min-width: 0; }
.call-form label { font-size: 15px; font-weight: 650; }
.call-form textarea { resize: vertical; font-weight: 500; }
.book-buttons { justify-content: flex-end; gap: 8px; }
.book-buttons .remove-term { margin-right: auto; }
.book-buttons .button { min-height: 50px; font-size: 15px; }
@media (max-width: 680px) {
  .playbook-panel .playbook-tabs, .playbook-panel .playbook-entries, .call-inventory, .playbook-panel .playbook-form { padding-inline: 10px; }
  .playbook-panel .playbook-form, .playbook-panel .panel-heading { display: flex; }
  .playbook-panel .playbook-form .button { flex: 1 1 auto; }
  .book-buttons .button { flex: auto; }
}
</style>

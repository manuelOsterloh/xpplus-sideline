<script setup lang="ts">
import { ArrowUpToLine, Trash2 } from "@lucide/vue";
import { applyCall, describeCall, type CallEntry, type CallSide, type CallTags, type Category } from "#shared/playbook";
import { editTemplate, makeTemplate, TEMPLATE_NAME, type CallTemplate } from "#shared/call-templates";
import { blankInput } from "#shared/game";

const props = defineProps<{
  side: CallSide;
  entries: CallEntry[];
  original?: CallTemplate;
  source?: CallTags;
}>();
const emit = defineEmits<{ close: []; saved: [message: string] }>();
const templates = defineModel<CallTemplate[]>({ required: true });
const { t } = useMidfieldI18n();
const draft = reactive(blankInput());
applyCall(draft, props.side, props.original?.tags ?? props.source);
const summary = computed(() => describeCall(draft, props.side));
const name = ref(props.original?.name || "");
const error = ref("");
const removing = ref(false);
const title = computed(() => t(removing.value ? "Vorlage entfernen?" : props.original ? "Vorlage bearbeiten" : "Neue Vorlage"));
function select(category: Category, value: string, coverageType?: string) {
  draft[category] = value;
  if (category === "coverage") draft.coverageType = value ? coverageType || "" : "";
  error.value = "";
}
function save(action: "save" | "remove" | "first" = "save") {
  try {
    if (props.original) {
      templates.value = editTemplate(templates.value, props.original, action, { name: name.value, tags: draft });
    } else {
      const item = makeTemplate(templates.value, props.side, name.value, draft);
      templates.value = [item, ...templates.value];
    }
    emit("saved", t(action === "remove" ? "Vorlage entfernt" : action === "first" ? "Vorlage nach vorn verschoben" : "Vorlage gespeichert"));
  } catch (e) { error.value = (e as Error).message; }
}
</script>

<template>
  <FieldlineDialog :title="title" :wide="!source && !removing" @close="emit('close')">
    <div class="template-editor">
      <template v-if="removing">
        <p>{{ t("„{name}“ entfernen? Spielzüge und laufende Eingaben bleiben erhalten.", { name: original?.name || "" }) }}</p>
        <div class="template-buttons">
          <button type="button" class="button light" @click="removing = false">{{ t("Abbrechen") }}</button>
          <button type="button" class="button primary" @click="save('remove')">{{ t("Entfernen") }}</button>
        </div>
      </template>
      <template v-else>
        <label>{{ t("Kurzname") }} · {{ side === "offense" ? "Offense" : "Defense" }}
          <input v-model="name" :maxlength="TEMPLATE_NAME" autocomplete="off" :aria-label="t('Kurzname')"
            @input="error = ''" @keydown.enter.prevent="save()" />
        </label>
        <p v-if="summary" class="template-summary">{{ summary }}</p>
        <p v-if="source">{{ t("Die Vorlage enthält nur die ausgewählten Playbook-Begriffe.") }}</p>
        <div v-if="source" class="template-buttons">
          <button type="button" class="button light" @click="emit('close')">{{ t("Abbrechen") }}</button>
          <button type="button" class="button primary" :disabled="!name.trim()" @click="save()">{{ t("Speichern") }}</button>
        </div>
        <CallPicker v-else :draft="draft" :entries="entries" :side="side" :done-label="t('Speichern')" @select="select" @done="save()">
          <template v-if="original" #actions>
            <button type="button" class="button light" @click="removing = true; error = ''">
              <Trash2 :size="17" /> {{ t("Entfernen") }}
            </button>
            <button type="button" class="button light" @click="save('first')">
              <ArrowUpToLine :size="17" /> {{ t("An den Anfang") }}
            </button>
          </template>
        </CallPicker>
      </template>
      <p v-if="error" class="error-message" role="alert">{{ t(error) }}</p>
    </div>
  </FieldlineDialog>
</template>

<style scoped>
.template-editor, .template-editor label { display: grid; gap: 10px; min-width: 0; }
.template-editor { font-size: 16px; }
.template-editor :is(p,label) { margin: 0; overflow-wrap: anywhere; }
.template-editor label { font-weight: 650; }
.template-editor input { background: var(--surface); width: 100%; min-width: 0; min-height: 49px; font-size: 17px; }
.template-summary { font-weight: 700; }
.template-buttons { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.template-buttons .button, .call-actions .button { min-height: 48px; }
@media (max-width: 560px) {
  .template-buttons .button, .call-actions .button { flex: 1 1 110px; padding-inline: 8px; }
}
</style>

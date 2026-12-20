<script setup lang="ts">
import { ChevronDown, Check, Hash } from "@lucide/vue";
const { t } = useMidfieldI18n();
const props = defineProps<{
  modelValue: string;
  players: { number: string; name: string; position: string; bio?: string }[];
  label: string;
  preferred?: string[];
  suggestion?: string;
}>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const open = ref(false);
function showPicker() {
  open.value = true;
}
function choose(number: string) {
  emit("update:modelValue", number);
  open.value = false;
}
const choices = computed(() => {
  const sorted = [...props.players].sort((a, b) => {
    const rank = (p: typeof a) => {
      if (props.suggestion === p.number) return -1;
      const n = (props.preferred || []).indexOf(p.position);
      return n < 0 ? 100 : n;
    };
    return rank(a) - rank(b);
  });
  const first = sorted.slice(0, 3);
  const selected = props.players.find((p) => p.number === props.modelValue);
  if (props.modelValue && !first.some((p) => p.number === props.modelValue))
    first[Math.min(first.length, 2)] = selected ?? { number: props.modelValue, name: "", position: "" };
  return first;
});
</script>
<template>
  <div class="quick-player" role="group" :aria-label="t(label)">
    <button
      v-for="p in choices"
      :key="p.number"
      type="button"
      class="player-tile"
      :class="{ selected: modelValue === p.number }"
      :aria-pressed="modelValue === p.number"
      :aria-label="
        t('{label}: {name}, Nummer {number}, {position}', {
          label: t(label),
          name: p.name || t('Ohne Profil'),
          number: p.number,
          position: p.position,
        })
      "
      :aria-haspopup="modelValue === p.number ? 'dialog' : undefined"
      :title="modelValue === p.number ? t('Spielerprofil') : p.name || t('Ohne Profil')"
      @click="modelValue === p.number ? showPicker() : choose(p.number)"
    >
      <strong>#{{ p.number }}</strong
      ><span v-if="p.name">{{ p.name.split(" ").at(-1) }}</span
      ><Check v-if="modelValue === p.number" :size="12" />
    </button>
    <button
      type="button"
      class="player-more"
      :class="{ empty: !choices.length }"
      aria-haspopup="dialog"
      :aria-expanded="open"
      :aria-label="t('{label} auswählen', { label: t(label) })"
      @click="showPicker"
    >
      <template v-if="!choices.length"><Hash :size="19" /><span>{{ t("Nummer eingeben") }}</span></template>
      <template v-else>{{ t("Alle") }} <ChevronDown :size="15" /></template>
    </button>
    <JerseyPicker v-if="open" :title="t(label)" :number="modelValue" :players="players"
      @choose="choose" @close="open = false" />
  </div>
</template>

<style scoped>
.player-more {
  grid-column: -2/-1;
  gap: 2px;
  padding: 0;
  font-size: 13px;
  font-weight: 650;
}
.player-more.empty {
  grid-column: 1 / -1;
  font-size: 16px;
  min-height: 58px;
  font-weight: 650;
  gap: 8px;
  justify-content: center;
  border-style: dashed;
}
</style>

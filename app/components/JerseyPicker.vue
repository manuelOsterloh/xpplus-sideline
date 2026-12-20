<script setup lang="ts">
import { Check, Delete, Search } from "@lucide/vue";
import { findPlayers } from "#shared/roster";
import { jerseyExcluded, resolveJersey } from "#shared/player-number";
const props = defineProps<{
  title: string;
  number?: string;
  players: { number: string; name: string; position?: string; bio?: string }[];
  exclude?: string | string[];
}>();
const emit = defineEmits<{ choose: [number: string]; close: [] }>();
const { t } = useMidfieldI18n();
const query = ref("");
const selected = computed(() => props.players.find((p) => p.number === props.number));
const digits = computed(() => query.value.trim().replace(/^#\s*/, ""));
const number = computed(() => resolveJersey(props.players, digits.value));
const blocked = computed(() => jerseyExcluded(number.value, props.exclude));
const named = computed(() => props.players.find((p) => p.number === number.value)?.name);
const matches = computed(() => findPlayers(
  props.players.filter((p) => !jerseyExcluded(p.number, props.exclude)).map((p) => ({ ...p, position: p.position ?? "" })), query.value,
));
function press(digit: number) {
  query.value = (/^\d$/.test(digits.value) ? digits.value : "") + digit;
}
function choose() {
  if (number.value && !blocked.value) emit("choose", number.value);
  else if (!number.value && matches.value.length === 1) emit("choose", matches.value[0]!.number);
}
function key(event: KeyboardEvent) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing || event.target instanceof HTMLInputElement) return;
  if (/^\d$/.test(event.key)) press(Number(event.key));
  else if (event.key === "Backspace") query.value = query.value.slice(0, -1);
  else return;
  event.preventDefault();
}
</script>
<template>
  <FieldlineDialog class="jersey-dialog" :title="title" @close="emit('close')" @keydown="key">
    <div v-if="props.number" class="selected-profile">
      <strong>#{{ props.number }} · {{ selected?.name || t("Ohne Profil") }}</strong>
      <span>{{ selected?.position }}</span>
      <p v-if="selected?.bio">{{ selected.bio }}</p>
    </div>
    <div class="picker-tools">
      <label>
        <Search :size="18" />
        <input v-model="query" type="search" autocapitalize="off" autocomplete="off" maxlength="60"
          :aria-label="t('Nummer, Name oder Position')" :placeholder="t('Nr. oder Name')" @keydown.enter.prevent="choose" />
      </label>
      <button type="button" class="button light" @click="emit('choose', '')">{{ t("Noch offen") }}</button>
    </div>
    <div class="picker-body" :class="{ empty: !players.length }">
      <div class="jersey-pad" role="group" :aria-label="t('Trikotnummer eingeben')">
        <div class="digits">
          <button v-for="digit in [1,2,3,4,5,6,7,8,9,0]" :key="digit" type="button" @click="press(digit)">{{ digit }}</button>
          <button type="button" :aria-label="t('Letzte Ziffer löschen')" :disabled="!query" @click="query = query.slice(0, -1)">
            <Delete :size="22" />
          </button>
        </div>
        <button type="button" class="button primary use-number" :disabled="!number || blocked" @click="choose">
          <Check v-if="number && !blocked" :size="18" />
          {{ number ? t("#{number} wählen", { number }) : t("Nummer 0–99") }}
        </button>
        <p role="status">{{ blocked ? t(Array.isArray(exclude) ? "Für Interception und Pass Breakups verschiedene Spieler wählen." : "Tackler und Assist müssen verschiedene Spieler sein.") :
          named || t("Der Name lässt sich später im Kader ergänzen.") }}</p>
      </div>
      <div v-if="matches.length" class="roster-picks" tabindex="0" role="group" :aria-label="t('Spieler')">
        <button v-for="p in matches" :key="p.number" type="button" :aria-pressed="props.number === p.number" @click="emit('choose', p.number)">
          <b>#{{ p.number }}</b><span>{{ p.name || t("Ohne Profil") }}</span><small>{{ p.position }}</small>
        </button>
      </div>
      <p v-else-if="!number && query" role="status">{{ t("Keine Spieler gefunden.") }}</p>
    </div>
  </FieldlineDialog>
</template>

<style scoped>
.selected-profile, .picker-tools, .picker-tools label, .roster-picks button {
  display: flex;
  align-items: center;
  gap: 8px;
}
.selected-profile {
  padding: 12px;
  line-height: 1.4;
  border-radius: 9px;
  flex-wrap: wrap;
  background: var(--surface-soft);
  overflow-wrap: anywhere;
}
.selected-profile p { margin: 0; flex-basis: 100%; font-size: 15px; }
.picker-tools { flex-wrap: wrap; margin-block: 12px; }
.picker-tools label {
  flex: 1 1 215px;
  padding-inline: 12px;
  background: var(--surface);
  color: var(--muted);
  border: 1px solid var(--line);
  border-radius: 8px;
}
.picker-tools input {
  flex: 1;
  width: 100%;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  height: 48px;
  font-size: 16px;
}
.picker-tools .button { font-size: 15px; min-height: 48px; }
.picker-body {
  display: grid;
  grid-template-columns: minmax(0, 0.96fr) minmax(0, 1.15fr);
  gap: 16px;
  align-items: start;
}
.picker-body.empty { grid-template-columns: minmax(0, 1fr); }
@media (min-width: 561px) {
  .jersey-dialog.fl-dialog { margin-block: max(12px, calc(50dvh - 300px)) auto; }
  .picker-body { min-height: 386px; }
  .jersey-pad p { min-height: 2.8em; }
}
.jersey-pad { display: grid; min-width: 0; gap: 10px; }
.jersey-pad p { margin: 0; line-height: 1.4; font-size: 15px; color: var(--muted); overflow-wrap: anywhere; }
.digits { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; }
.digits button, .roster-picks button {
  border-radius: 9px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  min-height: 56px;
}
.digits button { font: 700 28px/1 var(--sport-type); display: grid; place-items: center; }
.digits button:nth-child(10) { grid-column: span 2; }
.digits button:active:not(:disabled) { transform: none; background: var(--club-secondary); color: var(--on-secondary); }
.jersey-pad .use-number { min-height: 54px; font-size: 18px; font-weight: 700; }
.roster-picks {
  display: grid;
  gap: 8px;
  max-height: min(386px, 51dvh);
  overflow: auto;
  padding: 3px;
  scroll-padding: 3px;
  overscroll-behavior: contain;
}
.roster-picks button { padding: 8px 12px; text-align: start; font-size: 15px; font-weight: 600; overflow-wrap: anywhere; }
.roster-picks b { font: 700 24px/1 var(--sport-type); min-width: 38px; }
.roster-picks small { margin-left: auto; font-size: 13px; }
.roster-picks button[aria-pressed="true"] { background: var(--club-primary); color: var(--on-primary); }
@media (max-width: 560px) {
  /* Anchor the keypad while the filtered list grows and shrinks below it. */
  .jersey-dialog.fl-dialog { margin-block: 12px auto; max-height: calc(100dvh - 24px); }
  .picker-body { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .picker-tools label { flex-basis: 155px; }
  .picker-tools .button { padding: 0 8px; }
  .digits { grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
  .digits button { font-size: 23px; min-height: 46px; }
  .digits button:nth-child(10) { grid-column: auto; }
  .digits button:last-child { grid-column: 1 / -1; }
  .jersey-pad { gap: 6px; }
  .jersey-pad .use-number { min-height: 46px; }
  .roster-picks { overflow: visible; max-height: none; }
}
</style>

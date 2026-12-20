<script setup lang="ts">
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, BookOpen } from "@lucide/vue";
import { nextSort, type BoxPlayer, type StatSort } from "#shared/player-table";
import type { Play } from "#shared/game";

const props = defineProps<{
  title: string;
  section: "offense" | "defense" | "special";
  empty: string;
  table: {
    columns: { label: string; meaning: string }[];
    rows: { player: BoxPlayer; cells: string[] }[];
  };
}>();
const emit = defineEmits<{ inspect: [title: string, group: Play[], row: BoxPlayer] }>();
const sort = defineModel<StatSort | null>("sort", { required: true });
const { t } = useMidfieldI18n();
const guide = ref(false);
function label(p: BoxPlayer) {
  return "#" + (p.number || "?") + " " + (p.name || t("Spieler offen"));
}
function inspect(p: BoxPlayer) {
  if (!p.group.length) return;
  emit("inspect", props.title + " · " + label(p), p.group, p);
}
</script>

<template>
  <section class="report-section player-stats" :class="section === 'defense' ? 'defense-credits' : 'player-box'">
    <StatTableFrame :title="title" :empty="table.rows.length ? undefined : empty">
      <template #actions>
        <button type="button" class="button light" aria-haspopup="dialog" @click="guide = true">
          <BookOpen :size="17" /> {{ t("Legende") }}
        </button>
      </template>
      <table class="report-table" :aria-label="title">
        <thead>
          <tr>
            <th v-for="column in table.columns" :key="column.label" scope="col" :abbr="t(column.meaning)"
              :aria-sort="sort?.column === column.label ? sort.direction : undefined">
              <button type="button" :aria-label="t(column.label) + ' · ' + t('Sortieren nach {metric}', { metric: t(column.meaning) })"
                @click="sort = nextSort(sort, column.label)">
                {{ t(column.label) }}
                <ArrowUpDown v-if="sort?.column !== column.label" :size="13" />
                <ArrowDown v-else-if="sort.direction === 'descending'" :size="15" />
                <ArrowUp v-else :size="15" />
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="{ player, cells } in table.rows" :key="player.statKey ?? player.number" :class="{ idle: !player.group.length }"
            @click="inspect(player)">
            <th scope="row">
              <button type="button" :disabled="!player.group.length" aria-haspopup="dialog">
                <span>{{ label(player) }}<small v-if="player.caption">{{ player.caption }}</small></span><ChevronRight v-if="player.group.length" :size="16" />
              </button>
            </th>
            <td v-for="(value, index) in cells" :key="index"
              :class="{ sorted: table.columns[index + 1]?.label === sort?.column }">{{ value }}</td>
          </tr>
        </tbody>
      </table>
    </StatTableFrame>
    <FieldlineDialog v-if="guide" :title="t('Legende') + ' · ' + title" @close="guide = false">
      <p class="report-note">{{ t("Tippe auf einen Spaltentitel, um zu sortieren. Ein zweiter Tipp dreht die Reihenfolge um. Der dritte stellt die ursprüngliche Reihenfolge wieder her.") }}</p>
      <dl class="stat-key">
        <template v-for="column in table.columns" :key="column.label">
          <dt>{{ t(column.label) }}</dt><dd>{{ t(column.meaning) }}</dd>
        </template>
      </dl>
      <p class="report-note">{{ t(section === 'defense'
        ? "Bei geteilten Sacks und Tackles für Raumverlust erhält jeder Verteidiger 0,5. Die Yards werden ganzzahlig aufgeteilt."
        : "Bei mehreren Werten in einer Spalte zählt für die Sortierung der erste Wert. Bei TD zählt die Summe.") }}</p>
    </FieldlineDialog>
  </section>
</template>

<style scoped>
.player-stats { margin-bottom: 0; }
.player-stats tbody small { display: block; color: var(--muted); font-weight: 550; font-size: 13px; margin-top: 2px; }
.player-stats .button { font-size: 14px; padding-inline: 12px; }
.player-stats .report-table thead th { padding: 0; }
.player-stats .report-table thead button {
  min-height: 48px; min-width: 46px; max-width: none; width: 100%; gap: 4px; padding: 6px 8px;
  justify-content: flex-end; color: var(--ink); font-size: 14px; font-weight: 680;
  text-align: right; white-space: nowrap; border-radius: 0;
}
.player-stats button svg { flex: none; }
@media (max-width: 550px) {
  .player-stats .report-table tbody button { width: clamp(110px, 30vw, 128px); padding: 6px 8px; }
  .player-stats .report-table tbody button svg { display: none; }
  .player-stats .report-table tbody button span {
    display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
  }
}
.player-stats .report-table thead th:first-child button { justify-content: start; padding-inline: 10px; }
.player-stats .report-table thead th[aria-sort] button { color: var(--on-primary); background: var(--club-primary); }
.player-stats .report-table td.sorted { font-weight: 750; background: var(--surface-soft); }
.stat-key { margin-block: 12px; display: grid; grid-template-columns: max-content 1fr; }
.stat-key dt, .stat-key dd { padding-block: 10px; border-bottom: 1px solid var(--line); margin: 0; line-height: 1.35; }
.stat-key dt { font-weight: 750; padding-right: 20px; }
.stat-key dd { overflow-wrap: anywhere; }
</style>

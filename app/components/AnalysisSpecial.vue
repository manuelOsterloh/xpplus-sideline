<script setup lang="ts">
import { conversionBox } from "#shared/conversions";
import { ChevronRight } from "@lucide/vue";
import { kickingBox, recoveryBox, returnBox } from "#shared/analysis";
import { distanceUnknown } from "#shared/kicks";
import { teamStats, type Play, type Team } from "#shared/game";
import type { GameSnapshot, StoredPlayer } from "#shared/storage";

const props = defineProps<{
  club: GameSnapshot["club"];
  events: Play[];
  roster: StoredPlayer[];
  home: ReturnType<typeof teamStats>;
  away: ReturnType<typeof teamStats>;
}>();
const emit = defineEmits<{ inspect: [title: string, group: Play[]] }>();
const { locale, t } = useMidfieldI18n();
const returns = computed(() => returnBox(props.events));
const teams = ["home", "away"] as const;
const conversions = computed(() => ({
  home: conversionBox(props.events, "home"), away: conversionBox(props.events, "away"),
}));
const conversionPlayers = computed(() => teams.flatMap((team) => conversions.value[team].players));
const hasExtras = computed(() => conversionPlayers.value.some((entry) =>
  entry.twoAtt || entry.defKickAtt || entry.defTurnoverAtt || entry.safety || entry.number === "team"));
const recovered = computed(() => teams.flatMap((team) => recoveryBox(props.events, team)));
const missingTouches = computed(() => props.events.filter((p) =>
  p.result === "muff" && !p.muffNoReturn && p.muffSpot == null));
const kickers = computed(() => teams.flatMap((team) => kickingBox(props.events, team)));
const missing = computed(() => props.events.filter(distanceUnknown));
const attempts = (made: number, tries: number) => tries ? made + " / " + tries : "—";
const average = computed(() => new Intl.NumberFormat(locale.value, { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const code = (team: Team) => team === "home" ? props.club.short : props.club.opponentShort;
function facts(team: Team) {
  const s = props[team];
  const kicks = props.events.filter((p) => p.before.possession === team && p.kind === "fieldgoal");
  const tries = conversions.value[team].totals;
  return [
    ["Field Goals", attempts(kicks.filter((p) => p.result === "good").length, kicks.length)],
    ["PAT", attempts(tries.pat, tries.patAtt)],
    ["2-Point", attempts(tries.two, tries.twoAtt)],
    ...(hasExtras.value ? [[t("Defensiver Zusatzversuch"), attempts(tries.defKick + tries.defTurnover,
      tries.defKickAtt + tries.defTurnoverAtt)] as const] : []),
    ["Punts / Yards", s.punts ? s.punts + " / " + (s.unmeasuredPunts ? "—" : s.puntYards) : "—"],
    ["Netto / Punt", s.puntNet === "—" ? "—" : average.value.format(Number(s.puntNet))],
    ["Inside 20", s.inside20], ["Touchbacks", s.touchbacks],
    ["Punt Return Yds", s.puntReturnYards], ["Kick Return Yds", s.kickReturnYards],
    ["INT Return Yds", s.intReturnYards], ["Fumble Return Yds", s.fumbleReturnYards],
    ["Return TD", s.returnTD],
    ...(props.home.fieldGoalMiscYards || props.away.fieldGoalMiscYards
      ? [["FG · Misc. Yds", s.fieldGoalMiscYards] as const] : []),
  ] as const;
}
function player(team: Team, number: string) {
  if (number === "team") return code(team) + " · Team";
  const name = props.roster.find((p) => p.team === team && p.number === number)?.name;
  return code(team) + " · #" + (number || "?") + " " + (name || t("Spieler offen"));
}
const returnLabels: Record<string, string> = {
  kickoff: "Kickoff", interception: "Interception", punt: "Punt", fumble: "Fumble", fieldgoal: "Field Goal",
};
</script>
<template>
  <div class="report-pair">
    <section v-for="team in teams" :key="team" class="report-section">
      <header><h2>{{ t("Special Teams & Returns") }}</h2><b>{{ code(team) }}</b></header>
      <dl class="report-facts">
        <div v-for="[label, value] in facts(team)" :key="label"><dt>{{ t(label) }}</dt><dd>{{ value }}</dd></div>
      </dl>
    </section>
  </div>
  <section v-if="hasExtras" class="report-section player-conversions">
    <StatTableFrame :title="t('Zusatzpunkte')">
      <table class="report-table">
        <thead>
          <tr>
            <th>{{ t("Spieler") }}</th><th>{{ t("Punkte") }}</th><th>PAT</th><th>2P</th>
            <th>{{ t("2P · Lauf") }}</th><th>{{ t("2P · Pass") }}</th><th>{{ t("2P · Fang") }}</th>
            <th>Def. · Kick</th><th>Def. · INT / Fum.</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in conversionPlayers" :key="row.team + row.number"
            @click="emit('inspect', player(row.team, row.number), row.group)">
            <th scope="row">
              <button type="button" aria-haspopup="dialog">
                {{ player(row.team, row.number) }} <ChevronRight :size="17" />
              </button>
            </th>
            <td>{{ row.points }}</td><td>{{ attempts(row.pat, row.patAtt) }}</td><td>{{ attempts(row.two, row.twoAtt) }}</td>
            <td>{{ attempts(row.run, row.runAtt) }}</td><td>{{ attempts(row.pass, row.passAtt) }}</td>
            <td>{{ row.catches || "—" }}</td><td>{{ attempts(row.defKick, row.defKickAtt) }}</td>
            <td>{{ attempts(row.defTurnover, row.defTurnoverAtt) }}</td>
          </tr>
        </tbody>
      </table>
    </StatTableFrame>
  </section>
  <section v-if="kickers.length" class="report-section player-kicks">
    <StatTableFrame :title="t('Kicker & Punter')">
      <template #actions>
        <button v-if="missing.length" class="button light" type="button" aria-haspopup="dialog"
          @click="emit('inspect', t('Distanz offen'), missing)">
          {{ t("Distanz offen") }} · {{ missing.length }} <ChevronRight :size="17" />
        </button>
      </template>
      <table class="report-table">
        <thead>
          <tr>
            <th>{{ t("Spieler") }}</th><th>FG</th><th>{{ t("Längstes FG") }}</th>
            <th>PAT</th><th>Punts</th><th>{{ t("Punt-Yards") }}</th><th>Inside 20</th><th>KO</th><th>KO TB</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="k in kickers" :key="k.team + k.number" @click="emit('inspect', player(k.team, k.number), k.group)">
            <th scope="row"><button type="button" aria-haspopup="dialog">{{ player(k.team, k.number) }} <ChevronRight :size="17" /></button></th>
            <td>{{ attempts(k.fg, k.fgAtt) }}</td><td>{{ k.longest ?? "—" }}</td>
            <td>{{ attempts(k.pat, k.patAtt) }}</td><td>{{ k.punts }}</td><td>{{ k.puntYards ?? "—" }}</td>
            <td>{{ k.inside20 }}</td><td>{{ k.kickoffs }}</td><td>{{ k.touchbacks }}</td>
          </tr>
        </tbody>
      </table>
    </StatTableFrame>
  </section>
  <section class="report-section">
    <StatTableFrame :title="t('Returner')" :empty="returns.length ? undefined : t('Noch keine Returns erfasst.')">
      <template #actions>
        <button v-if="missingTouches.length" class="button light" type="button" aria-haspopup="dialog"
          @click="emit('inspect', t('Berührung offen'), missingTouches)">
          {{ t("Berührung offen") }} · {{ missingTouches.length }} <ChevronRight :size="17" />
        </button>
      </template>
      <table class="report-table">
        <thead><tr><th>{{ t("Spieler") }}</th><th>{{ t("Typ") }}</th><th>Ret</th><th>Yds</th><th>TD</th></tr></thead>
        <tbody>
          <tr v-for="r in returns" :key="[r.team, r.number, r.kind].join(':')" @click="emit('inspect', player(r.team, r.number), r.group)">
            <th scope="row"><button type="button" aria-haspopup="dialog">{{ player(r.team, r.number) }} <ChevronRight :size="17" /></button></th>
            <td>{{ returnLabels[r.kind] ?? r.kind }}</td><td>{{ r.attempts }}</td><td>{{ r.yards }}</td><td>{{ r.td }}</td>
          </tr>
        </tbody>
      </table>
    </StatTableFrame>
  </section>
  <section v-if="recovered.length" class="report-section player-recoveries">
    <StatTableFrame :title="t('Blocks & Ballsicherungen')">
      <table class="report-table">
        <thead>
          <tr>
            <th>{{ t("Spieler") }}</th><th>Blocks</th><th>Muffs</th>
            <th>{{ t("Muffs verloren") }}</th><th>{{ t("Kick gesichert") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in recovered" :key="r.team + r.number" @click="emit('inspect', player(r.team, r.number), r.group)">
            <th scope="row"><button type="button" aria-haspopup="dialog">{{ player(r.team, r.number) }} <ChevronRight :size="17" /></button></th>
            <td>{{ r.blocks }}</td><td>{{ r.muffs }}</td><td>{{ r.lost }}</td><td>{{ r.recoveries }}</td>
          </tr>
        </tbody>
      </table>
    </StatTableFrame>
  </section>
</template>

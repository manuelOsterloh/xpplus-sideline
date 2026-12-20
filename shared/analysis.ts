import { calledPlays, distanceBand, type DistanceBand } from "./tendencies";
import {
  defensiveCredits, filterHalf, firstDownCredit, individualYards, statisticalPlays, turnoverCredit,
  type Play, type Team,
} from "./game";
import { completedPass, creditFields, creditTeam } from "./play-details";
import { creditedReturns, distanceUnknown, insideTwenty, rushAfterBlock } from "./kicks";
import type { Category } from "./playbook";
import type { StoredPlayer } from "./storage";

export type AnalysisPeriod = "all" | "first" | "second" | "ot" | "Q1" | "Q2" | "Q3" | "Q4";
export type AnalysisView = "overview" | "calls" | "players" | "drives" | "special";
export type AnalysisSide = "offense" | "defense";

export function periodEvents(plays: Play[], period: AnalysisPeriod) {
  if (period === "first" || period === "second" || period === "ot" || period === "all")
    return filterHalf(plays, period);
  return plays.filter((p) => !p.before.overtime && p.before.quarter === Number(period.slice(1)));
}

const gainKinds = ["run", "sack", "kneel", "grounding", "wildsnap"];
const isRush = (p: Play) => gainKinds.includes(p.kind) || rushAfterBlock(p) != null;
const runner = (p: Play) => rushAfterBlock(p) != null ? p.recoveredBy || "" : p.player;
export function offensePlays(plays: Play[], team: Team) {
  return statisticalPlays(plays).filter((p) =>
    p.before.phase === "scrimmage" && p.before.possession === team &&
    (isRush(p) || p.kind === "pass" || p.kind === "spike"));
}

export function comparisonPlays(plays: Play[], team: Team) {
  const yards = offensePlays(plays, team);
  const fields = {
    yards,
    passYards: yards.filter((p) => p.kind === "pass" || p.kind === "spike"),
    rushYards: yards.filter(isRush),
    turnovers: plays.filter((p) => turnoverCredit(p, team)),
    firstDowns: [] as Play[], rushingFirstDowns: [] as Play[],
    passingFirstDowns: [] as Play[], penaltyFirstDowns: [] as Play[],
  };
  for (const play of plays) {
    const { total, rushing, passing, penalty } = firstDownCredit(play, team);
    if (total) fields.firstDowns.push(play);
    if (rushing) fields.rushingFirstDowns.push(play);
    if (passing) fields.passingFirstDowns.push(play);
    if (penalty) fields.penaltyFirstDowns.push(play);
  }
  return fields;
}

export function callBreakdown(
  plays: Play[], team: Team, category: Category | "coverageType",
  down: number, distance: "all" | DistanceBand, byCall = false,
) {
  const calls = new Map<string, Play[]>();
  const events = byCall ? calledPlays(plays, team) : offensePlays(plays, team);
  const rush = byCall ? (play: Play) => play.kind === "run" : isRush;
  for (const p of events) {
    if (down && p.before.down !== down) continue;
    if (distance !== "all" && distance !== distanceBand(p.before.distance)) continue;
    const name = p[category] || "Nicht erfasst";
    const group = calls.get(name) ?? [];
    group.push(p);
    calls.set(name, group);
  }
  return [...calls].map(([name, group]) => {
    const runs = group.filter(rush);
    const passes = group.filter((p) => !rush(p));
    const average = (list: Play[]) => list.length ? sumYards(list) / list.length : null;
    return {
      name, group,
      ypp: average(group), runYpp: average(runs), passYpp: average(passes),
      run: Math.round(runs.length / group.length * 100),
      success: successes(group),
    };
  }).sort((a, b) => b.group.length - a.group.length);
}
export function sumYards(plays: Play[]) {
  return plays.reduce((total, play) => total + (rushAfterBlock(play) ?? play.yards), 0);
}
export function successes(plays: Play[]) {
  return plays.filter((p) => p.success).length;
}
export function rate(made: number, attempts: number) {
  return attempts ? Math.round((made / attempts) * 100) : null;
}
export function passingDetails(plays: Play[]) {
  const passes = plays.filter(completedPass);
  const recorded = passes.filter((p) => typeof p.airYards === "number");
  const air = recorded.reduce((total, p) => total + p.airYards!, 0);
  return { completions: passes.length, recorded, air, yac: sumYards(recorded) - air };
}

// A jersey can belong to both clubs. Aggregate only the roles on this side of
// the ball, including a lateral recipient who never had an initial attempt.
function participants(roster: StoredPlayer[], team: Team, groups: Map<string, Play[]>) {
  const people = new Map(roster.filter((p) => p.team === team).map((p) => [p.number, p]));
  for (const number of groups.keys()) {
    if (!people.has(number)) people.set(number, { number, name: "", position: "", team });
  }
  return [...people.values()].map((player) => ({ ...player, group: groups.get(player.number) ?? [] }))
    .sort((a, b) => b.group.length - a.group.length || Number(a.number) - Number(b.number));
}
function credit(groups: Map<string, Play[]>, number: string, play: Play) {
  const group = groups.get(number) ?? [];
  if (group.at(-1) !== play) group.push(play);
  groups.set(number, group);
}

export function offenseBox(plays: Play[], roster: StoredPlayer[], team: Team) {
  const groups = new Map<string, Play[]>();
  for (const p of offensePlays(plays, team)) {
    // Older team-only kneels, spikes, grounding and wild snaps stay in team totals.
    if (!["pass", "run", "sack"].includes(p.kind) && rushAfterBlock(p) == null) continue;
    credit(groups, runner(p), p);
    if (p.kind === "pass" && !p.throwaway && (p.target || completedPass(p))) credit(groups, p.target, p);
    for (const lateral of p.laterals ?? []) credit(groups, lateral.player, p);
    if (p.keptFumble?.kind === "teammate") credit(groups, p.recoveredBy || "", p);
  }
  return participants(roster, team, groups).map((player) => {
    const { number, group } = player;
    const runs = group.filter(isRush);
    const passes = group.filter((p) => p.kind === "pass" && p.player === number);
    const complete = passes.filter(completedPass);
    const catches = group.filter(completedPass);
    const scored = (p: Play) => p.touchdown && !p.returns?.length && (!p.scoringTeam || p.scoringTeam === team);
    const finisher = (p: Play) => p.keptFumble?.kind === "teammate"
      ? p.recoveredBy || "" : p.laterals?.at(-1)?.player ?? (p.kind === "pass" ? p.target : runner(p));
    return {
      ...player,
      attempts: passes.length,
      completions: complete.length,
      passYards: sumYards(complete),
      passTD: complete.filter(scored).length,
      intercepted: passes.filter((p) => p.result === "interception").length,
      rushAtt: runs.filter((p) => runner(p) === number).length,
      rushYards: runs.reduce((n, p) => n + individualYards(p, number), 0),
      rushTD: runs.filter((p) => scored(p) && finisher(p) === number).length,
      targets: group.filter((p) => p.kind === "pass" && !p.throwaway && p.target === number).length,
      receptions: catches.filter((p) => p.target === number).length,
      recYards: catches.reduce((n, p) => n + individualYards(p, number), 0),
      recTD: catches.filter((p) => scored(p) && finisher(p) === number).length,
    };
  });
}

export function kickingBox(plays: Play[], team: Team) {
  const groups = new Map<string, Play[]>();
  for (const p of statisticalPlays(plays)) {
    if (p.before.possession !== team || !["fieldgoal", "pat", "punt", "kickoff"].includes(p.kind)) continue;
    if (p.teamKick || p.kind === "punt" && p.puntTeam) continue;
    credit(groups, p.player, p);
  }
  return [...groups].map(([number, group]) => {
    const attempts = group.filter((p) => p.kind === "fieldgoal");
    const made = attempts.filter((p) => p.result === "good");
    const pats = group.filter((p) => p.kind === "pat");
    const punts = group.filter((p) => p.kind === "punt");
    const kickoffs = group.filter((p) => p.kind === "kickoff");
    return {
      team, number, group,
      fg: made.length, fgAtt: attempts.length,
      longest: made.length && !made.some(distanceUnknown)
        ? made.reduce((n, p) => Math.max(n, p.yards), 0) : null,
      pat: pats.filter((p) => p.result === "good").length, patAtt: pats.length,
      punts: punts.length, puntYards: punts.some(distanceUnknown) ? null : sumYards(punts),
      inside20: punts.filter(insideTwenty).length,
      kickoffs: kickoffs.length, touchbacks: kickoffs.filter((p) => p.result === "touchback").length,
    };
  });
}
export function defenseBox(plays: Play[], roster: StoredPlayer[], team: Team) {
  const groups = new Map<string, Play[]>();
  for (const p of statisticalPlays(plays)) {
    if (p.before.possession === team || p.before.phase === "try") continue;
    for (const key of creditFields(p)) {
      if (key === "muffedBy" || (key === "recoveredBy" && p.result !== "fumble")) continue;
      const number = p[key];
      if (number) credit(groups, number, p);
    }
  }
  return participants(roster, team, groups).map((player) => ({
    ...player, ...defensiveCredits(player.group, team, player.number),
  }));
}

/** Kick recoveries are separate from recoveries of a scrimmage fumble. */
export function recoveryBox(plays: Play[], team: Team) {
  const groups = new Map<string, Play[]>();
  for (const p of statisticalPlays(plays)) {
    if (p.kind === "pat" && p.blockedBy && p.before.possession !== team) {
      credit(groups, p.blockedBy, p);
      continue;
    }
    if (!["kickoff", "punt", "fieldgoal"].includes(p.kind) ||
      !["blocked", "muff", "onside"].includes(p.result)) continue;
    for (const key of ["muffedBy", "blockedBy", "recoveredBy"] as const) {
      const number = p[key];
      if (number && creditTeam(p, p.before.possession, key) === team) credit(groups, number, p);
    }
  }
  return [...groups].map(([number, group]) => {
    const muffs = group.filter((p) => p.before.possession !== team && p.muffedBy === number);
    return {
      team, number, group, muffs: muffs.length,
      lost: muffs.filter((p) => p.recoveryTeam === p.before.possession).length,
      blocks: group.filter((p) => p.before.possession !== team && p.blockedBy === number).length,
      recoveries: group.filter((p) => p.recoveredBy === number &&
        creditTeam(p, p.before.possession, "recoveredBy") === team).length,
    };
  });
}
export function returnBox(plays: Play[]) {
  const rows = new Map<string, {
    team: Team; number: string; kind: string; yards: number;
    attempts: number; td: number; group: Play[];
  }>();
  for (const p of statisticalPlays(plays)) {
    if (p.before.phase === "try") continue;
    let kind = "";
    for (const leg of creditedReturns(p)) {
      if (leg.type !== "lateral") kind = leg.type;
      const key = [leg.team, leg.player, kind].join(":");
      const row = rows.get(key) ?? {
        team: leg.team, number: leg.player, kind, yards: 0, attempts: 0, td: 0, group: [] as Play[],
      };
      row.yards += leg.to - leg.from;
      if (leg.type !== "lateral") row.attempts++;
      if (leg.to === 100 && !leg.fumbled && p.touchdown && p.scoringTeam === leg.team) row.td++;
      if (row.group.at(-1) !== p) row.group.push(p);
      rows.set(key, row);
    }
  }
  return [...rows.values()];
}

import { rushAfterBlock } from "./kicks";
import {
  other, possessionPlays, timeRecorded, type Play, type State, type Team,
} from "./game";
import type { AnalysisPeriod } from "./analysis";

type Score = Record<Team, number>;

export interface ScoringPeriod extends Score {
  label: string;
  started: boolean;
  scoring: Play[];
}

// Only attribute points to a period when they are backed by a play. Scoreboard
// edits and an imported initial score are shown separately in the full game.
export function scoringSummary(plays: Play[], current: State | undefined, period: AnalysisPeriod = "all") {
  const logged: Score = { home: 0, away: 0 };
  const last = plays.at(-1);
  const state = current ?? (last?.autoYardsPending ? last.before : last?.after);
  const latest = plays.reduce((n, play) => Math.max(n, play.before.quarter), state?.quarter ?? 1);
  const periods = new Map<number, ScoringPeriod>();
  const scoring: Play[] = [];
  function column(quarter: number) {
    let entry = periods.get(quarter);
    if (!entry) {
      entry = {
        label: quarter <= 4 ? "Q" + quarter : "OT" + (quarter - 4),
        started: quarter <= latest, home: 0, away: 0, scoring: [],
      };
      periods.set(quarter, entry);
    }
    return entry;
  }
  for (let quarter = 1; quarter <= Math.max(latest, 4); quarter++) column(quarter);
  for (const play of plays) {
    if (play.autoYardsPending) continue;
    const home = play.after.home - play.before.home;
    const away = play.after.away - play.before.away;
    if (!home && !away) continue;
    const entry = column(play.before.quarter);
    entry.home += home;
    entry.away += away;
    entry.scoring.push(play);
  }
  const columns = [...periods.values()].filter(({ label }) =>
    period === "all" || period === label ||
    (period === "first" && ["Q1", "Q2"].includes(label)) ||
    (period === "second" && ["Q3", "Q4"].includes(label)) ||
    (period === "ot" && label.startsWith("OT")));
  for (const entry of columns) {
    logged.home += entry.home;
    logged.away += entry.away;
    scoring.push(...entry.scoring);
  }
  const total = period === "all" && state ? { home: state.home, away: state.away } : logged;
  const adjustment = { home: total.home - logged.home, away: total.away - logged.away };
  return { columns, scoring, total, adjustment };
}

type Series = { team: Team; number: number; sourceDrive: number; group: Play[] };

/** NCAA Statisticians' Manual, Basic Interpretations 10. */
function kickoffFoul(play: Play) {
  return play.kind === "kickoff" && play.result === "touchback" &&
    play.after.phase === "scrimmage" && play.after.possession === other(play.before.possession) &&
    play.penalties?.some((penalty) => penalty.timing === "dead" &&
      penalty.status === "accepted" && penalty.team === play.before.possession && penalty.spot !== "kickoff");
}

function countsInDrive(play: Play) {
  if (play.kind === "kickoff") return !!kickoffFoul(play);
  const { before, after } = play;
  if (before.phase !== "scrimmage") return false;
  const penalized = play.kind === "penalty" || play.penalties?.some((p) => p.status === "accepted");
  if (penalized && after.drive === before.drive && after.phase === "scrimmage" && after.ball !== before.ball)
    return after.down !== before.down;
  return play.countsStats !== false;
}

function finishLabel(last: Play, team: Team, current?: State) {
  if (last.touchdown) return (last.scoringTeam ?? team) === team ? "Touchdown" : "Return-TD";
  if (last.safety) return "Safety";
  if (last.before.phase === "try") {
    if (last.after[team] > last.before[team]) return "2-Point · Good";
    if (last.after[other(team)] > last.before[other(team)]) return "2-Point · Defense";
    return "2-Point · Miss";
  }
  if (last.countsStats !== false) {
    if (last.kind === "fieldgoal" && last.result === "good") return "Field Goal";
    if (last.result === "interception") return "Interception";
    if (last.result === "fumble" || last.result === "fumble-touchback") return "Fumble · lost";
    if (rushAfterBlock(last) != null && last.before.down === 4 && last.after.drive !== last.before.drive)
      return "Turnover on Downs";
    if (last.kind === "punt" && last.before.drive !== last.after.drive) return "Punt";
    if (last.kind === "fieldgoal" && (last.before.drive !== last.after.drive || last.after.ended))
      return "Field Goal verfehlt";
  }
  if (last.before.down === 4 && last.after.drive !== last.before.drive && last.kind !== "kickoff")
    return "Turnover on Downs";
  if (last.after.ended || current?.ended) return "Spielende";
  if (current?.drive === last.after.drive && current.possession === team && current.phase === "scrimmage")
    return "Läuft";
  if (last.before.quarter === 2) return "Halbzeit";
  if (last.before.quarter === 4) return "Ende Q4";
  return "Ballwechsel";
}

function summarize(series: Series, current?: State) {
  const { group, team } = series;
  const first = group[0]!;
  const last = group.at(-1)!;
  const timed = possessionPlays(group, team).filter((play) => play.kind !== "kickoff");
  const seconds = timed.length && timed.every(timeRecorded)
    ? timed.reduce((n, play) => n + play.elapsed, 0) : null;
  const shootout = first.before.phase === "try";
  const start = first.kind === "kickoff" ? (first.before.freeKick ? 20 : 25) : first.before.ball;
  // Follow the offense to its last line, not through the ensuing kick or return.
  let end = last.after.ball;
  if (shootout) end = start;
  else if (last.touchdown && (last.scoringTeam ?? team) === team) end = 100;
  else if (last.safety && last.scoringTeam !== team && !last.returns?.length) end = 0;
  else if (last.kind !== "kickoff" && (last.after.drive !== last.before.drive ||
    last.before.possession !== last.after.possession || last.after.phase === "kickoff" || last.turnover)) {
    end = last.before.ball;
    if (last.countsStats !== false && rushAfterBlock(last) != null) end = last.returnSpot;
    else if (last.countsStats !== false && !["punt", "fieldgoal"].includes(last.kind)) end += last.yards;
  }
  end = Math.max(0, Math.min(100, end));
  const result = finishLabel(last, team, current);
  return {
    ...series, first, last, start, end, result, shootout,
    plays: group.filter(countsInDrive).length,
    yards: end - start,
    seconds, estimated: seconds !== null && timed.some((play) => play.timeEstimated),
    scored: group.some((p) => p.after[team] > p.before[team]),
  };
}

export type Drive = ReturnType<typeof summarize>;

// The persisted drive counter is a possession identifier. The opening kick,
// return scores and manual edits can change it without a scrimmage series.
// Number the series that actually appear, including those from older games.
function recordedDrives(plays: Play[]) {
  const list: Series[] = [];
  let active: Series | undefined;
  for (const play of plays) {
    if (play.autoYardsPending) continue;
    // The try after a touchdown is not a snap in the scoring drive. In OT3+
    // each two-point attempt is a separate series, displayed without yardage.
    if (play.before.phase === "try" && (play.before.overtime?.round ?? 0) < 3) {
      active = undefined;
      continue;
    }
    if (play.before.phase === "kickoff") {
      active = undefined;
      if (!kickoffFoul(play)) continue;
    }
    const position = play.kind === "kickoff" ? play.after : play.before;
    if (!active || active.sourceDrive !== position.drive || active.team !== position.possession) {
      active = { number: list.length + 1, sourceDrive: position.drive, team: position.possession, group: [] };
      list.push(active);
    }
    active.group.push(play);
  }
  return list;
}

export function gameDrives(plays: Play[], state?: State) {
  const list = recordedDrives(plays);
  const last = plays.at(-1);
  const current = state ?? (last?.autoYardsPending ? last.before : last?.after);
  return list.map((series, index) => summarize(series, index === list.length - 1 ? current : undefined));
}

/** Only calculate stats for the series currently at the line. */
export function driveStatus(plays: Play[], state: State) {
  const list = recordedDrives(plays);
  const last = list.at(-1);
  const current = !state.ended && state.phase === "scrimmage" &&
    last?.sourceDrive === state.drive && last.team === state.possession
    ? summarize(last, state) : undefined;
  return { current, number: current?.number ?? list.length + 1 };
}

export function liveDrive(plays: Play[], state: State) {
  return driveStatus(plays, state).current;
}

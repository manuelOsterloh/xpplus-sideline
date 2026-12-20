import { other, type Play, type State, type Team } from "./game";

export interface ReplayChallenge {
  team: Team;
  outcome: "won" | "lost" | "not-reviewable";
}

export interface GameAdjustment {
  before: State;
  after: State;
  at: string;
  playCount?: number;
  timeoutTeam?: Team;
  challenge?: ReplayChallenge;
}

export type LogEntry =
  | { type: "play"; id: string; play: Play }
  | {
      type: "timeout";
      id: string;
      team: Team;
      before: State;
      remaining: number;
    }
  | {
      type: "challenge";
      id: string;
      team: Team;
      before: State;
      outcome: ReplayChallenge["outcome"];
      remaining: number;
    };

function legacyTimeout({ before, after }: GameAdjustment) {
  const { timeouts: previous, ...oldSituation } = before;
  const { timeouts: next, ...newSituation } = after;
  if (!next || JSON.stringify(oldSituation) !== JSON.stringify(newSituation))
    return;
  return (["home", "away"] as const).find(
    (team) =>
      next[team] === (previous?.[team] ?? 3) - 1 &&
      next[other(team)] === (previous?.[other(team)] ?? 3),
  );
}

function legacyPosition(
  plays: Play[],
  adjustment: GameAdjustment,
  team: Team,
  from: number,
) {
  // Before play counts were stored, the first snap using the new timeout total marked its position.
  const before = adjustment.before;
  const remaining = adjustment.after.timeouts![team];
  const next = plays.findIndex(({ before: snap }, index) => {
    if (index < from) return false;
    if (snap.quarter !== before.quarter) return snap.quarter > before.quarter;
    if (snap.clock !== before.clock) return snap.clock < before.clock;
    return (
      snap.drive >= before.drive && (snap.timeouts?.[team] ?? 3) <= remaining
    );
  });
  return next < 0 ? plays.length : next;
}

// Old saves contain the states on either side of a control but no snap count.
export function locateAdjustments(
  plays: Play[],
  adjustments: GameAdjustment[],
) {
  let from = 0;
  let previous: GameAdjustment | undefined;
  return adjustments.map((adjustment) => {
    let position = adjustment.playCount;
    const team =
      adjustment.timeoutTeam ??
      (position === undefined ? legacyTimeout(adjustment) : undefined);
    if (position === undefined) {
      const before = JSON.stringify(adjustment.before);
      const after = JSON.stringify(adjustment.after);
      if (
        previous?.playCount !== undefined &&
        before === JSON.stringify(previous.after)
      ) {
        position = previous.playCount;
      } else {
        for (let n = from; n <= plays.length; n++) {
          if (
            (n > 0 && before === JSON.stringify(plays[n - 1]!.after)) ||
            (n < plays.length && after === JSON.stringify(plays[n]!.before))
          ) {
            position = n;
            break;
          }
        }
      }
      if (position === undefined && team)
        position = legacyPosition(plays, adjustment, team, from);
    }
    if (position !== undefined) from = position;
    previous =
      position === undefined
        ? adjustment
        : {
            ...adjustment,
            playCount: position,
            ...(team ? { timeoutTeam: team } : {}),
          };
    return previous;
  });
}

export function playLog(
  plays: Play[],
  adjustments: GameAdjustment[],
): LogEntry[] {
  const controls = new Map<number, LogEntry[]>();
  for (const [index, adjustment] of locateAdjustments(
    plays,
    adjustments,
  ).entries()) {
    const challenge = adjustment.challenge;
    const team = challenge?.team ?? adjustment.timeoutTeam;
    const position = adjustment.playCount;
    if (!team || position === undefined) continue;
    const entries = controls.get(position) ?? [];
    // A lost challenge charges a timeout but is still a single log entry.
    entries.push({
      ...(challenge
        ? { type: "challenge" as const, outcome: challenge.outcome, id: `challenge-${index}` }
        : { type: "timeout" as const, id: `timeout-${index}` }),
      team,
      before: adjustment.before,
      remaining: adjustment.after.timeouts?.[team] ?? 3,
    });
    controls.set(position, entries);
  }
  const log: LogEntry[] = [...(controls.get(0) ?? [])];
  for (const [index, play] of plays.entries()) {
    log.push(
      { type: "play", id: play.id, play },
      ...(controls.get(index + 1) ?? []),
    );
  }
  return log.reverse();
}

export function filterPlayLog(entries: LogEntry[], filter: string) {
  return entries.filter((entry) => {
    if (filter === "all") return true;
    if (entry.type === "timeout")
      return filter === entry.team || filter === "timeouts";
    if (entry.type === "challenge")
      return filter === entry.team || filter === "challenges" ||
        (filter === "timeouts" && entry.outcome !== "won");
    const p = entry.play;
    if (filter === "scoring")
      return p.before.home !== p.after.home || p.before.away !== p.after.away;
    return filter === p.before.possession;
  });
}

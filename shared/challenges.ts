import { other, type Play, type State, type Team } from "./game";
import type { GameAdjustment, ReplayChallenge } from "./play-log";
import { record, team } from "./validation";

export const challengeLabels: Record<ReplayChallenge["outcome"], string> = {
  won: "Gewonnen",
  lost: "Verloren",
  "not-reviewable": "Nicht prüfbar",
};

// NCAA 12-5-1-b (2026). The allowance spans the game, including overtime.
// A request concerning a non-reviewable play costs only a timeout.
export function challengeCount(adjustments: GameAdjustment[], side: Team) {
  let used = 0;
  let won = 0;
  for (const { challenge } of adjustments) {
    if (challenge?.team !== side || challenge.outcome === "not-reviewable") continue;
    if (challenge.outcome === "won") won++;
    used++;
  }
  const limit = won > 0 ? 3 : 2;
  return { used, won, limit, remaining: limit - used };
}

export function challengeOptions(
  plays: Play[], adjustments: GameAdjustment[], state: State, season: string,
) {
  const last = plays.at(-1);
  if (!last || last.autoYardsPending || Number(season) < 2026 || state.ended ||
    last.before.quarter !== state.quarter ||
    adjustments.some((a) => a.challenge && a.playCount === plays.length)) return;
  return {
    home: challengeCount(adjustments, "home").remaining,
    away: challengeCount(adjustments, "away").remaining,
  };
}

export function validChallenges(adjustments: GameAdjustment[]) {
  const positions = new Set<number>();
  const completed: GameAdjustment[] = [];
  for (const entry of adjustments) {
    const { challenge, before, after, playCount, timeoutTeam } = entry;
    if (challenge === undefined) continue;
    if (!record(challenge) || !team(challenge.team) ||
      typeof challenge.outcome !== "string" || !Object.hasOwn(challengeLabels, challenge.outcome) ||
      !playCount || positions.has(playCount)) return false;
    const side = challenge.team;
    const charged = challenge.outcome !== "won";
    const available = before.timeouts?.[side] ?? 3;
    if (available < 1 || timeoutTeam !== (charged ? side : undefined) ||
      (after.timeouts?.[side] ?? 3) !== available - Number(charged) ||
      (after.timeouts?.[other(side)] ?? 3) !== (before.timeouts?.[other(side)] ?? 3) ||
      challengeCount(completed, side).remaining < 1) return false;
    positions.add(playCount);
    if (challenge.outcome !== "not-reviewable") completed.push(entry);
  }
  return true;
}

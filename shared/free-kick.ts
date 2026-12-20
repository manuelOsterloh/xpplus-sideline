import type { Penalty, PlayInput, State } from "./game";

// Rule 6-2-1. The receiving team's coordinate runs from its own goal.
// "spot" is also how older matches stored an explicitly ruled position.
export const kickOutOptions = ["line", "plus", "rekick", "spot"] as const;
export type KickOut = typeof kickOutOptions[number];

export function kickOutLine(state: State) {
  return 100 - state.ball - 30;
}

export function selectKickOut(play: PlayInput, state: State) {
  if (play.kind === "kickoff" && play.result === "out")
    play.kickOut = kickOutLine(state) > 0 ? "line" : "spot";
}

/** Section 8, Article 1, A.R. 4. No statistical penalty on the 30-yard
 * election. Put the live foul through the regular penalty adjudicator on the
 * two five-yard elections. Replays always recompute it from the new situation. */
export function resolveKickOut(play: PlayInput, state: State) {
  const option = play.kickOut;
  if (option === undefined) return;
  if (play.kind !== "kickoff" || play.result !== "out" || !kickOutOptions.includes(option))
    throw new Error("Entscheidung beim Kickoff ins Aus prüfen.");
  if (option === "line") play.returnSpot = kickOutLine(state);
  if (option !== "plus" && option !== "rekick") return;

  const repeat = option === "rekick";
  const penalty: Penalty = {
    generated: "kick-out",
    name: "Free Kick Out of Bounds",
    team: state.possession,
    status: "accepted",
    timing: "live",
    spot: repeat ? "previous" : "end",
    foulSpot: repeat ? state.ball : play.returnSpot,
    yards: 5,
    halfDistance: (repeat ? state.ball : 100 - play.returnSpot) < 10,
    mode: repeat ? "repeat" : "next",
    keepStats: !repeat,
    safety: false,
  };
  play.penalties = [...(play.penalties ?? []).filter(f => f.generated !== "kick-out"), penalty];
}

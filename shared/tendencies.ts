import { statisticalPlays, type Play, type State, type Team } from "./game";

export const distanceBands = {
  short: "1–3",
  medium: "4–6",
  long: "7+",
} as const;
export type DistanceBand = keyof typeof distanceBands;
export function distanceBand(yards: number): DistanceBand {
  return yards <= 3 ? "short" : yards <= 6 ? "medium" : "long";
}
export type TendencyScope = "situation" | "down" | "all";

/** Coaching view only. Sacks and intentional grounding are passing plays here.
 * Official rushing and passing totals remain independent of this split. */
export function calledPlays(plays: Play[], team: Team) {
  return statisticalPlays(plays).filter((play) =>
    play.before.possession === team && play.before.phase === "scrimmage" &&
    ["run", "pass", "sack", "grounding"].includes(play.kind));
}

function sameDistance(a: State, b: State) {
  if (a.goalToGo || b.goalToGo) return !!a.goalToGo && !!b.goalToGo;
  return distanceBand(a.distance) === distanceBand(b.distance);
}

export function tendencies(plays: Play[], state: State, scope: TendencyScope, formation = "") {
  const available = calledPlays(plays, state.possession);
  const group = available.filter(({ before, formation: name }) => {
    if (formation && formation !== name) return false;
    if (scope === "all") return true;
    return state.down === before.down && (scope === "down" || sameDistance(state, before));
  });
  const runs = group.filter((play) => play.kind === "run");
  const passes = group.filter((play) => play.kind !== "run");
  const runShare = group.length ? Math.round(runs.length * 100 / group.length) : null;
  return {
    available: available.length, count: group.length, runs, passes,
    runShare, passShare: runShare === null ? null : 100 - runShare,
    sacks: passes.filter((p) => p.kind === "sack").length,
    grounding: passes.filter((p) => p.kind === "grounding").length,
  };
}

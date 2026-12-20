import type { PlayInput, ReturnLeg, Team } from "./game";

/** NCAA 8-5-1 exception. The original momentum and the ball remaining in
 * the end zone are decisions by the officials, never inferred from yardage. */
export function endZoneOption(leg: ReturnLeg, previous?: ReturnLeg): ReturnLeg["endZone"] {
  if (leg.fumbled || leg.type === "lateral" || (previous && leg.team === previous.team)) return;
  if (leg.from === 0 && leg.type === "interception" && !previous) return "touchback";
  if (leg.from > 0 && leg.from < 5) return "momentum";
}

export function validEndZone(leg: ReturnLeg, previous?: ReturnLeg) {
  return leg.endZone === undefined || (leg.to === 0 && leg.endZone === endZoneOption(leg, previous));
}

export function returnEnd(leg: ReturnLeg) {
  if (leg.endZone === "momentum") return leg.from;
  if (leg.endZone === "touchback") return 20;
  return leg.to;
}

export function interceptionTouchback(p: PlayInput, offense: Team) {
  if (p.result !== "interception") return;
  if (p.returns?.length) {
    if (p.returns.length === 1 && p.returns[0]!.endZone === "touchback") p.returns = [];
    return;
  }
  p.returns = [{
    team: offense === "home" ? "away" : "home", type: "interception",
    from: 0, to: 0, player: p.interceptor, fumbled: false, endZone: "touchback",
  }];
}

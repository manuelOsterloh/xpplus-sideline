import type { State, Team } from "./game";

// Coordinates in the game engine always start at the offense's own goal.
// Only the view changes. Each half and each overtime has its own end choice.
export type FieldDirection = "fixed" | "left" | "right";
type Situation = Pick<State, "quarter" | "possession" | "overtime">;
interface FieldAnchor {
  game: string;
  period: number;
  possession: Team;
  left: boolean;
}
export function readFieldAnchor(raw: string | null): FieldAnchor | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    if (typeof value?.game === "string" && Number.isInteger(value.period) && value.period > 0 &&
      (value.possession === "home" || value.possession === "away") && typeof value.left === "boolean")
      return value;
  } catch { /* The display preference is optional. */ }
  return null;
}
export function fieldAnchor(game: string, state: Situation, direction: FieldDirection): FieldAnchor | null {
  if (!game || direction === "fixed") return null;
  return { game, period: state.quarter, possession: state.possession, left: direction === "left" };
}

export function fieldDirection(game: string, state: Situation, anchor: FieldAnchor | null): FieldDirection {
  if (!anchor || anchor.game !== game) return "fixed";
  // OT uses one end for BOTH series. A new round has a new choice.
  if (state.overtime) {
    if (anchor.period !== state.quarter) return "fixed";
    return anchor.left ? "left" : "right";
  }
  if (Math.ceil(state.quarter / 2) !== Math.ceil(anchor.period / 2)) return "fixed";
  const changeEnds = state.quarter !== anchor.period;
  const changeTeam = state.possession !== anchor.possession;
  const left = changeEnds !== changeTeam ? !anchor.left : anchor.left;
  return left ? "left" : "right";
}

export function fieldX(yards: number, left: boolean) {
  return left ? 100 - yards : yards;
}
export function hashPosition(hash: State["hash"], left: boolean) {
  if (!hash || hash === "middle") return "50%";
  return (hash === "left") !== left ? "37.5%" : "62.5%";
}

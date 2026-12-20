import { returnEnd } from "./end-zone";
import type { Play, PlayInput, ReturnLeg, State, Team } from "./game";

// New blocked kicks have an explicit recovery. Older saved blocks can contain
// the generic default returnSpot of 25, which cannot support these inferences.
export function selectBlock(play: PlayInput, state: State) {
  if (play.kind !== "punt" && play.kind !== "fieldgoal") return;
  play.recoveryTeam = state.possession === "home" ? "away" : "home";
  play.blockType = "opponent";
  play.returnSpot = 100 - state.ball;
  if (play.kind === "punt") {
    play.measurePunt = true;
    play.yards = 0;
  }
}

// All block distances are signed relative to the kicking team's original LOS.
// An advance after recovery is distinct from the loose ball's travel.
export function blockDistance(state: State, play: PlayInput) {
  if (play.result !== "blocked" || !play.blockType ||
    !(play.kind === "punt" || play.kind === "fieldgoal")) return;
  const recovery = play.recoveryTeam === state.possession
    ? play.blockRunFrom ?? play.returnSpot
    : 100 - (play.returns?.[0]?.from ?? play.returnSpot);
  return recovery - state.ball;
}

export function rushAfterBlock(play: PlayInput) {
  return play.result === "blocked" && play.blockType && play.blockRunFrom != null
    ? play.returnSpot - play.blockRunFrom : undefined;
}

// NCAA Football Statistics Manual, Section 7, Art. 1. This statistical fumble
// does not represent an extra possession or a different result on the field.
export function blockFumble(play: Play) {
  return play.kind === "punt" && play.blockType === "opponent" &&
    play.recoveryTeam === play.before.possession && play.before.down !== 4 &&
    (blockDistance(play.before, play) ?? 0) < 0;
}

// NCAA Football Statistics Manual, Section 6. Only infer a punt if we know
// exactly where the kick ended. An ordinary return's end spot is insufficient.
function puntEnd(play: PlayInput): number | undefined {
  if (play.kind !== "punt") return;
  let received: number | undefined;
  if (play.result === "touchback") received = 0;
  if (play.result === "muff") received = play.muffSpot;
  if (play.result === "faircatch") received = play.fairCatchSpot ?? play.returnSpot;
  if (play.result === "downed" || play.result === "out") received = play.returnSpot;
  if (play.result === "normal" && play.returns?.[0]?.type === "punt") received = play.returns[0].from;
  if (received === undefined || !Number.isInteger(received) || received < 0 || received > 100) return;
  return received;
}

export function measuredPunt(state: State, play: PlayInput): number | undefined {
  if (play.kind === "punt") {
    const distance = blockDistance(state, play);
    if (distance != null) return play.blockType === "teammate" ? distance : Math.max(0, distance);
  }
  const received = puntEnd(play);
  if (received !== undefined) return 100 - state.ball - received;
}

// The statistical end of a return is before the enforcement of a subsequent
// foul. A recovery and a second runback are not part of a punt return.
export function insideTwenty(play: Play) {
  if (play.kind !== "punt" || play.result === "touchback") return false;
  if (play.result === "muff") {
    const recoveredByKickers = play.recoveryTeam === play.before.possession;
    const end = recoveredByKickers ? 100 - play.returnSpot : play.returnSpot;
    return end < 20 && (end > 0 || recoveredByKickers && play.touchdown);
  }
  let end: number | undefined;
  for (const leg of play.returns ?? []) {
    if (leg.type !== "punt" && leg.type !== "lateral") break;
    end = returnEnd(leg);
  }
  if (end === undefined) {
    if (play.result === "normal") end = play.returnSpot;
    else if (play.result === "blocked") {
      const distance = blockDistance(play.before, play);
      if (distance == null || distance <= 0) return false;
      end = 100 - play.before.ball - distance;
    } else if (distanceUnknown(play)) return false;
    else end = 100 - play.before.ball - play.yards;
  }
  return end > 0 && end < 20;
}

// The holder's position is a suggestion only. The scorer chooses the actual
// spot or enters the measured distance. Never infer it from the line alone.
export function fieldGoalOptions(state: State) {
  return [7, 8, 9].filter((depth) => depth <= state.ball)
    .map((depth) => ({ depth, yards: 110 - state.ball + depth }));
}

export function initialReturnSpot(state: State, play: PlayInput) {
  if (play.result === "blocked" && play.blockType) return play.returns?.[0]?.from ?? play.returnSpot;
  if (play.kind === "punt" && play.measurePunt && play.creditedYards == null) {
    const spot = puntEnd(play);
    if (spot !== undefined) return Math.min(99, spot);
  }
  if ((play.kind === "punt" && play.yards !== 0) || play.result === "fumble")
    return Math.max(0, Math.min(99, 100 - state.ball - play.yards));
  return 0;
}

export function addReturn(play: PlayInput, state: State, type: ReturnLeg["type"]) {
  const list = (play.returns ||= []);
  const last = list.at(-1);
  const team = last ? last.fumbled ? (last.team === "home" ? "away" : "home") : last.team
    : state.possession === "home" ? "away" : "home";
  const from = last ? (team === last.team ? last.to : 100 - last.to) : initialReturnSpot(state, play);
  const player = !last && type === "interception" ? play.interceptor
    : !last && (type === "fumble" || play.result === "blocked") ? play.recoveredBy : "";
  const to = last ? from : play.result === "blocked" || play.kickSpotOverride || type === "punt" || type === "kickoff"
    ? play.returnSpot : Math.max(1, from);
  list.push({ team, from, to, player, type: last ? last.fumbled ? "fumble" : "lateral" : type, fumbled: false });
}

export function changeReturner(play: PlayInput, index: number, number: string) {
  const leg = play.returns?.[index];
  if (!leg) return;
  if (index === 0 && leg.type === "interception" && (!play.interceptor || play.interceptor === leg.player))
    play.interceptor = number;
  if (index === 0 && (leg.type === "fumble" || play.result === "blocked") && (!play.recoveredBy || play.recoveredBy === leg.player))
    play.recoveredBy = number;
  leg.player = number;
}

export function distanceUnknown(play: PlayInput) {
  if (play.yards !== 0 || (play.kind === "punt" && play.result === "blocked")) return false;
  return play.kind === "fieldgoal" || (play.kind === "punt" &&
    !(play.measurePunt && puntEnd(play) !== undefined));
}

export function recoveryOwner(play: PlayInput, kicking: Team): Team {
  return play.recoveryTeam ?? (kicking === "home" ? "away" : "home");
}

// The recovery spot follows the team in possession. A change of owner must
// preserve the physical yard line and clear credits from the previous team.
export function setRecoveryOwner(play: PlayInput, kicking: Team, owner: Team) {
  const change = recoveryOwner(play, kicking) !== owner;
  play.recoveryTeam = owner;
  if (!change) return;
  play.recoveredBy = "";
  const spot = play.blockRunFrom ?? play.returns?.[0]?.from ?? play.returnSpot;
  play.returns = [];
  play.blockRunFrom = undefined;
  play.returnSpot = Math.max(1, Math.min(99, 100 - spot));
}

export function selectMuff(play: PlayInput, state: State, catchSpot?: number) {
  play.recoveryTeam = state.possession;
  // Do not infer the first touch from where the loose ball ends up.
  play.muffSpot = catchSpot;
  play.returnSpot = Math.max(1, Math.min(99,
    catchSpot == null ? state.ball + Math.max(1, play.yards) : 100 - catchSpot));
}

function creditedLegs(legs: ReturnLeg[]) {
  // A teammate completing the same runback has no second return attempt.
  // Keep the original fumble and recovery in the play log.
  const segments = legs.map((leg, index): ReturnLeg => {
    const previous = legs[index - 1];
    if (leg.type === "fumble" && previous?.fumbled && previous.team === leg.team)
      return { ...leg, type: "lateral" };
    if (leg.type === "interception" && leg.endZone) return { ...leg, to: leg.from };
    return leg;
  });
  const last = segments.at(-1);
  // Momentum ends a kick or a recovery at the catch, without an attempt.
  return last?.endZone && last.type !== "interception" ? segments.slice(0, -1) : segments;
}

/** The return is credited from first touch, not the recovery. This is a
 * statistical segment only. The official recovery still determines the next
 * possession (NCAA Football Statistics Manual, Section 8, Articles 2–3). */
export function creditedReturns(play: Play): ReturnLeg[] {
  if (play.result === "blocked" && play.blockType === "opponent" &&
    (play.kind === "punt" || play.kind === "fieldgoal")) {
    const distance = blockDistance(play.before, play) ?? 0;
    const kickersRecovered = play.recoveryTeam === play.before.possession;
    // Sections 7 and 10. Assign the loose-ball segment to the blocker. An
    // ensuing run is part of the same return, even with a different runner.
    if (distance < 0 && (play.kind === "punt" || !kickersRecovered)) {
      const from = 100 - play.before.ball;
      const team = play.before.possession === "home" ? "away" : "home";
      const first: ReturnLeg = {
        team, player: play.blockedBy ?? "", type: play.kind,
        from, to: from - distance, fumbled: blockFumble(play),
      };
      return [first, ...creditedLegs(play.returns ?? []).map((leg, index): ReturnLeg =>
        index ? leg : { ...leg, type: "lateral" })];
    }
  }
  if (play.result !== "muff") return play.returns?.length ? creditedLegs(play.returns) : [];
  if (play.muffSpot == null || play.muffNoReturn ||
    !(play.kind === "kickoff" || play.kind === "punt" || play.kind === "fieldgoal")) return [];
  const team = play.before.possession === "home" ? "away" : "home";
  const lost = play.recoveryTeam === play.before.possession;
  return [{
    type: play.kind, team, player: play.muffedBy ?? "", from: play.muffSpot,
    to: lost ? 100 - play.returnSpot : play.returnSpot, fumbled: lost,
  }];
}

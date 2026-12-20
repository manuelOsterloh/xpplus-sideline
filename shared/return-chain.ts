import type { ReturnLeg, Team } from "./game";
import { validEndZone } from "./end-zone";

function yard(spot: number, from: Team, to: Team) {
  return from === to ? spot : 100 - spot;
}

function reconsider(legs: ReturnLeg[], i: number) {
  const part = legs[i];
  if (part && !validEndZone(part, legs[i - 1])) delete part.endZone;
}

/** One exchange has a single physical location even when both teams
 * describe it from opposite ends. Never change the other end of a run. */
export function moveReturnPoint(legs: ReturnLeg[], i: number, key: "from" | "to", value: number) {
  const part = legs[i];
  if (!part || !Number.isInteger(value) || value < 0 || value > 100) return;
  const neighbor = key === "from" ? i - 1 : i + 1;
  const adjacent = legs[neighbor];
  part[key] = value;
  reconsider(legs, i);
  if (!adjacent) return;
  adjacent[key === "from" ? "to" : "from"] = yard(value, part.team, adjacent.team);
  reconsider(legs, neighbor);
}

/** Only the last recovery can switch sides in place. Earlier changes
 * would also switch the meaning of later players and exchanges. */
export function changeRecoveryTeam(legs: ReturnLeg[], i: number, team: Team) {
  const part = legs[i], previous = legs[i - 1];
  if (!part || team === part.team || !previous?.fumbled || i !== legs.length - 1) return;
  part.player = "";
  part.from = yard(previous.to, previous.team, team);
  part.to = yard(part.to, part.team, team);
  part.team = team;
  part.type = "fumble";
  delete part.endZone;
}

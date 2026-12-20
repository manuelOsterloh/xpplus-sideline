import type { Play, PlayInput, Team, TryReturn } from "./game";

// NCAA Football Statistics Manual, Section 11: an attempt on defense requires
// possession. A block by itself is insufficient. Historical defensive scores
// can lack the exact type of turnover.
export function defensiveAttempt(p: PlayInput): TryReturn | undefined {
  if (p.kind !== "pat" && p.kind !== "two") return;
  return p.tryReturn ?? (p.result === "defensive-two" ? (p.kind === "pat" ? "kick" : "unknown") : undefined);
}

export function validTryDetails(p: Partial<PlayInput>) {
  if (p.teamKick !== undefined && (typeof p.teamKick !== "boolean" ||
    (p.teamKick && (!["pat", "fieldgoal"].includes(p.kind ?? "") || p.result === "good")))) return false;
  if (p.tryType !== undefined &&
    (p.kind !== "two" || (p.tryType !== "run" && p.tryType !== "pass"))) return false;
  if (p.tryReturner !== undefined && (typeof p.tryReturner !== "string" ||
    !/^\d{0,2}$/.test(p.tryReturner))) return false;
  if (p.tryReturnYards !== undefined && (!Number.isInteger(p.tryReturnYards) ||
    p.tryReturnYards < -100 || p.tryReturnYards > 100)) return false;
  if (p.tryReturn === undefined) return !p.tryReturner && p.tryReturnYards === undefined;
  if ((p.kind !== "pat" && p.kind !== "two") || p.result === "good") return false;
  if (p.tryReturn === "kick") return p.kind === "pat";
  if (p.tryReturn === "interception") return p.kind === "two" && p.tryType !== "run";
  return p.tryReturn === "fumble" || p.tryReturn === "unknown";
}

/** Apply this after a change of kind or result, never during a read-only view. */
export function clearTryDetails(p: PlayInput) {
  if (p.kind !== "two") p.tryType = undefined;
  if (!["pat", "fieldgoal"].includes(p.kind) || p.result === "good") p.teamKick = undefined;
  if (!["pat", "two"].includes(p.kind) || p.result === "good" ||
    (p.tryReturn === "kick" && p.kind !== "pat") ||
    (p.tryReturn === "interception" && (p.kind !== "two" || p.tryType === "run")))
    p.tryReturn = undefined;
  p.tryReturn = defensiveAttempt(p);
  if (!p.tryReturn) {
    p.tryReturner = undefined;
    p.tryReturnYards = undefined;
  }
}

function figures() {
  return {
    pat: 0, patAtt: 0, two: 0, twoAtt: 0,
    run: 0, runAtt: 0, pass: 0, passAtt: 0, catches: 0,
    defKick: 0, defKickAtt: 0, defTurnover: 0, defTurnoverAtt: 0,
    safety: 0, points: 0,
  };
}
export type TryFigures = ReturnType<typeof figures>;
type PlayerTries = TryFigures & { number: string; group: Play[]; team: Team };

/** A successful passer has a conversion, the receiver has the points. The
 * kicker and the defensive returner can both have an attempt on one try. */
export function conversionBox(plays: Play[], team: Team) {
  const totals = figures();
  const players = new Map<string, PlayerTries>();
  function player(number: string | undefined, p: Play) {
    const key = number || "";
    const row = players.get(key) ?? { ...figures(), number: key, team, group: [] as Play[] };
    if (row.group.at(-1) !== p) row.group.push(p);
    players.set(key, row);
    return row;
  }
  for (const p of plays) {
    if (p.autoYardsPending || p.countsStats === false || (p.kind !== "two" && p.kind !== "pat")) continue;
    const offense = p.before.possession === team;
    const made = Number(p.result === "good");
    if (offense && p.kind === "pat") {
      const row = player(p.teamKick ? "team" : p.player, p);
      for (const stats of [totals, row]) {
        stats.patAtt++;
        stats.pat += made;
        stats.points += made;
      }
    } else if (offense) {
      totals.twoAtt++;
      totals.two += made;
      totals.points += 2 * made;
      const row = player(p.player, p);
      row.twoAtt++;
      row.two += made;
      if (p.tryType === "run") {
        totals.runAtt++;
        totals.run += made;
        row.runAtt++;
        row.run += made;
        row.points += 2 * made;
      } else if (p.tryType === "pass") {
        totals.passAtt++;
        totals.pass += made;
        row.passAtt++;
        row.pass += made;
        if (made) {
          totals.catches++;
          const receiver = player(p.target, p);
          receiver.catches++;
          receiver.points += 2;
        }
      } else if (made) {
        // Do not guess whether a historical QB actually scored the points.
        player("", p).points += 2;
      }
    } else {
      const attempt = defensiveAttempt(p);
      if (attempt) {
        const success = Number(p.result === "defensive-two");
        const row = player(p.tryReturner, p);
        for (const stats of [totals, row]) {
          if (attempt === "kick") {
            stats.defKickAtt++;
            stats.defKick += success;
          } else {
            // The manual groups interceptions and recovered fumbles here.
            stats.defTurnoverAtt++;
            stats.defTurnover += success;
          }
          stats.points += 2 * success;
        }
      }
    }
    if ((offense && p.result === "offensive-safety-one") || (!offense && p.result === "safety-one")) {
      totals.safety++;
      totals.points++;
      const credit = player("team", p);
      credit.safety++;
      credit.points++;
    }
  }
  return { totals, players: [...players.values()] };
}

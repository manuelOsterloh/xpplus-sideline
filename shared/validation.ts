import { snapOptions } from "./playbook";
import { kickOutOptions } from "./free-kick";
import { validEndZone } from "./end-zone";
import { validFumble } from "./fumbles";
import { validTryDetails } from "./conversions";
import { labels, type PlayInput, type State, type ReturnLeg } from "./game";

type RecordValue = Record<string, unknown>;
export const record = (value: unknown): value is RecordValue =>
  !!value && typeof value === "object" && !Array.isArray(value);
export const text = (value: unknown, max = 500): value is string =>
  typeof value === "string" && value.length <= max;
export const integer = (value: unknown, min: number, max: number) =>
  Number.isInteger(value) && Number(value) >= min && Number(value) <= max;
export const team = (value: unknown): value is "home" | "away" => value === "home" || value === "away";
const oneOf = (value: unknown, options: readonly string[]) =>
  typeof value === "string" && options.includes(value);

export function validState(value: unknown): value is State {
  if (!record(value)) return false;
  if (value.fairCatchLine !== undefined &&
    (!integer(value.fairCatchLine, 0, 99) || value.phase !== "scrimmage" || value.overtime)) return false;
  if (
    !(
      team(value.possession) &&
      integer(value.ball, 0, 100) &&
      integer(value.down, 1, 4) &&
      integer(value.distance, 0, 100) &&
      integer(value.home, 0, 10000) &&
      integer(value.away, 0, 10000) &&
      integer(value.quarter, 1, 1000) &&
      integer(value.clock, 0, 14400) &&
      (value.hash === undefined || oneOf(value.hash, ["left", "middle", "right"])) &&
      (value.playClock === undefined || integer(value.playClock, 0, 40)) &&
      integer(value.drive, 1, 10000) &&
      typeof value.goalToGo === "boolean" &&
      oneOf(value.phase, ["scrimmage", "try", "kickoff"])
    )
  )
    return false;
  if (value.overtime != null) {
    const o = value.overtime;
    if (
      !record(o) ||
      !integer(o.round, 1, 996) ||
      !integer(o.series, 1, 2) ||
      !team(o.first) ||
      (o.nextFirst != null && !team(o.nextFirst)) ||
      value.quarter !== 4 + Number(o.round) ||
      value.clock !== 0
    )
      return false;
  }
  if (
    value.timeouts !== undefined &&
    (!record(value.timeouts) ||
      !integer(value.timeouts.home, 0, 3) ||
      !integer(value.timeouts.away, 0, 3))
  )
    return false;
  if (
    value.pendingKickoff !== undefined &&
    !integer(value.pendingKickoff, -100, 100)
  )
    return false;
  return ["ended", "untimed", "freeKick"].every(
    (key) => value[key] === undefined || typeof value[key] === "boolean",
  );
}
function validReturnLeg(r: unknown): r is ReturnLeg {
  return record(r) && team(r.team) && text(r.player) &&
    integer(r.from, 0, 100) && integer(r.to, 0, 100) && typeof r.fumbled === "boolean" &&
    oneOf(r.type, ["punt", "kickoff", "interception", "fumble", "fieldgoal", "lateral"]) &&
    (r.endZone === undefined || oneOf(r.endZone, ["momentum", "touchback"]));
}

export function validPlayInput(value: unknown): value is PlayInput {
  if (!record(value) || !validTryDetails(value) || typeof value.kind !== "string" ||
    !Object.hasOwn(labels, value.kind) || typeof value.result !== "string") return false;
  if (
    !integer(value.yards, -110, 110) ||
    !integer(value.elapsed, 0, 14400) ||
    !integer(value.returnSpot, 0, 100)
  )
    return false;
  if (
    ![
      "normal",
      "incomplete",
      "interception",
      "fumble",
      "fumble-kept",
      "good",
      "missed",
      "touchback",
      "faircatch",
      "downed",
      "out",
      "blocked",
      "muff",
      "onside",
      "defensive-two",
      "safety-one",
      "offensive-safety-one",
      "fumble-touchback",
    ].includes(value.result)
  )
    return false;
  if (
    ![
      "player",
      "target",
      "tackler",
      "assist",
      "direction",
      "formation",
      "note",
    ].every((key) => text(value[key], 10000))
  )
    return false;
  if (value.snap !== undefined && value.snap !== "" && !oneOf(value.snap, snapOptions)) return false;
  if (value.audibleFrom !== undefined && !text(value.audibleFrom, 61000)) return false;
  if (value.recordedBy !== undefined && !text(value.recordedBy, 48)) return false;
  if (!["personnel", "motion", "tag", "concept", "alignment", "coverage", "coverageType",
    "blitz", "stunt", "interceptor", "forcedBy", "recoveredBy", "breakup", "secondBreakup", "hurry", "blockedBy", "muffedBy"]
    .every((key) => value[key] === undefined || text(value[key], 10000))) return false;
  if (value.pressureGrounding && (value.kind !== "sack" || value.result !== "normal" || value.assist)) return false;
  if (value.secondBreakup && (!value.breakup || typeof value.secondBreakup !== "string" ||
    value.kind !== "pass" || !["incomplete", "interception"].includes(String(value.result)) ||
    Number(value.secondBreakup) === Number(value.breakup) ||
    (!!value.interceptor && Number(value.secondBreakup) === Number(value.interceptor)))) return false;
  if (value.kickOut !== undefined && (value.kind !== "kickoff" || value.result !== "out" ||
    !oneOf(value.kickOut, kickOutOptions))) return false;
  if (value.penaltyTeam !== undefined && !team(value.penaltyTeam)) return false;
  if (value.penaltyMode !== undefined && !oneOf(value.penaltyMode, ["repeat", "first", "loss"])) return false;
  if (value.creditedYards != null && !integer(value.creditedYards, -110, 110)) return false;
  if (value.keptFumble !== undefined && (!validFumble(value.keptFumble) ||
    value.result !== "fumble-kept" || !oneOf(value.kind, ["run", "pass", "sack"]))) return false;
  if (value.blockType !== undefined && (!oneOf(value.blockType, ["opponent", "teammate"]) ||
    value.result !== "blocked" || !team(value.recoveryTeam) ||
    !(value.kind === "punt" || value.kind === "fieldgoal" && value.blockType === "opponent"))) return false;
  if (value.blockRunFrom != null && (!value.blockType || !integer(value.blockRunFrom, 0, 99))) return false;
  if (value.muffSpot != null && !integer(value.muffSpot, 0, 99)) return false;
  if (value.fairCatchSpot != null && !integer(value.fairCatchSpot, 0, 100)) return false;
  if (value.fairCatchKick && value.kind !== "fieldgoal") return false;
  if (
    value.airYards != null &&
    (typeof value.airYards !== "number" || !Number.isFinite(value.airYards))
  )
    return false;
  if (
    ![
      "throwaway",
      "countsStats",
      "conversionEligible",
      "timeEstimated",
      "lossExtraToAssist",
      "pressureGrounding",
      "elapsedRecorded",
      "untimedAfter",
      "puntTeam",
      "measurePunt",
      "muffNoReturn",
      "kickSpotOverride",
      "recoveryAtEnd",
      "fairCatchKick",
      "autoYardsPending",
    ].every(
      (key) => value[key] === undefined || typeof value[key] === "boolean",
    )
  )
    return false;
  if (
    [value.penaltyFirstDowns, value.returnPenaltyFirstDowns]
      .some((value) => value !== undefined && !integer(value, 0, 10))
  )
    return false;
  if (value.scoringTeam !== undefined && !team(value.scoringTeam)) return false;
  if (value.recoveryTeam !== undefined && !team(value.recoveryTeam))
    return false;
  if (
    value.returns != null &&
    (!Array.isArray(value.returns) ||
      !value.returns.every(validReturnLeg) ||
      !value.returns.every((r, index, list) => validEndZone(r, list[index - 1])))
  )
    return false;
  if (
    value.laterals != null &&
    (!Array.isArray(value.laterals) ||
      !value.laterals.every(
        (l) => record(l) && text(l.player) && integer(l.yards, -110, 110),
      ))
  )
    return false;
  if (
    value.penalties != null &&
    (!Array.isArray(value.penalties) ||
      !value.penalties.every(
        (f) =>
          record(f) &&
          text(f.name) &&
          (f.generated === undefined || (f.generated === "kick-out" &&
            (value.kickOut === "plus" || value.kickOut === "rekick"))) &&
          team(f.team) &&
          oneOf(f.status, ["accepted", "declined", "offsetting"]) &&
          oneOf(f.timing, ["before", "live", "dead"]) &&
          oneOf(f.spot, ["previous", "end", "foul", "kickoff"]) &&
          oneOf(f.mode, ["repeat", "first", "loss", "next"]) &&
          integer(f.yards, 0, 99) &&
          integer(f.foulSpot, 0, 100) &&
          (f.afterChange === undefined || typeof f.afterChange === "boolean") &&
          (f.carryOver === undefined || typeof f.carryOver === "boolean") &&
          ["halfDistance", "keepStats", "safety"].every(
            (k) => typeof f[k] === "boolean",
          ),
      ))
  )
    return false;
  return true;
}

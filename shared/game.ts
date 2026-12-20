import { resolveKickOut, type KickOut } from "./free-kick";
import { returnEnd, validEndZone } from "./end-zone";
import { recoveryYards, resolveFumble, type KeptFumble } from "./fumbles";
import { lossYards, passBreakup, tackleLoss } from "./defense";
import { createId } from "./id";
import { validTryDetails } from "./conversions";
import { blockDistance, blockFumble, creditedReturns, distanceUnknown, insideTwenty, measuredPunt, rushAfterBlock } from "./kicks";
export type Team = "home" | "away";
export type Kind =
  | "run"
  | "pass"
  | "sack"
  | "kneel"
  | "spike"
  | "penalty"
  | "punt"
  | "fieldgoal"
  | "pat"
  | "two"
  | "kickoff"
  | "grounding"
  | "wildsnap";
export interface Penalty {
  generated?: "kick-out";
  name: string;
  team: Team;
  status: "accepted" | "declined" | "offsetting";
  timing: "before" | "live" | "dead";
  spot: "previous" | "end" | "foul" | "kickoff";
  foulSpot: number;
  yards: number;
  halfDistance: boolean;
  mode: "repeat" | "first" | "loss" | "next";
  keepStats: boolean;
  safety: boolean;
  afterChange?: boolean;
  carryOver?: boolean;
}
export interface ReturnLeg {
  team: Team;
  player: string;
  // All spots are measured from this leg's team's own goal line.
  from: number;
  to: number;
  type:
    | "punt"
    | "kickoff"
    | "interception"
    | "fumble"
    | "fieldgoal"
    | "lateral";
  fumbled: boolean;
  endZone?: "momentum" | "touchback";
}
export interface Lateral {
  player: string;
  yards: number;
}
export type TryType = "run" | "pass";
export type TryReturn = "kick" | "interception" | "fumble" | "unknown";
export interface TryChoice {
  kind: "pat" | "two";
  result: "good" | "missed";
  tryType?: TryType;
  player?: string;
  target?: string;
}
export interface PlayInput {
  throwaway?: boolean;
  tryType?: TryType;
  tryReturn?: TryReturn;
  tryReturner?: string;
  tryReturnYards?: number;
  teamKick?: boolean;
  kind: Kind;
  yards: number;
  result:
    | "normal"
    | "incomplete"
    | "interception"
    | "fumble"
    | "fumble-kept"
    | "good"
    | "missed"
    | "touchback"
    | "faircatch"
    | "downed"
    | "out"
    | "blocked"
    | "muff"
    | "onside"
    | "defensive-two"
    | "safety-one"
    | "offensive-safety-one"
    | "fumble-touchback";
  player: string;
  target: string;
  tackler: string;
  assist: string;
  direction: string;
  formation: string;
  airYards: number | null;
  elapsed: number;
  elapsedRecorded?: boolean;
  penaltyTeam: Team;
  penaltyMode: "repeat" | "first" | "loss";
  note: string;
  returnSpot: number;
  kickOut?: KickOut;
  personnel: string;
  snap: string;
  audibleFrom?: string;
  recordedBy?: string;
  motion: string;
  tag: string;
  concept: string;
  alignment: string;
  coverage: string;
  coverageType: string;
  blitz: string;
  stunt: string;
  timeEstimated: boolean;
  interceptor: string;
  forcedBy: string;
  recoveredBy: string;
  breakup: string;
  secondBreakup?: string;
  lossExtraToAssist?: boolean;
  pressureGrounding?: boolean;
  hurry?: string;
  blockedBy?: string;
  blockType?: "opponent" | "teammate";
  /** Optional start of a rush by the kicking team following a blocked kick. */
  blockRunFrom?: number;
  /** First contact, measured from the receiving team's goal line. */
  muffSpot?: number;
  muffedBy?: string;
  muffNoReturn?: boolean;
  recoveryTeam?: Team;
  returns?: ReturnLeg[];
  laterals?: Lateral[];
  penalties?: Penalty[];
  untimedAfter?: boolean;
  puntTeam?: boolean;
  measurePunt?: boolean;
  kickSpotOverride?: boolean;
  recoveryAtEnd?: boolean;
  keptFumble?: KeptFumble;
  fairCatchSpot?: number;
  fairCatchKick?: boolean;
  creditedYards?: number | null;
  autoYardsPending?: boolean;
}
export interface State {
  possession: Team;
  hash?: "left" | "middle" | "right";
  playClock?: number;
  ball: number;
  down: number;
  distance: number;
  goalToGo: boolean;
  home: number;
  away: number;
  quarter: number;
  clock: number;
  phase: "scrimmage" | "try" | "kickoff";
  drive: number;
  overtime?: { round: number; first: Team; series: 1 | 2; nextFirst?: Team };
  timeouts?: Record<Team, number>;
  ended?: boolean;
  untimed?: boolean;
  freeKick?: boolean;
  pendingKickoff?: number;
  /** Eligible kick line, in the receiving team's coordinates, until the next play. */
  fairCatchLine?: number;
}
export interface Play extends PlayInput {
  id: string;
  before: State;
  after: State;
  firstDown: boolean;
  touchdown: boolean;
  safety: boolean;
  turnover: boolean;
  success: boolean;
  explosive: boolean;
  countsStats?: boolean;
  penaltyFirstDowns?: number;
  /** Automatic first downs credited to the other team after a change of possession. */
  returnPenaltyFirstDowns?: number;
  conversionEligible?: boolean;
  scoringTeam?: Team;
  ruleset?: string;
}
export type CaptureKind = Kind | "throwaway" | "faircatchkick";

export function captureKind(play: PlayInput): CaptureKind {
  return play.fairCatchKick ? "faircatchkick" : play.throwaway ? "throwaway" : play.kind;
}

export function kindLabel(kind: CaptureKind) {
  return kind === "faircatchkick" ? "Fair Catch Kick" : kind === "throwaway" ? "Throwaway" : labels[kind];
}

// NCAA 2-16-11. The snap spot on a kickoff may differ from the actual catch.
export function fairCatchDistance(state: State): number | undefined {
  if (state.fairCatchLine === undefined || state.ended || state.overtime || state.phase !== "scrimmage") return;
  if (!state.clock && !state.untimed && ![2, 4].includes(state.quarter)) return;
  return 110 - state.fairCatchLine;
}

// NCAA 8-3-2-a. The scoring team has possession for the try, including after a return TD.
export function regulationTry(state: State): "required" | "optional" | "omit" | undefined {
  if (state.quarter !== 4 || state.clock || state.overtime || state.untimed || state.phase !== "try") return;
  const lead = state[state.possession] - state[other(state.possession)];
  return Math.abs(lead) > 2 ? "omit" : lead > 0 ? "optional" : "required";
}

export function canEndRegulation(state: State) {
  return state.quarter === 4 && !state.clock && !state.overtime && !state.ended &&
    !state.untimed && state.home !== state.away && regulationTry(state) !== "required";
}

export function captureKinds(state: State, season?: string): CaptureKind[] {
  if (state.phase === "kickoff") return ["kickoff"];
  if (state.phase === "try") {
    return state.overtime && state.overtime.round >= 2 ? ["two"] : ["pat", "two"];
  }
  const kinds: CaptureKind[] = ["run", "pass", "punt", "fieldgoal", "sack"];
  if (Number(season ?? 2026) >= 2026 && fairCatchDistance(state) !== undefined) {
    kinds.push("faircatchkick");
  }
  return kinds;
}

export const labels: Record<Kind, string> = {
  run: "Lauf",
  pass: "Pass",
  sack: "Sack",
  kneel: "Kneel",
  spike: "Spike",
  penalty: "Strafe",
  punt: "Punt",
  fieldgoal: "Field Goal",
  pat: "Extrapunkt",
  two: "2-Point",
  kickoff: "Kickoff",
  grounding: "Grounding",
  wildsnap: "Bad Snap",
};
export const initialState = (): State => ({
  possession: "home",
  hash: "middle",
  ball: 25,
  down: 1,
  distance: 10,
  goalToGo: false,
  home: 0,
  away: 0,
  quarter: 1,
  clock: 900,
  phase: "scrimmage",
  drive: 1,
  timeouts: { home: 3, away: 3 },
});
export function openingKickoff(minutes: number, kicking: Team = "home"): State {
  return { ...initialState(), clock: minutes * 60, ball: 35, phase: "kickoff", possession: kicking };
}
export const blankInput = (): PlayInput => ({
  kind: "run",
  tryType: undefined,
  tryReturn: undefined,
  tryReturner: undefined,
  tryReturnYards: undefined,
  teamKick: undefined,
  yards: 0,
  result: "normal",
  player: "",
  target: "",
  tackler: "",
  assist: "",
  direction: "Nicht erfasst",
  formation: "",
  airYards: null,
  elapsed: 0,
  elapsedRecorded: undefined,
  penaltyTeam: "home",
  penaltyMode: "repeat",
  note: "",
  returnSpot: 25,
  kickOut: undefined,
  personnel: "",
  snap: "",
  audibleFrom: undefined,
  recordedBy: undefined,
  motion: "",
  tag: "",
  concept: "",
  alignment: "",
  coverage: "",
  coverageType: "",
  blitz: "",
  stunt: "",
  timeEstimated: false,
  interceptor: "",
  forcedBy: "",
  recoveredBy: "",
  breakup: "",
  secondBreakup: undefined,
  lossExtraToAssist: undefined,
  pressureGrounding: undefined,
  hurry: "",
  blockedBy: "",
  blockType: undefined,
  blockRunFrom: undefined,
  returns: [],
  laterals: [],
  penalties: [],
  untimedAfter: false,
  throwaway: false,
  kickSpotOverride: false,
  recoveryAtEnd: undefined,
  keptFumble: undefined,
  recoveryTeam: undefined,
  muffSpot: undefined,
  muffedBy: undefined,
  muffNoReturn: undefined,
  puntTeam: false,
  measurePunt: undefined,
  fairCatchSpot: 10,
  fairCatchKick: undefined,
  creditedYards: null,
});
// Whitelist the fields shared with the one-tap try. A saved choice can never
// introduce an extra penalty, elapsed time or other unreviewed play fields.
export function tryInput(choice: TryChoice): PlayInput {
  const pass = choice.kind === "two" && choice.tryType === "pass";
  return {
    ...blankInput(), kind: choice.kind, result: choice.result,
    tryType: choice.kind === "two" ? choice.tryType : undefined,
    player: choice.player ?? "", target: pass ? choice.target ?? "" : "",
  };
}

// Copy only editable fields when restoring an older draft or undoing a play.
export function editableInput(source: Partial<PlayInput>): PlayInput {
  const draft = blankInput();
  const values = JSON.parse(JSON.stringify(source));
  for (const key of Object.keys(draft)) {
    if (Object.hasOwn(values, key)) Object.assign(draft, { [key]: values[key] });
  }
  // This penalty is generated from the play. A review or undo must not
  // duplicate it or turn it into an independent, editable penalty.
  if ((draft.pressureGrounding || draft.kind === "grounding") && Array.isArray(draft.penalties))
    draft.penalties = draft.penalties.filter((p) => p?.name !== "Intentional Grounding" ||
      p.yards !== 0 || p.status !== "accepted" || p.spot !== "end");
  if (draft.kickOut && Array.isArray(draft.penalties))
    draft.penalties = draft.penalties.filter((p) => p?.generated !== "kick-out");
  return draft;
}
export function effectiveReturnSpot(play: PlayInput, before: State) {
  if (play.result === "fumble" && play.recoveryAtEnd && !play.kickSpotOverride)
    return Math.max(1, Math.min(99, 100 - before.ball - play.yards));
  const line = play.fairCatchKick ? before.fairCatchLine ?? before.ball : before.ball;
  return play.kind === "fieldgoal" && play.result === "missed" && !play.kickSpotOverride
    ? Math.max(20, 100 - line)
    : play.returnSpot;
}

export function needsReturnSpot(play: PlayInput) {
  if (play.returns?.length || (play.kind === "kickoff" && play.result === "out")) return false;
  if (["interception", "fumble"].includes(play.result)) return true;
  if (["punt", "kickoff"].includes(play.kind)) {
    return !["touchback", "faircatch"].includes(play.result);
  }
  return play.kind === "fieldgoal" && ["missed", "blocked", "muff"].includes(play.result);
}

export function clearReturnDetails(draft: PlayInput) {
  draft.kickSpotOverride = false;
  draft.recoveryAtEnd = undefined;
  draft.keptFumble = undefined;
  draft.returnSpot = 25;
  draft.kickOut = undefined;
  draft.fairCatchSpot = 10;
  draft.recoveryTeam = undefined;
  draft.muffSpot = undefined;
  draft.muffedBy = undefined;
  draft.muffNoReturn = undefined;
  draft.puntTeam = false;
  draft.blockedBy = "";
  draft.blockType = undefined;
  draft.blockRunFrom = undefined;
  draft.returns = [];
  draft.creditedYards = null;
}
export function returnType(draft: PlayInput, state: State): ReturnLeg["type"] | undefined {
  if (draft.result === "interception") return "interception";
  if (draft.result === "fumble") return "fumble";
  if (draft.result === "blocked" && draft.recoveryTeam === state.possession) return;
  if (draft.kind === "fieldgoal" && ["missed", "blocked"].includes(draft.result)) return "fieldgoal";
  if (draft.kind === "punt" && ["normal", "blocked"].includes(draft.result)) return "punt";
  if (draft.kind === "kickoff" && draft.result === "normal") return "kickoff";
}
export function markReturnTouchdown(draft: PlayInput, state: State, firstSpot?: number) {
  const type = returnType(draft, state);
  if (!type) return false;
  const last = draft.returns?.at(-1);
  if (last) {
    if (last.fumbled) return false;
    delete last.endZone;
    last.to = 100;
    return true;
  }
  const latest = type === "interception" || type === "fumble" ? 100 : 99;
  if (firstSpot === undefined || !Number.isInteger(firstSpot) || firstSpot < 0 || firstSpot > latest) return false;
  const player = type === "interception" ? draft.interceptor : type === "fumble" || draft.result === "blocked" ? draft.recoveredBy : "";
  draft.returns = [{ type, player, team: other(state.possession), from: firstSpot, to: 100, fumbled: false }];
  return true;
}
export const other = (team: Team): Team => (team === "home" ? "away" : "home");
export const clockLabel = (seconds: number) =>
  `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
// On a numeric tablet keyboard the last two digits are seconds (412 = 04:12).
export function parseClockInput(text: string): number | null {
  const value = text.trim();
  const raw = /^\d{1,4}$/.test(value) ? value.padStart(4, "0").replace(/^(\d\d)/, "$1:") : value;
  const match = /^(\d{1,2}):([0-5]\d)$/.exec(raw);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}
export const spotLabel = (ball: number) =>
  ball === 50
    ? "50"
    : `${ball < 50 ? "OWN" : "OPP"} ${ball < 50 ? ball : 100 - ball}`;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
export const RULESET = "NCAA · OT 2025+ · Stats Manual";
const scrimmageKinds = [
  "run",
  "pass",
  "sack",
  "kneel",
  "spike",
  "grounding",
  "wildsnap",
];
export function statisticalPlays(plays: Play[]) {
  return plays.filter((p) => !p.autoYardsPending && p.countsStats !== false);
}
function newSeries(s: State) {
  s.down = 1;
  s.distance = Math.min(10, 100 - s.ball);
  s.goalToGo = s.ball > 90;
}
export function startOvertime(before: State, first: Team): State {
  if (
    before.quarter !== 4 ||
    before.clock !== 0 ||
    before.home !== before.away ||
    before.phase === "try" ||
    before.untimed ||
    before.overtime ||
    before.ended
  )
    throw new Error(
      "Overtime erst nach Q4 bei Gleichstand starten. Offene Conversion oder Verlängerung beenden.",
    );
  return {
    ...before,
    possession: first,
    quarter: 5,
    clock: 0,
    ball: 75,
    down: 1,
    distance: 10,
    goalToGo: false,
    phase: "scrimmage",
    drive: before.drive + 1,
    overtime: { round: 1, first, series: 1 },
    timeouts: { home: 1, away: 1 },
    freeKick: false,
    fairCatchLine: undefined,
    pendingKickoff: 0,
  };
}
export function takeTimeout(before: State, team: Team): State {
  const timeouts = { ...(before.timeouts || { home: 3, away: 3 }) };
  if (before.ended || timeouts[team] <= 0)
    throw new Error("Kein Timeout verfügbar.");
  timeouts[team]--;
  return { ...before, timeouts };
}
export function nextPeriod(before: State, minutes: number, secondHalfKicker: Team = "away"): State {
  if (
    before.ended ||
    before.overtime ||
    before.quarter >= 4 ||
    before.clock !== 0 ||
    before.phase === "try" ||
    before.untimed
  )
    throw new Error(
      "Offenen Spielzug beenden. Nach Q4 bei Gleichstand Overtime wählen.",
    );
  return {
    ...before,
    ...(before.quarter === 2 ? {
      possession: secondHalfKicker, ball: 35, down: 1, distance: 10, goalToGo: false,
      hash: "middle" as const, phase: "kickoff" as const, freeKick: false, pendingKickoff: 0,
      fairCatchLine: undefined,
    } : {}),
    quarter: before.quarter + 1,
    clock: minutes * 60,
    timeouts: before.quarter === 2 ? { home: 3, away: 3 } : before.timeouts,
  };
}
function finishOT(s: State, before: State, defensiveScore: boolean) {
  const ot = before.overtime!;
  if (defensiveScore || (ot.series === 2 && s.home !== s.away)) {
    s.ended = true;
    return;
  }
  if (ot.series === 1) {
    s.overtime = { ...ot, series: 2 };
    s.possession = other(ot.first);
  } else {
    s.overtime = {
      round: ot.round + 1,
      first: ot.nextFirst || other(ot.first),
      series: 1,
    };
    s.possession = s.overtime.first;
    if (s.overtime.round <= 3) s.timeouts = { home: 1, away: 1 };
  }
  s.quarter = 4 + s.overtime.round;
  s.phase = s.overtime.round >= 3 ? "try" : "scrimmage";
  s.ball = s.overtime.round >= 3 ? 97 : 75;
  newSeries(s);
  s.drive = before.drive + 1;
}
// Statistics Manual, B.I. 2 and Section 11, Art. 4, A.R. 3. Round a
// fractional spot toward the offense's target goal, except that a gain
// inches short of a first down must leave one yard, just like the goal line.
function halfDistanceYards(spot: number, againstOffense: boolean, lineToGain?: number, first = false) {
  if (againstOffense) return Math.floor(spot / 2);
  const exact = spot + (100 - spot) / 2;
  let next = Math.min(99, Math.ceil(exact));
  if (lineToGain != null && !first && exact < lineToGain)
    next = Math.min(next, lineToGain - 1);
  // A new series just outside the ten still has a possible first down.
  if ((first || (lineToGain != null && exact >= lineToGain)) && next === 90 && exact < 90)
    next = 89;
  return Math.max(0, next - spot);
}

export function applyPlay(
  before: State,
  input: PlayInput,
  id: string = createId(),
): Play {
  const p = clone(input);
  resolveFumble(p, before);
  resolveKickOut(p, before);
  if (p.throwaway && p.kind === "pass" && p.result === "incomplete") {
    p.target = "";
    p.airYards = null;
  } else {
    delete p.throwaway;
  }
  let s: State = clone(before);
  delete s.fairCatchLine;
  if (p.fairCatchKick) {
    const distance = fairCatchDistance(before);
    if (p.kind !== "fieldgoal" || distance === undefined)
      throw new Error("Fair Catch Kick nur direkt nach einem Fair Catch möglich.");
    p.yards = distance;
  }
  const team = before.possession;
  if (p.teamKick) {
    if (!["pat", "fieldgoal"].includes(p.kind) || p.result === "good")
      throw new Error("Team-Kick nur bei erfolglosem Kick.");
    p.player = "";
  }
  if (p.kind === "two" || p.kind === "pat") {
    if (p.result === "defensive-two" && !p.tryReturn)
      p.tryReturn = p.kind === "pat" ? "kick" : "unknown";
    if (p.kind === "pat" || p.tryType !== "pass") p.target = "";
    // Section 11: the play-by-play may record a return distance, but a try
    // must not introduce rushing, passing, interception or return yards.
    p.yards = 0;
  }
  if (!validTryDetails(p)) throw new Error("Angaben zum Zusatzversuch prüfen.");
  const beforeSnap = p.penalties?.some((f) => f.timing === "before");
  if (beforeSnap) p.elapsed = 0;
  if (before.ended) throw new Error("Das Spiel ist beendet.");
  for (const n of [p.yards, p.elapsed, p.returnSpot])
    if (!Number.isInteger(n)) throw new Error("Ganze Zahlen eingeben.");
  if (before.phase === "try" && p.elapsed !== 0)
    throw new Error("Conversions laufen ohne Spieluhr.");
  if (
    p.elapsed < 0 ||
    p.elapsed > before.clock ||
    p.returnSpot < 1 ||
    p.returnSpot >
      (p.result === "muff" || (p.result === "blocked" && p.recoveryTeam === team) ? 100 : 99)
  )
    throw new Error("Zeit oder Ballspot prüfen.");
  if (
    before.clock === 0 &&
    !p.fairCatchKick &&
    !before.overtime &&
    !before.untimed &&
    before.phase !== "try"
  )
    throw new Error("Bitte zuerst das nächste Quarter starten.");
  const allowed: Kind[] =
    before.phase === "try"
      ? before.overtime && before.overtime.round >= 2
        ? ["two", "penalty"]
        : ["pat", "two", "penalty"]
      : before.phase === "kickoff"
        ? ["kickoff", "penalty"]
        : [
            "run",
            "pass",
            "sack",
            "kneel",
            "spike",
            "penalty",
            "punt",
            "fieldgoal",
            "grounding",
            "wildsnap",
          ];
  if (!allowed.includes(p.kind))
    throw new Error(
      "Play passt nicht zur Phase. Ab OT2 ist ein 2-Point-Try Pflicht.",
    );
  if (
    ["sack", "kneel", "grounding", "wildsnap"].includes(p.kind) &&
    p.yards > 0
  )
    throw new Error("Hier sind nur Verlust oder null Yards möglich.");
  const results: Partial<Record<Kind, string[]>> = {
    run: ["normal", "fumble", "fumble-kept", "fumble-touchback"],
    pass: [
      "normal",
      "incomplete",
      "interception",
      "fumble",
      "fumble-kept",
      "fumble-touchback",
    ],
    sack: ["normal", "fumble", "fumble-kept", "fumble-touchback"],
    punt: [
      "normal",
      "touchback",
      "faircatch",
      "downed",
      "out",
      "blocked",
      "muff",
    ],
    kickoff: ["normal", "touchback", "faircatch", "downed", "out", "onside", "muff"],
    fieldgoal: ["good", "missed", "blocked", "muff"],
    pat: [
      "good",
      "missed",
      "blocked",
      "defensive-two",
      "safety-one",
      "offensive-safety-one",
    ],
    two: [
      "good",
      "missed",
      "blocked",
      "defensive-two",
      "safety-one",
      "offensive-safety-one",
    ],
  };
  if (results[p.kind] && !results[p.kind]!.includes(p.result))
    throw new Error("Ergebnis passt nicht zum Playtyp.");
  if (p.airYards != null && !Number.isFinite(p.airYards))
    throw new Error("Air Yards prüfen.");
  if (p.creditedYards != null && !p.fairCatchKick) {
    if (!Number.isInteger(p.creditedYards))
      throw new Error("Statistik-Yards prüfen.");
    p.yards = p.creditedYards;
  }
  if (p.kind === "sack" && p.yards >= 0 && !p.autoYardsPending)
    throw new Error("Ein Sack erfordert Yardverlust. An der Line einen Lauf erfassen.");
  if (p.pressureGrounding && (p.kind !== "sack" || p.result !== "normal" || p.assist))
    throw new Error("Erzwungenes Grounding als Sack ohne Assist erfassen.");
  if (p.measurePunt && p.creditedYards == null)
    p.yards = measuredPunt(before, p) ?? p.yards;
  if (
    (p.kind === "pass" && ["incomplete", "interception"].includes(p.result)) ||
    p.kind === "spike"
  )
    p.yards = 0;
  if (
    p.kind === "wildsnap" &&
    !["fumble", "fumble-kept", "fumble-touchback"].includes(p.result)
  )
    p.result = "fumble-kept";
  const blockRush = rushAfterBlock(p);
  if (p.blockRunFrom != null && (blockRush == null || p.recoveryTeam !== team ||
    !Number.isInteger(p.blockRunFrom) || p.blockRunFrom < 0 || p.blockRunFrom > before.ball))
    throw new Error("Lauf nach Block muss an oder hinter der Line beginnen.");
  if (p.blockType && (p.result !== "blocked" || !["punt", "fieldgoal"].includes(p.kind) ||
    !p.recoveryTeam || (p.recoveryTeam === team && p.returns?.length)))
    throw new Error("Recovery nach Block prüfen.");
  if (p.blockType === "teammate") {
    if (p.kind !== "punt") throw new Error("Recovery nach Block prüfen.");
    p.blockedBy = "";
  }
  const scrim = scrimmageKinds.includes(p.kind);
  const end = before.ball + p.yards;
  if (p.result === "fumble" && p.recoveryAtEnd && !p.returns?.length)
    p.returnSpot = effectiveReturnSpot(p, before);
  if (scrim && (end < 0 || end > 100))
    throw new Error("Endpunkt außerhalb des Feldes.");
  if (
    ["punt", "fieldgoal", "penalty"].includes(p.kind) &&
    (p.yards < (p.kind === "punt" ? -before.ball : 0) || p.yards > 110)
  )
    throw new Error("Distanz prüfen.");
  if (
    (p.laterals?.length || 0) &&
    (!scrim || ["interception", "incomplete"].includes(p.result))
  )
    throw new Error("Laterals benötigen einen Lauf oder vollständigen Pass.");
  for (const l of p.laterals || [])
    if (!l.player || !Number.isInteger(l.yards))
      throw new Error("Lateral-Spieler und Yards ergänzen.");
  const originalTurnover =
    ["interception", "fumble", "fumble-touchback"].includes(p.result) && scrim;
  let turnover = originalTurnover;
  let touchdown = scrim && !turnover && end === 100;
  let safety = scrim && !turnover && end === 0;
  let firstDown =
    scrim && !turnover && !before.goalToGo && p.yards >= before.distance;
  let scoringTeam: Team | undefined = touchdown
    ? team
    : safety
      ? other(team)
      : undefined;
  let countsStats = p.kind !== "penalty";
  let penaltyFirstDowns = 0;
  let returnPenaltyFirstDowns = 0;
  let conversionEligible = true;
  const switchTo = (owner: Team, spot: number) => {
    s.possession = owner;
    s.ball = spot;
    s.phase = "scrimmage";
    s.drive = before.drive + 1;
    newSeries(s);
  };
  if (scrim) {
    s.ball = end;
    if (touchdown) {
      s[team] += 6;
      s.phase = "try";
      s.ball = 97;
    } else if (safety) {
      s[other(team)] += 2;
      s.phase = "kickoff";
      s.ball = 20;
      s.freeKick = true;
    } else if (turnover)
      switchTo(
        other(team),
        p.result === "fumble-touchback" ? 20 : p.returnSpot,
      );
    else if (firstDown) newSeries(s);
    else if (before.down === 4) switchTo(other(team), 100 - end);
    else {
      s.down++;
      s.distance = before.distance - p.yards;
    }
  } else if (["pat", "two"].includes(p.kind)) {
    if (p.result === "good") {
      s[team] += p.kind === "pat" ? 1 : 2;
      scoringTeam = team;
    }
    if (p.result === "defensive-two") {
      s[other(team)] += 2;
      scoringTeam = other(team);
    }
    if (p.result === "safety-one") {
      s[other(team)] += 1;
      scoringTeam = other(team);
    }
    if (p.result === "offensive-safety-one") {
      s[team] += 1;
      scoringTeam = team;
    }
    s.phase = "kickoff";
    s.ball = 35 + (s.pendingKickoff || 0);
    s.pendingKickoff = 0;
  } else if (p.kind === "fieldgoal" && p.result === "good") {
    s[team] += 3;
    scoringTeam = team;
    s.phase = "kickoff";
    s.ball = 35;
  } else if (["punt", "kickoff", "fieldgoal"].includes(p.kind)) {
    if (p.result === "blocked" && p.kind === "punt") {
      p.puntTeam = true;
    }
    if (p.result === "onside") {
      if (p.kind !== "kickoff" || !p.recoveryTeam)
        throw new Error("Onside-Recovery zuordnen.");
      switchTo(p.recoveryTeam, p.returnSpot);
    } else if (p.result === "muff") {
      if (!p.recoveryTeam) throw new Error("Recovery-Team auswählen.");
      if (p.muffSpot != null && (!Number.isInteger(p.muffSpot) || p.muffSpot < 0 || p.muffSpot > 99))
        throw new Error("Erste Berührung prüfen.");
      if (p.recoveryTeam === team && p.kind !== "kickoff" &&
        (p.muffSpot == null ? p.returnSpot : 100 - p.muffSpot) <= before.ball)
        throw new Error("Muff: Erste Berührung jenseits der Line erfassen.");
      if (p.returns?.length) throw new Error("Beim Muff erste Berührung und Endpunkt verwenden.");
      if (p.returnSpot === 100) {
        scoringTeam = p.recoveryTeam;
        s.possession = scoringTeam;
        s[scoringTeam] += 6;
        touchdown = true;
        s.phase = "try";
        s.ball = 97;
      } else switchTo(p.recoveryTeam, p.returnSpot);
    } else if (p.result === "blocked" && p.recoveryTeam === team) {
      s.ball = p.returnSpot;
      // A kick downed by the kickers beyond the line belongs to the receiving
      // team. A catch attempt by the receivers beyond the line is a muff.
      if ((blockDistance(before, p) ?? 0) > 0) {
        const spot = p.kind === "fieldgoal" ? Math.max(20, 100 - before.ball) : Math.max(1, 100 - s.ball);
        switchTo(other(team), spot);
      } else if (s.ball === 100) {
        if (blockRush != null && !before.goalToGo) firstDown = true;
        s[team] += 6;
        touchdown = true;
        scoringTeam = team;
        s.phase = "try";
        s.ball = 97;
      } else if (s.ball >= before.ball + before.distance) {
        if (blockRush != null && !before.goalToGo) firstDown = true;
        newSeries(s);
      }
      else if (before.down === 4) switchTo(other(team), 100 - s.ball);
      else {
        s.down++;
        s.distance = before.distance + before.ball - s.ball;
      }
    } else if (p.result === "touchback")
      switchTo(other(team), p.kind === "kickoff" && !before.freeKick ? 25 : 20);
    else if (p.result === "faircatch") {
      const spot = p.fairCatchSpot ?? p.returnSpot;
      if (!Number.isInteger(spot) || spot < 0 || spot > 99)
        throw new Error("Fair-Catch-Spot prüfen.");
      switchTo(
        other(team),
        p.kind === "kickoff" && !before.freeKick && spot < 25
          ? 25
          : Math.max(1, spot),
      );
    } else
      switchTo(
        other(team),
        effectiveReturnSpot(p, before),
      );
    s.freeKick = false;
  }
  const legs = p.returns || [];
  if (legs.length) {
    if (
      !(
        originalTurnover || ["punt", "kickoff", "fieldgoal"].includes(p.kind)
      ) ||
      [
        "touchback",
        "faircatch",
        "downed",
        "out",
        "onside",
        "fumble-touchback",
        "good",
      ].includes(p.result)
    )
      throw new Error("Return passt nicht zum Ergebnis.");
    let previous: ReturnLeg | undefined;
    for (const leg of legs) {
      if (!validEndZone(leg, previous)) throw new Error("Endzonenentscheidung und Return-Spots prüfen.");
      if (
        ![leg.from, leg.to].every(
          (n) => Number.isInteger(n) && n >= 0 && n <= 100,
        )
      )
        throw new Error("Return-Spots müssen zwischen 0 und 100 liegen.");
      if (previous) {
        if (previous.to === 100 || previous.to === 0)
          throw new Error("Nach einem Score ist kein Return möglich.");
        if (
          leg.team !== previous.team &&
          (!previous.fumbled || leg.type !== "fumble")
        )
          throw new Error("Ein weiterer Ballwechsel benötigt einen Fumble.");
        if (
          leg.from !==
          (leg.team === previous.team ? previous.to : 100 - previous.to)
        )
          throw new Error("Die Return-Spots müssen aneinander anschließen.");
        if (
          leg.team === previous.team &&
          leg.type !== "lateral" &&
          !previous.fumbled
        )
          throw new Error("Weitergabe als Lateral markieren.");
      } else {
        const type =
          p.result === "interception"
            ? "interception"
            : originalTurnover
              ? "fumble"
              : p.kind;
        if (leg.team !== other(team) || leg.type !== type)
          throw new Error(
            "Ersten Return dem empfangenden Team und passenden Typ zuordnen.",
          );
      }
      previous = leg;
    }
    const last = legs.at(-1)!;
    if (last.fumbled)
      throw new Error("Recovery nach dem letzten Fumble ergänzen.");
    switchTo(last.team, Math.max(1, Math.min(99, returnEnd(last))));
    if (last.to === 100) {
      s[last.team] += 6;
      scoringTeam = last.team;
      touchdown = true;
      s.phase = "try";
      s.ball = 97;
    }
    if (last.to === 0 && !last.endZone) {
      s[other(last.team)] += 2;
      scoringTeam = other(last.team);
      safety = true;
      s.phase = "kickoff";
      s.ball = 20;
      s.freeKick = true;
    }
    firstDown = false;
  }
  if (p.kind === "penalty" && !p.penalties?.length)
    p.penalties = [
      {
        name: p.note || "Strafe",
        team: p.penaltyTeam,
        status: "accepted",
        timing: "live",
        spot: "previous",
        foulSpot: before.ball,
        yards: p.yards,
        halfDistance: false,
        mode: p.penaltyMode,
        keepStats: false,
        safety: false,
      },
    ];
  if (p.kind === "grounding") {
    // Older unassigned records do not identify a passer or a defender.
    p.player = "";
    p.penalties = [
      {
        name: "Intentional Grounding",
        team,
        status: "accepted",
        timing: "live",
        spot: "end",
        foulSpot: end,
        yards: 0,
        halfDistance: false,
        mode: "next",
        keepStats: true,
        safety: false,
      },
      ...(p.penalties || []),
    ];
  }
  const fouls = p.penalties || [];
  const otChanged = !!before.overtime && (originalTurnover || legs.length > 0);
  const otCancelFouls =
    otChanged &&
    fouls.some(
      (f) => f.team !== team && f.afterChange && f.status === "offsetting",
    ) &&
    !fouls.some(
      (f) =>
        f.team !== team &&
        !f.afterChange &&
        f.timing === "live" &&
        f.status !== "declined",
    );
  const deferred: Penalty[] = [];
  const otHandled = new Set<Penalty>();
  for (const f of fouls) {
    if (!before.overtime || f.status === "declined" || f.timing === "before") continue;
    if (f.afterChange && !otChanged)
      throw new Error(
        "Foul nach Ballwechsel benötigt einen Return oder Turnover.",
      );
    if (
      (otChanged && f.afterChange) ||
      otCancelFouls ||
      (f.timing === "dead" &&
        (otChanged || s.possession !== team || s.phase !== "scrimmage"))
    ) {
      otHandled.add(f);
      if (f.timing === "live" && scoringTeam === f.team) {
        s.home = before.home;
        s.away = before.away;
        scoringTeam = undefined;
        touchdown = safety = false;
      }
      if (f.carryOver || f.timing === "dead") deferred.push(f);
      else f.status = "declined";
    }
  }
  const offset = fouls.some(
    (f) => !otHandled.has(f) && f.status === "offsetting",
  );
  const nullified =
    beforeSnap || offset ||
    fouls.some(
      (f) =>
        !otHandled.has(f) &&
        f.status === "accepted" &&
        f.timing === "live" &&
        !f.keepStats,
    );
  if (nullified) {
    s = clone(before);
    // The election must precede the ready for play. A foul on a normal snap
    // cannot open another opportunity to elect a kick (AR 2-16-11 III).
    delete s.fairCatchLine;
    countsStats = false;
    firstDown = touchdown = safety = turnover = false;
    scoringTeam = undefined;
    conversionEligible = false;
  }
  for (const f of fouls) {
    if (
      !Number.isInteger(f.yards) ||
      f.yards < 0 ||
      f.yards > 99 ||
      !Number.isInteger(f.foulSpot) ||
      f.foulSpot < 0 ||
      f.foulSpot > 100
    )
      throw new Error("Straf-Yards oder Enforcement-Spot prüfen.");
    if (
      otHandled.has(f) ||
      f.status !== "accepted" ||
      (offset && f.timing === "live")
    )
      continue;
    if (f.safety) {
      s[other(f.team)] += before.phase === "try" ? 1 : 2;
      scoringTeam = other(f.team);
      safety = true;
      s.possession = before.phase === "try" ? team : f.team;
      s.phase = "kickoff";
      s.ball = before.phase === "try" ? 35 : 20;
      s.freeKick = before.phase !== "try";
      continue;
    }
    if (f.spot === "kickoff") {
      s.pendingKickoff =
        (s.pendingKickoff || 0) + (f.team === team ? -f.yards : f.yards);
      if (s.phase === "kickoff") {
        s.ball += s.pendingKickoff;
        s.pendingKickoff = 0;
      }
      continue;
    }
    // On fourth down the unpenalized result may already have handed the ball
    // over. Enforce a live foul on the running play before adjudicating downs.
    if (scrim && before.down === 4 && !turnover && !touchdown && !safety &&
      f.timing === "live" && !f.afterChange && s.possession !== team) {
      s.possession = team;
      s.ball = end;
      s.drive = before.drive;
      s.down = before.down + 1;
    }
    const owner = f.spot === "end" ? s.possession : team;
    let spot =
      f.spot === "previous"
        ? before.ball
        : f.spot === "foul"
          ? f.foulSpot
          : s.ball;
    const affectsDown = f.timing !== "dead";
    const lineToGain = affectsDown
      ? before.ball + before.distance
      : s.ball + s.distance;
    if (f.halfDistance) {
      const hasLine = affectsDown ? before.phase === "scrimmage" : s.phase === "scrimmage";
      const startsSeries = f.mode === "first" || (f.spot === "end" && s.drive !== before.drive);
      f.yards = halfDistanceYards(spot, f.team === owner, hasLine ? lineToGain : undefined, startsSeries);
    }
    const next = spot + (f.team === owner ? -f.yards : f.yards);
    if (next <= 0 || next >= 100)
      throw new Error(
        "Strafe endet an einer Goalline. Half-Distance oder Safety wählen.",
      );
    s.ball = next;
    s.possession = owner;
    // A live kicking-team foul enforced at the dead-ball spot leaves the
    // receiving team's new series intact. It does not create another kick.
    if (f.spot === "end" && (!affectsDown ||
      (f.keepStats && s.drive !== before.drive && s.phase === "scrimmage"))) {
      // The try or ensuing kick has no line to gain. A dead-ball foul
      // enforced there must never generate another offensive first down.
      if (s.phase !== "scrimmage") continue;
      if (s.drive !== before.drive) {
        // NCAA Statistics Manual 1-6, A.R. 2. Establish the new series at
        // the enforced spot. A return itself never earns a first down.
        if (f.mode === "first" && f.team !== owner) {
          if (owner === team) penaltyFirstDowns++;
          else returnPenaltyFirstDowns++;
        }
        newSeries(s);
        continue;
      }
    }
    if (before.phase !== "scrimmage") {
      if (affectsDown) s.phase = before.phase;
      if (before.phase === "try" && f.team === team && f.mode === "loss") {
        s.phase = "kickoff";
        s.ball = 35;
      }
      continue;
    }
    if (affectsDown && !touchdown) s.phase = "scrimmage";
    if (f.mode === "first" || next >= lineToGain) {
      if (f.team !== owner) penaltyFirstDowns++;
      newSeries(s);
    } else {
      s.distance = Math.min(100 - next, lineToGain - next);
      if (affectsDown) {
        if (f.mode === "repeat") s.down = before.down;
        else if (f.mode === "loss") s.down = before.down + 1;
        if (s.down > 4) switchTo(other(owner), 100 - next);
      }
    }
    if (affectsDown && f.team === team) firstDown = false;
    // A counted, short attempt followed by a defensive foul is still a
    // failed conversion. No attempt is charged for a repeated down after
    // an offensive foul enforced beyond the line (Basic Interpretations 8).
    if (affectsDown && !countsStats && penaltyFirstDowns) conversionEligible = false;
    if (f.team === team && f.mode === "repeat" && spot > before.ball &&
      s.down === before.down && !firstDown && !touchdown) conversionEligible = false;
  }
  // The official's untimed-down ruling is explicit, since enforcement exceptions matter.
  s.clock = before.overtime ? 0 : before.clock - p.elapsed;
  s.untimed = !before.overtime && s.clock === 0 && !!p.untimedAfter;
  if (!before.overtime && s.phase === "scrimmage") {
    const enforced = fouls.some((f) => f.status === "accepted" && f.spot !== "kickoff");
    if (!nullified && p.result === "faircatch" && s.possession === other(team)) {
      s.fairCatchLine = enforced ? s.ball : p.fairCatchSpot ?? p.returnSpot;
      if (enforced) newSeries(s);
    } else if (p.fairCatchKick && nullified && s.possession === team) {
      s.fairCatchLine = enforced ? s.ball : before.fairCatchLine;
    }
  }
  if (touchdown && regulationTry(s) === "omit") s.ended = true;
  if (before.overtime && !offset) {
    const defensiveScore =
      before.phase !== "try" &&
      scoringTeam !== undefined &&
      scoringTeam !== team;
    const possessionEnded =
      (before.phase === "try" && s.phase !== "try") ||
      (!nullified && (s.phase === "kickoff" || (turnover && !touchdown))) ||
      s.possession !== team ||
      safety;
    const walkOffTD =
      touchdown && before.overtime.series === 2 && s[team] > s[other(team)];
    if (defensiveScore || walkOffTD) s.ended = true;
    else if (possessionEnded) finishOT(s, before, false);
  }
  for (const f of deferred) {
    if (s.ended) continue;
    // Rule 3-1-3g: qualifying penalties move the succeeding play, not the return spot.
    if (f.halfDistance)
      f.yards = halfDistanceYards(s.ball, f.team === s.possession, undefined, s.phase === "scrimmage");
    s.ball += f.team === s.possession ? -f.yards : f.yards;
    if (s.ball <= 0 || s.ball >= 100)
      throw new Error("OT-Strafe: Half Distance prüfen.");
    newSeries(s);
  }
  if (p.pressureGrounding && countsStats && !p.autoYardsPending && !p.penalties?.some((f) =>
    f.name === "Intentional Grounding" && f.yards === 0 && f.status === "accepted")) {
    // Section 3, article 10. The sack already consumed a down, moved the
    // ball and (in the end zone) scored the safety. Charge zero penalty yards.
    p.penalties = [{
      name: "Intentional Grounding", team, status: "accepted", timing: "live", spot: "end",
      foulSpot: end, yards: 0, halfDistance: false, mode: "next", keepStats: true, safety,
    }, ...(p.penalties ?? [])];
  }
  // A fresh play clock starts at the configured interval for the next snap.
  delete s.playClock;
  if (s.phase !== before.phase || s.phase === "kickoff" || s.overtime?.series !== before.overtime?.series) {
    s.hash = "middle";
  } else if (s.possession !== before.possession && s.hash && s.hash !== "middle") {
    s.hash = s.hash === "left" ? "right" : "left";
  }
  return {
    ...p,
    id,
    before: clone(before),
    after: s,
    countsStats,
    firstDown,
    penaltyFirstDowns,
    returnPenaltyFirstDowns: returnPenaltyFirstDowns || undefined,
    touchdown,
    safety,
    turnover,
    scoringTeam,
    conversionEligible,
    ruleset: RULESET,
    success:
      countsStats &&
      (scrim || blockRush != null) &&
      !turnover &&
      (blockRush == null ? p.yards : p.returnSpot - before.ball) >=
        before.distance *
          (before.down === 1 ? 0.5 : before.down === 2 ? 0.7 : 1),
    explosive: countsStats && (scrim || blockRush != null) &&
      (blockRush ?? p.yards) >= (p.kind === "pass" ? 20 : 10),
  };
}
export function specialTeamsStats(plays: Play[], team: Team) {
  const events = statisticalPlays(plays).filter(
    (p) => p.before.phase !== "try",
  );
  const punts = events.filter(
    (p) => p.before.possession === team && p.kind === "punt",
  );
  const returns = events.flatMap(creditedReturns);
  const puntYards = punts.reduce((n, p) => n + p.yards, 0);
  const returnedYards = returnYards(punts, other(team), "punt");
  const touchbacks = punts.filter((p) => p.result === "touchback").length;
  return {
    punts: punts.length,
    unmeasuredPunts: punts.filter(distanceUnknown).length,
    puntYards,
    puntNet:
      punts.length &&
      punts.every((p) => !distanceUnknown(p) && (p.result !== "normal" || !!p.returns?.length) &&
        (p.result !== "muff" || p.muffSpot != null || p.muffNoReturn))
        ? (
            (puntYards -
              returnedYards -
              20 * touchbacks) /
            punts.length
          ).toFixed(1)
        : "—",
    inside20: punts.filter(insideTwenty).length,
    touchbacks,
    puntReturns: returns.filter((r) => r.team === team && r.type === "punt")
      .length,
    puntReturnYards: returnYards(events, team, "punt"),
    kickReturns: returns.filter((r) => r.team === team && r.type === "kickoff")
      .length,
    kickReturnYards: returnYards(events, team, "kickoff"),
    fieldGoalMiscYards: returnYards(events, team, "fieldgoal") +
      events.filter((p) => p.kind === "fieldgoal" && p.before.possession === team && p.recoveryTeam === team)
        .reduce((n, p) => n + Math.min(0, blockDistance(p.before, p) ?? 0), 0),
    intReturnYards: returnYards(events, team, "interception"),
    fumbleReturnYards: returnYards(events, team, "fumble"),
    returnTD: events.filter(
      (p) => p.touchdown && p.scoringTeam === team && creditedReturns(p).some(
        (leg) => leg.team === team && leg.to === 100 && !leg.fumbled,
      ),
    ).length,
  };
}
function returnYards(plays: Play[], team: Team, type: ReturnLeg["type"]) {
  let total = 0;
  for (const p of plays) {
    let category: ReturnLeg["type"] | undefined;
    for (const r of creditedReturns(p)) {
      if (r.type !== "lateral") category = r.type;
      if (r.team === team && category === type) total += r.to - r.from;
    }
  }
  return total;
}
export function individualYards(p: Play, number: string): number {
  const rush = rushAfterBlock(p);
  if (rush != null) return p.recoveredBy === number ? rush : 0;
  const original = p.kind === "pass" ? p.target : p.player;
  const laterals = p.laterals || [];
  const recovered = recoveryYards(p);
  return (
    (original === number
      ? p.yards - recovered - laterals.reduce((n, l) => n + l.yards, 0)
      : 0) +
    (p.recoveredBy === number ? recovered : 0) +
    laterals.filter((l) => l.player === number).reduce((n, l) => n + l.yards, 0)
  );
}
// Statistics Manual, basic interpretations 9. On kickoffs the receiving
// team's possession time starts at the kick. Other returns belong to the
// team that initiated the down until the ball becomes dead.
export function possessionTeam(p: Play): Team | undefined {
  if (p.autoYardsPending || p.before.overtime || p.before.untimed ||
    p.before.phase === "try" || p.before.clock <= 0 ||
    p.penalties?.some((penalty) => penalty.timing === "before")) return;
  return p.kind === "kickoff" ? other(p.before.possession) : p.before.possession;
}

export function possessionPlays(plays: Play[], team: Team) {
  return plays.filter((p) => possessionTeam(p) === team);
}

export function timeRecorded(play: Play) {
  return play.elapsed > 0 || !!play.elapsedRecorded;
}

export function acceptedPenalties(play: Play, team: Team) {
  if (play.autoYardsPending) return [];
  if (!play.penalties?.length)
    return play.kind === "penalty" && play.penaltyTeam === team ? [{ yards: play.yards }] : [];
  const offset = play.penalties.some((f) => f.status === "offsetting");
  return play.penalties.filter((f) =>
    f.status === "accepted" && f.team === team && !(offset && f.timing === "live"));
}

// B.I. 13. A snap nullified by a penalty can still start or leave the red
// zone. Exclude kicks to start a possession, tries and unconfirmed yardage.
export function redZoneDrives(plays: Play[], team: Team) {
  const drives = new Set<number>();
  for (const p of plays) {
    if (p.autoYardsPending || p.before.phase !== "scrimmage" || p.before.possession !== team) continue;
    if (p.before.ball >= 80 || (p.after.phase === "scrimmage" && p.after.possession === team &&
      p.after.ball >= 80 && !p.turnover && p.after.drive === p.before.drive))
      drives.add(p.before.drive);
  }
  return drives;
}

export function redZonePlays(plays: Play[], team: Team) {
  const drives = redZoneDrives(plays, team);
  return plays.filter((p) => !p.autoYardsPending && p.before.phase === "scrimmage" &&
    p.before.possession === team && drives.has(p.before.drive));
}

/** A return can include a second, independent change of possession. */
export function turnoverCredit(play: Play, team: Team) {
  if (play.autoYardsPending || play.countsStats === false || play.before.phase === "try") return 0;
  let count = play.before.possession === team && play.turnover ? 1 : 0;
  if (play.before.possession !== team && (blockFumble(play) ||
    (play.result === "muff" && play.recoveryTeam === play.before.possession))) count++;
  for (const [i, leg] of (play.returns ?? []).entries())
    if (leg.team === team && leg.fumbled && play.returns?.[i + 1]?.team !== team) count++;
  return count;
}

export function firstDownCredit(play: Play, team: Team) {
  const offense = play.before.possession === team;
  const gained = !play.autoYardsPending && offense && play.firstDown ? 1 : 0;
  const penalty = play.autoYardsPending ? 0
    : (offense ? play.penaltyFirstDowns : play.returnPenaltyFirstDowns) ?? 0;
  return {
    rushing: play.kind === "pass" ? 0 : gained,
    passing: play.kind === "pass" ? gained : 0,
    penalty,
    total: gained + penalty,
  };
}

export function teamStats(plays: Play[], team: Team) {
  const all = statisticalPlays(plays).filter(
    (p) => p.before.possession === team && p.before.phase !== "try",
  );
  const scrim = all.filter((p) => scrimmageKinds.includes(p.kind) || rushAfterBlock(p) != null);
  const passing = all.filter((p) => p.kind === "pass" || p.kind === "spike");
  const rushing = all.filter((p) =>
    ["run", "sack", "kneel", "grounding", "wildsnap"].includes(p.kind) || rushAfterBlock(p) != null,
  );
  const complete = passing.filter(
    (p) =>
      p.result !== "incomplete" &&
      p.result !== "interception" &&
      p.kind !== "spike",
  );
  const sum = (list: Play[]) => list.reduce((n, p) => n + (rushAfterBlock(p) ?? p.yards), 0);
  const third = scrim.filter(
    (p) => p.before.down === 3 && p.conversionEligible !== false,
  );
  const fourth = scrim.filter(
    (p) => p.before.down === 4 && p.conversionEligible !== false,
  );
  const rz = redZoneDrives(plays, team);
  const rzScored = new Set(
    all
      .filter(
        (p) =>
          p.before.phase === "scrimmage" && rz.has(p.before.drive) &&
          ((p.touchdown && (!p.scoringTeam || p.scoringTeam === team)) ||
            (p.kind === "fieldgoal" && p.result === "good")),
      )
      .map((p) => p.before.drive),
  );
  const yards = sum(scrim),
    passYards = sum(complete),
    interceptions = passing.filter((p) => p.result === "interception").length,
    passTD = complete.filter(
      (p) => p.touchdown && (!p.scoringTeam || p.scoringTeam === team),
    ).length;
  const penalties = plays.flatMap((p) => acceptedPenalties(p, team));
  const special = specialTeamsStats(plays, team);
  const timed = possessionPlays(plays, team);
  const first = { rushing: 0, passing: 0, penalty: 0 };
  for (const play of plays) {
    const credit = firstDownCredit(play, team);
    first.rushing += credit.rushing;
    first.passing += credit.passing;
    first.penalty += credit.penalty;
  }
  return {
    plays: scrim.length,
    yards,
    passYards,
    rushYards: sum(rushing),
    rushAttempts: rushing.length,
    attempts: passing.length,
    completions: complete.length,
    interceptions,
    firstDowns: first.rushing + first.passing + first.penalty,
    rushingFirstDowns: first.rushing,
    passingFirstDowns: first.passing,
    penaltyFirstDowns: first.penalty,
    thirdAttempts: third.length,
    thirdMade: third.filter(
      (p) =>
        p.firstDown ||
        (p.touchdown && (!p.scoringTeam || p.scoringTeam === team)),
    ).length,
    fourthAttempts: fourth.length,
    fourthMade: fourth.filter(
      (p) =>
        p.firstDown ||
        (p.touchdown && (!p.scoringTeam || p.scoringTeam === team)),
    ).length,
    success: scrim.length
      ? Math.round((scrim.filter((p) => p.success).length / scrim.length) * 100)
      : 0,
    explosive: scrim.filter((p) => p.explosive).length,
    turnovers: plays.reduce((n, play) => n + turnoverCredit(play, team), 0),
    fumbles:
      all.filter((p) =>
        ["fumble", "fumble-kept", "fumble-touchback"].includes(p.result),
      ).length +
      statisticalPlays(plays)
        .flatMap((p) => p.returns || [])
        .filter((r) => r.team === team && r.fumbled).length +
      statisticalPlays(plays).filter((p) => p.before.possession !== team && (p.result === "muff" || blockFumble(p))).length,
    sacks: all.filter((p) => p.kind === "sack" && p.yards < 0).length,
    penaltyCount: penalties.length,
    penaltyYards: penalties.reduce((n, p) => n + p.yards, 0),
    ...special,
    possession: timed.reduce((n, p) => n + p.elapsed, 0),
    timePlays: timed.length,
    timeRecorded: timed.filter(timeRecorded).length,
    timeEstimated: timed.filter((play) => timeRecorded(play) && play.timeEstimated).length,
    redzone: rz.size,
    redzoneScored: rzScored.size,
    ypp: scrim.length ? (yards / scrim.length).toFixed(1) : "0.0",
    rating: passing.length
      ? (
          (8.4 * passYards +
            100 * complete.length +
            330 * passTD -
            200 * interceptions) /
          passing.length
        ).toFixed(1)
      : "—",
  };
}
export function makeDemo(): Play[] {
  let state = initialState();
  const result: Play[] = [];
  const add = (kind: Kind, yards: number, extra: Partial<PlayInput> = {}) => {
    const index = result.length;
    const scrimmage = ["run", "pass", "sack"].includes(kind);
    const stopped = scrimmage && state.ball + yards < 100 && extra.result !== "incomplete";
    const defender = state.possession === "home" ? "44" : "54";
    const play = applyPlay(
      state,
      {
        ...blankInput(),
        kind,
        yards,
        direction: scrimmage ? ["Links", "Mitte", "Rechts"][index % 3]! : "Nicht erfasst",
        formation: scrimmage ? ["Shotgun", "Trips Right", "Pistol", "Shotgun"][index % 4]! : "",
        personnel: scrimmage ? (index % 3 ? "11" : "12") : "",
        concept: kind === "run" ? (index % 2 ? "Power" : "Inside Zone") :
          kind === "pass" ? (index % 2 ? "Mesh" : "Flood") : "",
        alignment: scrimmage ? (index % 2 ? "4–2–5" : "3–4") : "",
        coverage: scrimmage ? (index % 3 ? "Cover 3" : "Cover 1") : "",
        coverageType: scrimmage ? (index % 3 ? "Zone" : "Man") : "",
        tackler: stopped ? defender : "",
        breakup: extra.result === "incomplete" && index % 2 === 0 ? defender : "",
        hurry: extra.result === "incomplete" && index % 2 !== 0 ? defender : "",
        player: kind === "run" ? "22" : "",
        target: kind === "pass" ? "81" : "",
        airYards: kind === "pass" && extra.result !== "incomplete" ? Math.round(yards * 0.65) : null,
        elapsed: kind === "pat" ? 0 : 27,
        ...extra,
      },
      `demo-${result.length}`,
    );
    result.push(play);
    state = play.after;
  };
  add("run", 6);
  add("pass", 17, { player: "12", target: "81" });
  add("run", 4);
  add("pass", 0, { player: "12", result: "incomplete" });
  add("pass", 23, { player: "12", target: "11" });
  add("run", 8);
  add("pass", 17, { player: "12", target: "81" });
  add("pat", 0, { player: "3", result: "good" });
  add("kickoff", 0, { player: "3", result: "touchback", elapsed: 0 });
  add("run", 12, { player: "24" });
  add("pass", 28, { player: "7", target: "10" });
  add("run", 7, { player: "24" });
  add("pass", 28, { player: "7", target: "18" });
  add("pat", 0, { player: "9", result: "good" });
  add("kickoff", 0, { player: "9", result: "touchback", elapsed: 0 });
  add("run", 9);
  add("run", 12);
  add("pass", 0, { player: "12", result: "incomplete" });
  add("sack", -5, { player: "12" });
  add("pass", 32, { player: "12", target: "11" });
  add("run", 11);
  add("pass", 16, { player: "12", target: "81" });
  add("pat", 0, { player: "3", result: "good" });
  add("kickoff", 0, { player: "3", result: "touchback", elapsed: 0 });
  add("run", 3, { player: "24" });
  add("pass", 0, { player: "7", target: "10", result: "incomplete" });
  add("pass", 0, { player: "7", target: "10", result: "incomplete" });
  add("punt", 42, { player: "9", returnSpot: 35 });
  add("pass", 12, { player: "12", target: "81" });
  add("run", 5);
  return result;
}

export function filterHalf(
  plays: Play[],
  half: "all" | "first" | "second" | "ot",
): Play[] {
  return half === "all"
    ? plays
    : plays.filter((p) =>
        half === "ot"
          ? !!p.before.overtime
          : half === "first"
            ? p.before.quarter <= 2
            : p.before.quarter >= 3 && p.before.quarter <= 4,
      );
}

export function defensiveCredits(plays: Play[], team: Team, number: string) {
  const events = statisticalPlays(plays).filter(
    (p) => p.before.possession !== team && p.before.phase !== "try",
  );
  const losses = events.filter((p) => tackleLoss(p) > 0);
  const sacks = losses.filter((p) => p.kind === "sack");
  const share = (p: Play) =>
    p.tackler === number ? (p.assist ? 0.5 : 1) : p.assist === number ? 0.5 : 0;
  return {
    hurries: events.filter((p) => p.hurry === number).length,
    blocks: events.filter(
      (p) => p.blockedBy === number && p.result === "blocked",
    ).length,
    solo: events.filter((p) => p.tackler === number && !p.assist).length,
    assists: events.filter(
      (p) => p.assist === number || (p.tackler === number && p.assist),
    ).length,
    sacks: sacks.reduce((n, p) => n + share(p), 0),
    sackYards: sacks.reduce((n, p) => n + lossYards(p, number), 0),
    tfl: losses.reduce((n, p) => n + share(p), 0),
    tflYards: losses.reduce((n, p) => n + lossYards(p, number), 0),
    interceptions: events.filter(
      (p) => p.result === "interception" && p.interceptor === number,
    ).length,
    forced: events.filter(
      (p) =>
        ["fumble", "fumble-kept", "fumble-touchback"].includes(p.result) &&
        p.forcedBy === number,
    ).length,
    recoveries: events.filter(
      (p) => p.result === "fumble" && p.recoveredBy === number,
    ).length,
    breakups: events.filter((p) => passBreakup(p, number)).length,
  };
}

import { fumbler, sameFumbler } from "./fumbles";
import { clearTryDetails, defensiveAttempt } from "./conversions";
import type { PlayInput, Team } from "./game";

export type Credit = "tackler" | "assist" | "hurry" | "breakup" | "secondBreakup" | "interceptor" | "forcedBy" | "recoveredBy" | "blockedBy" | "muffedBy" | "tryReturner";

export const creditLabels: Record<Credit, string> = {
  tackler: "Tackler",
  assist: "Assist",
  hurry: "QB Hurry",
  breakup: "Pass Breakup durch",
  secondBreakup: "Zweiter Pass Breakup",
  interceptor: "Interception durch",
  forcedBy: "Forced Fumble durch",
  recoveredBy: "Recovery durch",
  blockedBy: "Block durch",
  muffedBy: "Muff durch",
  tryReturner: "Try-Return durch",
};

export function completedPass(play: PlayInput) {
  return play.kind === "pass" && !play.throwaway && !["incomplete", "interception"].includes(play.result);
}

export function creditFields(play: PlayInput): Credit[] {
  const keys: Credit[] = [];
  if (play.kind === "run" || play.kind === "sack" || completedPass(play)) {
    keys.push("tackler");
    if (!play.pressureGrounding) keys.push("assist");
  }
  if (play.kind === "pass") {
    if (play.result === "interception") keys.push("interceptor");
    if (!play.throwaway && ["incomplete", "interception"].includes(play.result)) {
      keys.push("breakup");
      if (play.breakup) keys.push("secondBreakup");
    }
    keys.push("hurry");
  }
  if (["fumble", "fumble-kept", "fumble-touchback"].includes(play.result)) {
    keys.push("forcedBy");
    if (play.result !== "fumble-touchback" && play.keptFumble?.kind !== "out") keys.push("recoveredBy");
  }
  if ((play.result === "blocked" && play.blockType !== "teammate") ||
    (play.kind === "pat" && defensiveAttempt(play) === "kick")) keys.push("blockedBy");
  if (defensiveAttempt(play)) keys.push("tryReturner");
  if (play.result === "muff") keys.push("muffedBy");
  if (["blocked", "onside", "muff"].includes(play.result) &&
    ["kickoff", "punt", "fieldgoal"].includes(play.kind) &&
    (play.recoveryTeam || play.result === "blocked")) keys.push("recoveredBy");
  return keys;
}

export function creditTeam(play: PlayInput, possession: Team, field: Credit): Team {
  if (field === "recoveredBy") {
    if (play.result === "fumble-kept") return possession;
    if (play.recoveryTeam && ["muff", "blocked", "onside"].includes(play.result)) return play.recoveryTeam;
  }
  return possession === "home" ? "away" : "home";
}

// Use the same rules in capture and review. For example, changing a completion
// to an incompletion must not award a tackle or leave a hidden YAC value.
export function clearIncompatibleDetails(play: PlayInput) {
  clearTryDetails(play);
  if (play.kind !== "sack" || play.result !== "normal") play.pressureGrounding = undefined;
  const fields = creditFields(play);
  for (const key of Object.keys(creditLabels) as Credit[]) {
    if (!fields.includes(key) && play[key]) play[key] = "";
  }
  if (!play.assist) play.lossExtraToAssist = undefined;
  if (!completedPass(play)) play.airYards = null;
  if ((play.kind !== "pass" && play.tryType !== "pass") || play.throwaway) play.target = "";
  if (play.kind !== "run" && !completedPass(play)) play.laterals = [];
  if (!["run", "pass", "sack"].includes(play.kind)) play.direction = "Nicht erfasst";
  if (play.kind === "pass" && !completedPass(play)) play.yards = 0;
}

export function excludedNumbers(play: PlayInput, key: Credit) {
  if (key === "recoveredBy" && play.keptFumble?.kind === "teammate") return fumbler(play);
  if (key === "assist") return play.tackler;
  if (key === "breakup") return [play.interceptor, play.secondBreakup ?? ""].filter(Boolean);
  if (key === "secondBreakup") return [play.interceptor, play.breakup].filter(Boolean);
  return undefined;
}

export function creditError(play: PlayInput) {
  if (sameFumbler(play)) return "Für die Recovery einen anderen Spieler wählen.";
  const tips = [play.interceptor, play.breakup, play.secondBreakup].filter(Boolean);
  if (new Set(tips.map(Number)).size !== tips.length || (!play.breakup && play.secondBreakup))
    return "Für Interception und Pass Breakups verschiedene Spieler wählen.";
  if (play.tackler && play.assist && Number(play.tackler) === Number(play.assist))
    return "Tackler und Assist müssen verschiedene Spieler sein.";
  if (!play.tackler && play.assist)
    return "Bitte zuerst einen Tackler auswählen.";
  return "";
}

export function setCredit(play: PlayInput, key: Credit, value: string) {
  const old = play[key];
  play[key] = value;
  if (key === "tackler" && (!value || play.assist === value)) play.assist = "";
  if (key === "tackler" || key === "assist") play.lossExtraToAssist = undefined;
  if (key === "interceptor" && value) {
    if (value === play.breakup) play.breakup = "";
    if (value === play.secondBreakup) play.secondBreakup = undefined;
  }
  if (!play.breakup && play.secondBreakup) {
    play.breakup = play.secondBreakup;
    play.secondBreakup = undefined;
  }
  const first = play.returns?.[0];
  if (!first || (first.player && first.player !== old)) return;
  if ((key === "interceptor" && first.type === "interception") ||
    (key === "recoveredBy" && (first.type === "fumble" || play.result === "blocked"))) first.player = value;
}

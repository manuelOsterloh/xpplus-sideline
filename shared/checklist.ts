import { defensiveAttempt } from "./conversions";
import { possessionTeam, timeRecorded, type Play } from "./game";
import { distanceUnknown } from "./kicks";
import { completedPass } from "./play-details";

export const checkAreas = {
  player: "Spielernummern",
  kick: "Kicks & Returns",
  clock: "Spielzeiten",
  spot: "Ballposition",
} as const;
export type CheckArea = keyof typeof checkAreas;
export type ReviewSection = "main" | "details" | "ruling";
type Missing = { area: CheckArea; label: string; section: ReviewSection };

/** Optional follow-up work after a snap. No guessed tackles, air yards, or
 * receiver on a throwaway. A number without a profile is a valid assignment. */
export function missingDetails(p: Play): Missing[] {
  const gaps: Missing[] = [];
  function add(area: CheckArea, label: string, section: ReviewSection = "main") {
    gaps.push({ area, label, section });
  }
  if (p.autoYardsPending) {
    add("spot", "Ballposition");
    return gaps;
  }
  if (p.countsStats !== false) {
    if (!p.player) {
      if (p.kind === "run") add("player", "Ballträger");
      if (p.kind === "pass" || p.kind === "sack") add("player", "Quarterback");
      if (p.kind === "punt" && !p.puntTeam) add("player", "Punter");
      if (p.kind === "kickoff" || (!p.teamKick && (p.kind === "fieldgoal" || p.kind === "pat"))) add("player", "Kicker");
      if (p.tryType === "run") add("player", "Ballträger");
      if (p.tryType === "pass") add("player", "Quarterback");
    }
    if (p.kind === "two" && !p.tryType) add("player", "Lauf oder Pass");
    if (defensiveAttempt(p) && !p.tryReturner) add("player", "Try-Return durch", "details");
    if ((completedPass(p) || (p.tryType === "pass" && p.result === "good")) && !p.target) add("player", "Receiver");
    const first = p.returns?.[0];
    if (p.result === "interception" && !p.interceptor && !first?.player)
      add("player", "Interception durch", "details");
    if (p.result === "blocked" && p.blockType !== "teammate" && !p.blockedBy)
      add("player", "Block durch", "details");
    if (p.result === "muff" && !p.muffedBy) add("player", "Muff durch", "details");
    if (!p.recoveredBy && !first?.player && (p.keptFumble?.kind === "teammate" || p.blockRunFrom != null ||
      ["fumble", "muff", "onside"].includes(p.result)))
      add("player", "Recovery durch", "details");
    if (p.returns?.some((leg, i) => !leg.player && !leg.endZone && (i > 0 || !["interception", "fumble"].includes(p.result))))
      add("player", "Returner", "ruling");
    if (distanceUnknown(p)) add("kick", p.kind === "punt" ? "Punt-Yards" : "Kick-Distanz");
    if (p.result === "muff" && p.muffSpot == null && !p.muffNoReturn) add("kick", "Erste Berührung");
    if (p.result === "normal" && (p.kind === "punt" || p.kind === "kickoff") && !first)
      add("kick", "Return", "ruling");
  }
  if (!timeRecorded(p) && possessionTeam(p))
    add("clock", "Spielzeit (Sek.)", "details");
  return gaps;
}

/** Count affected plays, not fields. One pass may lack two numbers and a time. */
export function followUp(plays: Play[]) {
  const rows = new Map<string, Missing[]>();
  const counts: Record<CheckArea, number> = { player: 0, kick: 0, clock: 0, spot: 0 };
  for (const play of plays) {
    const gaps = missingDetails(play);
    if (!gaps.length) continue;
    rows.set(play.id, gaps);
    for (const area of new Set(gaps.map((gap) => gap.area))) counts[area]++;
  }
  return { rows, counts };
}

/** A single pass through the filtered log, starting with the tapped play.
 * Hold IDs only. A correction can rebuild every later play and its clock. */
export type ReviewQueue = {
  ids: string[];
  index: number;
  area: CheckArea | "all";
};

export function reviewQueue(plays: Play[], first: string, area: ReviewQueue["area"]): ReviewQueue | undefined {
  const ids = plays.filter(p => !p.autoYardsPending).map(p => p.id);
  const at = ids.indexOf(first);
  if (at < 0) return;
  return { ids: [...ids.slice(at), ...ids.slice(0, at)], index: 0, area };
}

export function nextReview(plays: Play[], queue?: ReviewQueue) {
  if (!queue || queue.index >= queue.ids.length - 1) return;
  const byId = new Map(plays.map(p => [p.id, p]));
  for (let index = queue.index + 1; index < queue.ids.length; index++) {
    const play = byId.get(queue.ids[index]!);
    if (!play || play.autoYardsPending) continue;
    const gap = missingDetails(play).find(item => queue.area === "all" || item.area === queue.area);
    if (gap) return { play, section: gap.section, queue: { ...queue, index } };
  }
}

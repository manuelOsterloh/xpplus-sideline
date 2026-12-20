import { returnEnd } from "./end-zone";
import { recoveryYards } from "./fumbles";
import { lossYards, tackleLoss } from "./defense";
import { defensiveAttempt } from "./conversions";
import { captureKind, clockLabel, kindLabel, other, spotLabel, type Play, type PlayInput, type State, type Team } from "./game";
import { translate, type MidfieldLocale } from "./i18n";
import { creditedReturns, distanceUnknown, rushAfterBlock } from "./kicks";
import { challengeLabels } from "./challenges";
import { creditFields, creditLabels, creditTeam, completedPass } from "./play-details";
import { describeCall } from "./playbook";
import type { LogEntry } from "./play-log";
import type { GameSnapshot, StoredPlayer } from "./storage";

type Teams = Pick<GameSnapshot["club"], "short" | "opponentShort">;

export function downText(down: number, locale: MidfieldLocale) {
  return locale === "en" ? ["1st", "2nd", "3rd", "4th"][down - 1] || String(down) : down + ".";
}

export function situationText(state: State, locale: MidfieldLocale) {
  if (state.ended) return "Final";
  if (state.phase === "kickoff") return "Kickoff";
  if (state.phase === "try") return "Conversion";
  return downText(state.down, locale) + " & " + (state.goalToGo ? "Goal" : state.distance);
}

export function periodText(state: State) {
  return state.overtime ? "OT" + state.overtime.round : "Q" + state.quarter;
}

export const resultLabels: Record<PlayInput["result"], string> = {
  normal: "Ballträger gestoppt",
  incomplete: "Incomplete",
  interception: "Interception",
  fumble: "Fumble · lost",
  "fumble-kept": "Fumble · own",
  good: "Good",
  missed: "Miss",
  touchback: "Touchback",
  faircatch: "Fair Catch",
  downed: "Downed",
  out: "Out",
  blocked: "Block",
  muff: "Muff",
  onside: "Onside",
  "fumble-touchback": "Fumble · TB",
  "defensive-two": "Defense +2",
  "safety-one": "Defense +1",
  "offensive-safety-one": "Offense +1",
};

export function resultText(play: PlayInput, locale: MidfieldLocale) {
  if (play.throwaway) return "Throwaway";
  if (play.result !== "normal") return translate(locale, resultLabels[play.result]);
  if (play.kind === "pass") return translate(locale, "Complete");
  if (play.kind === "punt" || play.kind === "kickoff") return "Return";
  if (play.kind === "run") return translate(locale, "Ballträger gestoppt");
  return translate(locale, kindLabel(captureKind(play)));
}

export function outcomeText(play: Play, locale: MidfieldLocale) {
  if (play.autoYardsPending) return translate(locale, "Ballposition offen");
  if (play.touchdown) return "Touchdown";
  if (play.safety) return "Safety";
  if (play.kickOut === "rekick") return "Re-Kick";
  if (play.countsStats === false) return translate(locale, play.penaltyFirstDowns ? "First Down durch Strafe" : "Kein Spielzug");
  if (play.turnover && play.result === "normal") return translate(locale, "Ballverlust");
  if (play.firstDown) return "First Down";
  return resultText(play, locale);
}

export function gainText(play: Play) {
  if (play.autoYardsPending || play.countsStats === false || distanceUnknown(play) || ["kickoff", "pat", "two"].includes(play.kind)) return "—";
  if (play.kind === "fieldgoal" || play.kind === "punt") return String(play.yards);
  return (play.yards > 0 ? "+" : "") + play.yards;
}

/** Short confirmation in the scoreboard. Never hide the next play's controls. */
export function playFeedback(play: Play, locale: MidfieldLocale) {
  const title = translate(locale, kindLabel(captureKind(play)));
  const outcome = outcomeText(play, locale);
  if (play.countsStats === false || play.autoYardsPending)
    return title === outcome ? title : title + " · " + outcome;
  const gain = gainText(play);
  const showGain = gain !== "—" && !["incomplete", "interception"].includes(play.result);
  const ordinary = play.result === "normal" && !play.touchdown && !play.safety && !play.turnover && !play.firstDown;
  const person = play.player ? " #" + play.player : "";
  const receiver = completedPass(play) && play.target ? " → #" + play.target : "";
  return [
    title + person + receiver,
    showGain ? gain + (Math.abs(play.yards) === 1 ? " Yd" : " Yds") : "",
    !ordinary && outcome !== title ? outcome : "",
  ].filter(Boolean).join(" · ");
}

// Format a log once per game/locale, rather than looking up each roster entry
// on every keystroke. Names, calls and notes are always shown verbatim.
export function describeEntries(entries: LogEntry[], club: Teams, roster: StoredPlayer[], locale: MidfieldLocale) {
  const names = new Map(roster.map((p) => [p.team + "/" + p.number, p.name]));
  const teamName = (side: Team) => side === "home" ? club.short : club.opponentShort;
  const name = (side: Team, number: string) => number
    ? ("#" + number + " " + (names.get(side + "/" + number) || "")).trim()
    : "";
  const t = (text: string, values?: Record<string, string | number>) => translate(locale, text, values);
  return entries.map((entry) => {
    const before = entry.type === "play" ? entry.play.before : entry.before;
    const play = entry.type === "play" ? entry.play : null;
    const team = teamName(entry.type === "play" ? before.possession : entry.team);
    const period = periodText(before);
    const time = before.overtime
      ? t("Serie {series}/2", { series: before.overtime.series })
      : before.untimed ? t("Ohne Uhr") : clockLabel(before.clock);
    const situation = situationText(before, locale);
    const title = play ? t(kindLabel(captureKind(play))) : entry.type === "challenge" ? "Challenge" : "Timeout";
    const outcome = entry.type === "play" ? outcomeText(entry.play, locale)
      : entry.type === "challenge" ? t(challengeLabels[entry.outcome])
      : t("Verbleibend: {count}", { count: entry.remaining });
    const facts: string[] = [];
    const detail: string[] = [];
    const numbers: string[] = [];
    if (entry.type === "challenge") {
      facts.push(t(entry.outcome === "won" ? "Timeout bleibt erhalten" : "Timeout abgezogen"));
      detail.push(t("Timeouts übrig · {count}", { count: entry.remaining }));
    }
    const person = (side: Team, number: string) => {
      if (number) numbers.push(number);
      return name(side, number);
    };
    if (play) {
      if (play.audibleFrom) facts.push("Audible");
      if (play.audibleFrom) detail.push(t("Ursprünglicher Call") + " · " + play.audibleFrom);
      if (play.recordedBy) detail.push(t("Erfasst von") + " · " + play.recordedBy);
      const offense = before.possession;
      const defense = other(offense);
      const participants = [person(offense, play.player)];
      if ((play.kind === "pass" || play.tryType === "pass") && !play.throwaway && play.target) participants.push(person(offense, play.target));
      if (play.tryType) facts.push(t(play.tryType === "run" ? "Lauf" : "Pass"));
      if (play.teamKick) facts.push(t("Team-Kick"));
      const defensive = defensiveAttempt(play);
      if (defensive) {
        const cause = { kick: "Kick", interception: "Interception", fumble: "Fumble", unknown: "Defense" }[defensive];
        detail.push([t("Try-Return"), cause, play.tryReturnYards == null ? "" : play.tryReturnYards + " Yds"].filter(Boolean).join(" · "));
      }
      if (participants.some(Boolean)) facts.push(participants.filter(Boolean).join(" → "));
      if (play.direction && play.direction !== "Nicht erfasst") facts.push(t(play.direction));
      if (distanceUnknown(play) && play.countsStats !== false) facts.push(t("Distanz offen"));
      if (play.kickOut === "line") facts.push(t("30 Yards ab Kick-Linie · keine Strafyards"));
      if (play.kickOut === "plus") facts.push(t("Aus bei") + " " + spotLabel(play.returnSpot));
      if (play.result === "faircatch") facts.push(t("Catch-Spot") + " " + spotLabel(play.fairCatchSpot ?? play.returnSpot));
      if (play.elapsedRecorded || play.elapsed > 0) facts.push((play.timeEstimated ? "≈ " : "") + play.elapsed + " s");
      const result = resultText(play, locale);
      if (result !== title && result !== outcome && play.result !== "normal") facts.push(result);
      for (const side of ["offense", "defense"] as const) {
        const call = describeCall(play, side);
        if (call) detail.push(teamName(side === "offense" ? offense : defense) + " · " + call);
      }
      if (play.airYards != null && completedPass(play) && !play.autoYardsPending)
        detail.push(play.airYards + " Air Yards · " + (play.yards - play.airYards) + " YAC");
      for (const key of creditFields(play)) {
        const value = play[key];
        if (!value) continue;
        const side = creditTeam(play, offense, key);
        const loss = (key === "tackler" || key === "assist") && play.countsStats !== false && tackleLoss(play)
          ? " · " + lossYards(play, value) + " Yds " + t("Verlust") : "";
        detail.push(t(creditLabels[key]) + " · " + person(side, value) + loss);
      }
      if (play.keptFumble) {
        const { kind, spot, recoveredAt } = play.keptFumble;
        detail.push("Fumble · " + spotLabel(spot) + " → " +
          t(kind === "out" ? "Ins Aus" : "Mitspieler") + " · " + spotLabel(recoveredAt) +
          (play.countsStats !== false && kind === "teammate" ? " · " + recoveryYards(play) + " Yds" : ""));
      }
      if (play.recoveryTeam && ["muff", "onside", "blocked"].includes(play.result))
        detail.push(t("Recovery") + " · " + teamName(play.recoveryTeam) + " · " +
          spotLabel(play.blockRunFrom ?? play.returns?.[0]?.from ?? play.returnSpot));
      if (play.blockType === "teammate") detail.push(t("Eigenen Spieler getroffen"));
      if (rushAfterBlock(play) != null)
        detail.push(t("Lauf nach Block") + " · " + spotLabel(play.returnSpot) + " · " + rushAfterBlock(play) + " Yds");
      for (const foul of play.penalties || []) {
        const status = t({ accepted: "Accepted", declined: "Declined", offsetting: "Offsetting" }[foul.status]);
        detail.push([teamName(foul.team), foul.name || t("Strafe"), status, foul.status === "accepted" ? foul.yards + " Yds" : ""].filter(Boolean).join(" · "));
      }
      if (play.penaltyFirstDowns || play.returnPenaltyFirstDowns) {
        const side = play.returnPenaltyFirstDowns ? defense : offense;
        detail.push(teamName(side) + " · " + t("First Down durch Strafe"));
      }
      const last = play.returns?.at(-1);
      if (last?.endZone) detail.push([teamName(last.team),
        last.endZone === "touchback" ? "Touchback" : t("Momentum-Regel"),
        last.type === "interception" ? "" : person(last.team, last.player),
        spotLabel(returnEnd(last))].filter(Boolean).join(" · "));
      for (const leg of creditedReturns(play))
        detail.push(["Return", teamName(leg.team), person(leg.team, leg.player), (leg.to - leg.from) + " Yds", leg.fumbled ? "Fumble" : ""].filter(Boolean).join(" · "));
      for (const lateral of play.laterals || [])
        detail.push(["Lateral", person(offense, lateral.player), lateral.yards + " Yds"].join(" · "));
      if (play.note) detail.push(play.note);
    }
    const scored = !!play && !play.autoYardsPending && (before.home !== play.after.home || before.away !== play.after.away);
    const score = scored ? play.after.home + " : " + play.after.away : "";
    const search = [team, period, time, situation, title, outcome, ...facts, ...detail].join(" ").toLowerCase();
    return {
      entry, id: entry.id, period, time, team, situation, spot: spotLabel(before.ball),
      title, facts: facts.join(" · "), detail, score, outcome, play, search, numbers,
      yards: play ? gainText(play) : "—",
    };
  });
}

export function matchesEntry(row: ReturnType<typeof describeEntries>[number], query: string) {
  return query.toLowerCase().trim().split(/\s+/).every((token) =>
    /^#\d+$/.test(token) ? row.numbers.includes(token.slice(1)) : row.search.includes(token),
  );
}

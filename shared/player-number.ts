import type { StoredPlayer } from "./storage";
import { creditFields, creditTeam } from "./play-details";
import { other, type Play, type PlayInput, type State, type Team } from "./game";

/** Jersey numbers identify players in play records. Preserve those references when a number changes. */
export function changePlayerNumber<T extends PlayInput>(input: T, before: State, team: Team, from: string, to: string): T {
  const next = JSON.parse(JSON.stringify(input)) as T;
  mapReferences(next, before, team, (value) => value === from ? to : value);
  return next;
}

function mapReferences(next: PlayInput, before: State, team: Team, replace: (value: string | undefined) => string | undefined) {
  if (before.possession === team) {
    next.player = replace(next.player)!;
    next.target = replace(next.target)!;
    next.laterals?.forEach((lateral) => { lateral.player = replace(lateral.player)!; });
  } else {
    next.tackler = replace(next.tackler)!;
    next.assist = replace(next.assist)!;
    next.interceptor = replace(next.interceptor)!;
    next.forcedBy = replace(next.forcedBy)!;
    next.breakup = replace(next.breakup)!;
    next.secondBreakup = replace(next.secondBreakup);
    next.hurry = replace(next.hurry);
    next.blockedBy = replace(next.blockedBy);
    next.muffedBy = replace(next.muffedBy);
    next.tryReturner = replace(next.tryReturner);
  }
  const recoveryTeam = next.recoveryTeam ?? (next.result === "fumble-kept" ? before.possession : other(before.possession));
  if (recoveryTeam === team) next.recoveredBy = replace(next.recoveredBy)!;
  next.returns?.forEach((leg) => { if (leg.team === team) leg.player = replace(leg.player)!; });
}

/** Link only real matches, leaving other teams and unknown/legacy numbers intact. */
export function rosterLinker(roster: StoredPlayer[]) {
  const teams = { home: new Map<string, string>(), away: new Map<string, string>() };
  for (const { team, number } of roster) {
    if (!/^\d{1,2}$/.test(number)) continue;
    const aliases = teams[team];
    aliases.set(number, number);
    if (Number(number) < 10) {
      const alias = number.length === 2 ? number[1]! : "0" + number;
      if (!aliases.has(alias)) aliases.set(alias, number);
    }
  }
  return (input: PlayInput, before: State) => {
    for (const team of ["home", "away"] as const) {
      const aliases = teams[team];
      if (aliases.size) mapReferences(input, before, team, (value) => value ? aliases.get(value) ?? value : value);
    }
  };
}

export function changePlayNumber(play: Play, team: Team, from: string, to: string): Play {
  return changePlayerNumber(play, play.before, team, from, to);
}
// Keep a number entered without a roster usable for later snaps. It is not a
// fabricated roster profile and can be resolved by adding a name at any time.
export function unlistedPlayers(plays: Play[], roster: StoredPlayer[]): StoredPlayer[] {
  const seen = new Set(roster.map((p) => p.team + "/" + p.number));
  const unknown: StoredPlayer[] = [];
  function track(team: Team, number?: string) {
    if (!number || !/^\d{1,2}$/.test(number)) return;
    const key = team + "/" + number;
    if (seen.has(key)) return;
    seen.add(key);
    unknown.push({ team, number, name: "", position: "" });
  }
  for (const p of plays) {
    const offense = p.before.possession;
    if (!["penalty", "kneel", "spike", "grounding", "wildsnap"].includes(p.kind)) track(offense, p.player);
    if ((p.kind === "pass" || p.tryType === "pass") && !p.throwaway) track(offense, p.target);
    for (const field of creditFields(p)) track(creditTeam(p, offense, field), p[field]);
    for (const lateral of p.laterals ?? []) track(offense, lateral.player);
    for (const leg of p.returns ?? []) track(leg.team, leg.player);
  }
  return unknown;
}

export function jerseyExcluded(number: string, excluded?: string | string[]) {
  if (!excluded || !number) return false;
  const list = Array.isArray(excluded) ? excluded : [excluded];
  return list.some((item) => item && Number(item) === Number(number));
}

// Use the roster's actual spelling, e.g. #07, or a single canonical numeric
// value until a profile is available. Preserve existing legacy identifiers.
export function resolveJersey(players: { number: string }[], digits: string) {
  if (!/^\d{1,2}$/.test(digits)) return "";
  return players.find((p) => p.number === digits)?.number ??
    players.find((p) => Number(p.number) === Number(digits))?.number ?? String(Number(digits));
}

export function recentQuarterback(plays: Play[], team: Team) {
  for (let i = plays.length - 1; i >= 0; i--) {
    const play = plays[i]!;
    if (play.before.possession === team && !play.autoYardsPending &&
      play.countsStats !== false && (play.kind === "pass" || play.kind === "sack") && play.player) return play.player;
  }
  return "";
}

export type PlayerDefaults = "off" | "qb" | "recent";

export function playerDefaults(mode: PlayerDefaults | undefined, demo: boolean): PlayerDefaults {
  return mode ?? (demo ? "recent" : "qb");
}

export function assignSuggestions(
  draft: PlayInput, mode: PlayerDefaults, suggested: { player: string; target: string },
) {
  const passer = draft.kind === "pass" || draft.kind === "sack";
  draft.player = mode === "recent" || (mode === "qb" && passer) ? suggested.player : "";
  draft.target = mode === "recent" && !draft.throwaway ? suggested.target : "";
}

/** Suggest a recent player in the same role for this team. A roster entry
 * alone does not establish that the athlete actually played this down. */
export function suggestedPlayers(
  plays: Play[], team: Team, kind: PlayInput["kind"],
  players: Pick<StoredPlayer, "position" | "number">[], demo: boolean,
) {
  function recent(kinds: PlayInput["kind"][], key: "player" | "target" = "player") {
    for (let i = plays.length - 1; i >= 0; i--) {
      const play = plays[i]!;
      if (play.before.possession === team && !play.autoYardsPending && play.countsStats !== false &&
        kinds.includes(play.kind) && play[key] && !play.puntTeam && !(key === "target" && play.throwaway))
        return play[key];
    }
    return "";
  }
  const sample = (position: string) => demo ? players.find((p) => p.position === position)?.number ?? "" : "";
  let player = "", target = "";
  if (kind === "pass" || kind === "sack") {
    player = recentQuarterback(plays, team) || sample("QB");
    if (kind === "pass") target = sample("WR") || recent(["pass"], "target");
  } else if (kind === "run") player = sample("RB") || recent(["run"]);
  else if (kind === "punt") player = sample("P") || sample("K") || recent(["punt"]);
  else if (kind === "kickoff") player = sample("K") || recent(["kickoff"]);
  else if (kind === "pat" || kind === "fieldgoal") player = sample("K") || recent(["pat", "fieldgoal"]);
  else if (kind === "two") player = sample("QB") || recent(["two"]);
  return { player, target };
}

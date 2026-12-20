import { createId } from "./id";
import { openingKickoff, type Team } from "./game";
import { isSample } from "./sample-roster";
import type { GameSnapshot } from "./storage";

export interface NewGameOptions {
  season: string;
  playedOn?: string;
  opponent: string;
  opponentShort: string;
  kicking: Team;
  quarterMinutes: number;
  keepAwayRoster: boolean;
  keepSamples?: boolean;
  home?: string;
  homeShort?: string;
}

/** A match day is a calendar date, independent of the timezone at export time. */
export function localMatchDate(today = new Date()) {
  return [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
}

export function validMatchDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + "T12:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

// Build the next game separately. The caller archives the existing teams and
// scoreboard before committing the replacement in one storage transaction.
export function newGame(current: GameSnapshot, options: NewGameOptions): GameSnapshot {
  if (!/^\d{4}$/.test(options.season)) throw new Error("Die Saison braucht vier Ziffern.");
  const playedOn = options.playedOn ?? localMatchDate();
  if (!validMatchDate(playedOn)) throw new Error("Bitte ein gültiges Spieldatum wählen.");
  const name = (options.home ?? current.club.name).trim();
  const short = (options.homeShort ?? current.club.short).trim();
  if (!name || !short || short.length > 4 || name.length > 200)
    throw new Error("Teamname und Kürzel dürfen nicht leer sein.");
  const opponent = options.opponent.trim();
  const opponentShort = options.opponentShort.trim();
  if (!opponent || !opponentShort || opponentShort.length > 4 || opponent.length > 200)
    throw new Error("Gegner und Kürzel eingeben.");
  if (![8, 10, 12, 15].includes(options.quarterMinutes) ||
    !["home", "away"].includes(options.kicking)) throw new Error("Spielregeln prüfen.");
  const profiles = current.profiles ? {
    teams: { ...current.profiles.teams },
    invites: [...current.profiles.invites],
  } : undefined;
  if (profiles && (!options.keepAwayRoster || opponent !== current.club.opponent)) {
    delete profiles.teams.away;
    profiles.invites = profiles.invites.filter((invitation) => invitation.team !== "away");
  }
  return {
    ...current,
    gameId: createId(),
    isDemo: false,
    season: options.season,
    playedOn,
    club: { ...current.club, name, short, opponent, opponentShort },
    settings: { ...current.settings, quarterMinutes: options.quarterMinutes },
    profiles,
    roster: current.roster.filter((player) =>
      (options.keepAwayRoster || player.team === "home") &&
      !(current.isDemo && options.keepSamples === false && isSample(player))),
    plays: [],
    revisions: [],
    adjustments: [],
    override: openingKickoff(options.quarterMinutes, options.kicking),
  };
}

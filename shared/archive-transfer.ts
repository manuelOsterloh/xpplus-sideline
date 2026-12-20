import { createId } from "./id";
import { gameScore } from "./season";
import { MAX_ARCHIVE_GAMES, MAX_BACKUP_BYTES, parseSnapshot, type ArchivedGame, type GameSnapshot } from "./storage";

export interface MatchChoice {
  key: string;
  season: string;
  playedOn?: string;
  name: string;
  opponent: string;
  home: number;
  away: number;
  ended: boolean;
  plays: number;
  duplicate: boolean;
  differentClub: boolean;
}

/** A single-game file is a portable v1 game. Never forward another match or
 * an outstanding invitation when handing it to a second tablet. */
export function singleGame(game: GameSnapshot, season = game.season): GameSnapshot {
  if (game.isDemo) throw new Error("Beispielspiele bleiben auf diesem Gerät.");
  return {
    version: 1,
    gameId: game.gameId,
    isDemo: false,
    season,
    playedOn: game.playedOn,
    club: game.club,
    settings: game.settings,
    roster: game.roster,
    profiles: game.profiles ? { teams: game.profiles.teams, invites: [] } : undefined,
    playbook: game.playbook,
    adjustments: game.adjustments,
    revisions: game.revisions,
    plays: game.plays,
    override: game.override,
    draft: game.draft,
    archive: [],
  };
}

function candidates(source: GameSnapshot, current: GameSnapshot) {
  const identities = new Set<string>();
  const entries = new Set<string>();
  function mark(game: GameSnapshot, archivedId?: string) {
    // Older games predate gameId. The original snap remains identifiable
    // through review, resuming a game and changing its season.
    const first = game.plays[0]?.id;
    const duplicate = !!(
      (archivedId && entries.has(archivedId)) ||
      (game.gameId && identities.has("game/" + game.gameId)) ||
      (first && identities.has("snap/" + first))
    );
    if (archivedId) entries.add(archivedId);
    if (game.gameId) identities.add("game/" + game.gameId);
    if (first) identities.add("snap/" + first);
    return duplicate;
  }
  if (!current.isDemo) mark(current);
  for (const entry of current.archive ?? []) mark(entry.game, entry.id);

  const incoming: { choice: MatchChoice; game: GameSnapshot; entry?: ArchivedGame }[] = [];
  function add(game: GameSnapshot, entry?: ArchivedGame) {
    if (game.isDemo || (!game.gameId && !game.plays.length && !entry)) return;
    const score = gameScore(game);
    const season = entry?.season ?? game.season ?? game.playedOn?.slice(0, 4) ?? current.season ?? String(new Date().getFullYear());
    const differentClub = !current.isDemo &&
      current.club.short.trim().toUpperCase() !== game.club.short.trim().toUpperCase();
    const choice: MatchChoice = {
      key: entry ? "archive/" + entry.id : "live",
      season, playedOn: game.playedOn,
      name: game.club.name, opponent: game.club.opponent,
      home: score?.home ?? 0, away: score?.away ?? 0,
      ended: !!score?.ended, plays: game.plays.length,
      duplicate: mark(game, entry?.id), differentClub,
    };
    incoming.push({ choice, game, entry });
  }
  add(source);
  for (const entry of source.archive ?? []) add(entry.game, entry);
  return incoming;
}

export function matchChoices(source: GameSnapshot, current: GameSnapshot) {
  return candidates(source, current).map(({ choice }) => choice);
}

/** Re-evaluate the exact selection at commit time, never silently merge a
 * duplicate or accept only part of a selection. The live game stays active. */
export function selectedMatches(source: GameSnapshot, current: GameSnapshot, keys: string[]) {
  const wanted = new Set(keys);
  const items = candidates(source, current).filter(({ choice }) => wanted.has(choice.key));
  if (!items.length || keys.length !== items.length || items.some(({ choice }) => choice.duplicate))
    throw new Error("Spiel bereits vorhanden oder Auswahl veraltet. Datei erneut prüfen.");
  if ((current.archive?.length ?? 0) + items.length > MAX_ARCHIVE_GAMES)
    throw new Error("Zu viele Spiele für das Archiv. Wähle weniger Spiele aus.");
  const now = new Date().toISOString();
  return items.map(({ choice, game, entry }): ArchivedGame => ({
    id: entry?.id ?? createId(),
    season: choice.season,
    archivedAt: entry?.archivedAt || now,
    game: singleGame(game, choice.season),
  }));
}

/** A file for this subset only. Keep the original archive keys so a later
 * import restores a game once and never revives a pending invitation. */
export function archivePackage(games: ArchivedGame[], ids: string[]) {
  const keys = new Set(ids);
  const items = games.filter((entry) => keys.has(entry.id));
  if (!items.length || items.length !== ids.length || items.some((item) => item.game.isDemo))
    throw new Error("Archivspiel nicht mehr verfügbar. Öffne die Saison erneut.");
  const archive = items.map((item) => ({ ...item, game: singleGame(item.game, item.season) }));
  const raw = JSON.stringify({ version: 1, format: "midfield-archive", archive });
  if (new TextEncoder().encode(raw).byteLength > MAX_BACKUP_BYTES)
    throw new Error("Archivdatei zu groß. Wähle weniger Spiele aus.");
  return raw;
}

/** Recheck both the selected match contents and their ability to round-trip.
 * This catches conflicting legacy game identities before freeing any space. */
export function verifiedRemainder(current: GameSnapshot, ids: string[], file: string) {
  const original = current.archive ?? [];
  if (file !== archivePackage(original, ids))
    throw new Error("Die Datei passt nicht zu den ausgewählten Spielen. Archiv unverändert.");
  const keys = new Set(ids);
  const remaining = original.filter((game) => !keys.has(game.id));
  const source = parseSnapshot(file, current, "transfer");
  selectedMatches(source, { ...current, archive: remaining }, ids.map((key) => "archive/" + key));
  return remaining;
}

import { validTemplates, type CallTemplate } from "./call-templates";
import type { PlayerDefaults } from "./player-number";
import type { GameAdjustment } from "./play-log";
import { validChallenges } from "./challenges";
import type { Play, State } from "./game";
import { DRAFT_KEY, draftForGame, type SavedDraft } from "./draft";
import { record, text, integer, team, validState, validPlayInput } from "./validation";
export { validState, validPlayInput } from "./validation";
import { validMatchDate } from "./new-game";
import { canInferYardage } from "./auto-yardage";
import { categories, MAX_PLAYBOOK_ENTRIES, type CallEntry } from "./playbook";

import { validProfileDirectory, type ProfileDirectory } from "./profiles";

export const MAX_ARCHIVE_GAMES = 500;
export const STORAGE_KEY = "xp-sideline-v1";
export const RECOVERY_KEY = "xp-sideline-recovery";
// Includes multiseason archives and embedded club images in the portable file.
export const MAX_BACKUP_BYTES = 32 * 1024 * 1024;
export interface StoredPlayer {
  /** Private roster identity. Older files and unlisted numbers may lack it. */
  playerId?: string;
  bio?: string;
  number: string;
  name: string;
  position: string;
  team: "home" | "away";
}
export interface ArchivedGame {
  id: string;
  season: string;
  archivedAt: string;
  game: GameSnapshot;
}
export interface GameSnapshot {
  gameId?: string;
  // Transfer with backups and paused games. The live draft uses its own key.
  draft?: SavedDraft;
  season?: string;
  playedOn?: string;
  archive?: ArchivedGame[];
  version: 1;
  isDemo: boolean;
  plays: Play[];
  revisions: {
    id: string;
    before: Play[];
    after: Play[];
    reason: string;
    at: string;
  }[];
  club: {
    name: string;
    short: string;
    opponent: string;
    opponentShort: string;
    primary: string;
    secondary: string;
    accent: string;
    logo: string;
  };
  roster: StoredPlayer[];
  profiles?: ProfileDirectory;
  override: State | null;
  playbook: CallEntry[];
  templates?: CallTemplate[];
  settings: { night: boolean; quarterMinutes: number; playClock: number; showYardCounter?: boolean; showPlayTimer?: boolean; endClockEntry?: boolean; playerDefaults?: PlayerDefaults };
  adjustments: GameAdjustment[];
}
function requireValue(valid: unknown, label: string): asserts valid {
  if (!valid)
    throw new Error(
      `Sicherung ungültig: ${label}. Die vorhandenen Daten bleiben erhalten.`,
    );
}
function validPlay(value: unknown): value is Play {
  if (!record(value) || !text(value.id) || !value.id ||
    !validState(value.before) || !validState(value.after)) return false;
  if (
    ![
      "firstDown",
      "touchdown",
      "safety",
      "turnover",
      "success",
      "explosive",
    ].every((key) => typeof value[key] === "boolean")
  )
    return false;
  return validPlayInput(value);
}
function plays(value: unknown): value is Play[] {
  return (
    Array.isArray(value) &&
    value.length <= 10000 &&
    value.every(validPlay) &&
    new Set(value.map((p) => p.id)).size === value.length
  );
}
/** Validate external and browser-persisted data before any reactive state is changed.
 * Older v1 saves may omit optional metadata. Exported v1 files use `state` instead of `override`.
 */
export function parseSnapshot(
  raw: string | unknown,
  defaults: GameSnapshot,
  mode: "restore" | "transfer" = "restore",
): GameSnapshot {
  let value: unknown = raw;
  if (typeof raw === "string") {
    requireValue(
      new TextEncoder().encode(raw).byteLength <= MAX_BACKUP_BYTES,
      "Datei ist zu groß",
    );
    try {
      value = JSON.parse(raw);
    } catch {
      throw new Error(
        "Sicherung ist kein lesbares JSON. Die vorhandenen Daten bleiben erhalten.",
      );
    }
  }
  requireValue(
    record(value) && value.version === 1,
    "Dateiformat oder Version",
  );
  // A standalone archive has no active match. Only the transfer workflow
  // may read one, and it must never become the replacement for a live game.
  if (value.format === "midfield-archive") {
    if (mode !== "transfer")
      throw new Error("Archivdatei unter Saison → Übertragen öffnen.");
    requireValue(Array.isArray(value.archive) && value.archive.length > 0, "Spielarchiv");
    return parseSnapshot({ version: 1, plays: [], isDemo: true, archive: value.archive }, defaults);
  }
  requireValue(plays(value.plays), "Spielzüge");
  requireValue(
    value.plays.every((play, index, list) =>
      !play.autoYardsPending ||
      (index === list.length - 1 &&
        play.before.phase === "scrimmage" &&
        canInferYardage(play) &&
        play.yards === 0 &&
        play.creditedYards == null),
    ),
    "offene Ballposition",
  );
  // Game-specific data is never a default. In particular, a legacy file
  // without adjustments must not pick up the current game's timeout history.
  const next = {
    club: defaults.club,
    settings: defaults.settings,
    playbook: defaults.playbook,
    roster: [],
    revisions: [],
    adjustments: [],
    ...value,
    isDemo: value.isDemo ?? value.plays.some((p) => p.id.startsWith("demo-")),
    override: Object.hasOwn(value, "override")
      ? value.override
      : (value.state ?? null),
  } as unknown as GameSnapshot;
  if (value.gameId === undefined) delete next.gameId;
  else requireValue(text(value.gameId, 100) && !!value.gameId, "Spiel-ID");
  // Older saves have no archive; never inherit it from the current defaults.
  if (value.season === undefined) delete next.season;
  else {
    requireValue(typeof value.season === "string" && /^\d{4}$/.test(value.season), "Saison");
    next.season = value.season;
  }
  if (value.playedOn === undefined) delete next.playedOn;
  else requireValue(validMatchDate(value.playedOn), "Spieldatum");
  const rawArchive = value.archive ?? [];
  requireValue(Array.isArray(rawArchive) && rawArchive.length <= MAX_ARCHIVE_GAMES, "Spielarchiv");
  const archive: ArchivedGame[] = [];
  for (const entry of rawArchive) {
    requireValue(record(entry) && text(entry.id, 100) && !!entry.id &&
      typeof entry.season === "string" && /^\d{4}$/.test(entry.season) &&
      text(entry.archivedAt, 100) && record(entry.game) &&
      record(entry.game.club) && record(entry.game.settings) &&
      Array.isArray(entry.game.roster) && Array.isArray(entry.game.playbook) &&
      (entry.game.archive === undefined || (Array.isArray(entry.game.archive) && entry.game.archive.length === 0)), "Archivspiel");
    const game = parseSnapshot({ ...entry.game, archive: [] }, defaults);
    archive.push({ id: entry.id, season: entry.season, archivedAt: entry.archivedAt, game });
  }
  requireValue(new Set(archive.map((entry) => entry.id)).size === archive.length, "doppelte Archivspiele");
  if (value.archive === undefined) delete next.archive;
  else next.archive = archive;
  if (value.profiles === undefined) delete next.profiles;
  else requireValue(validProfileDirectory(value.profiles), "Teamprofile");
  requireValue(typeof next.isDemo === "boolean", "Demo-Kennzeichnung");
  requireValue(
    next.override === null || validState(next.override),
    "Spielsituation",
  );
  if (value.draft === undefined) delete next.draft;
  else {
    const draft = draftForGame(next, JSON.stringify(value.draft));
    requireValue(draft, "Entwurf");
    next.draft = draft;
  }
  requireValue(record(next.club), "Club");
  requireValue(
    ["name", "short", "opponent", "opponentShort"].every((k) =>
      text(next.club[k as keyof typeof next.club], 200),
    ),
    "Clubnamen",
  );
  requireValue(
    [next.club.primary, next.club.secondary, next.club.accent].every(
      (color) => typeof color === "string" && /^#[\da-f]{6}$/i.test(color),
    ),
    "Clubfarben",
  );
  requireValue(
    text(next.club.logo, 4 * 1024 * 1024) &&
      (!next.club.logo ||
        /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(next.club.logo)),
    "Clublogo",
  );
  requireValue(
    Array.isArray(next.roster) &&
      next.roster.length <= 500 &&
      next.roster.every(
        (p) =>
          record(p) &&
          team(p.team) &&
          (p.playerId === undefined || (typeof p.playerId === "string" &&
            /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(p.playerId))) &&
          text(p.number, 3) &&
          /^\d{1,3}$/.test(p.number) &&
          text(p.name, 200) &&
          text(p.position, 50) && (p.bio === undefined || text(p.bio, 240)),
      ),
    "Kader",
  );
  requireValue(
    new Set(next.roster.map((p) => `${p.team}:${p.number}`)).size ===
      next.roster.length,
    "doppelte Trikotnummern",
  );
  const playerIds = next.roster.flatMap((p) => p.playerId ? [p.playerId] : []);
  requireValue(new Set(playerIds).size === playerIds.length, "doppelte Spielerkennung");
  requireValue(
    record(next.settings) &&
      typeof next.settings.night === "boolean" &&
      (next.settings.showYardCounter === undefined || typeof next.settings.showYardCounter === "boolean") &&
      (next.settings.playerDefaults === undefined || ["off", "qb", "recent"].includes(next.settings.playerDefaults)) &&
      (next.settings.endClockEntry === undefined || typeof next.settings.endClockEntry === "boolean") &&
      (next.settings.showPlayTimer === undefined || typeof next.settings.showPlayTimer === "boolean") &&
      [8, 10, 12, 15].includes(next.settings.quarterMinutes) &&
      [25, 40].includes(next.settings.playClock),
    "Einstellungen",
  );
  if (next.templates !== undefined) requireValue(validTemplates(next.templates), "Playbook-Vorlagen");
  requireValue(
    Array.isArray(next.playbook) &&
      next.playbook.length <= MAX_PLAYBOOK_ENTRIES &&
      next.playbook.every(
        (c) =>
          record(c) &&
          text(c.id) &&
          text(c.name, 200) &&
          categories.some((cat) => cat.id === c.category) &&
          (c.coverageType === undefined ||
            ["Man", "Zone"].includes(c.coverageType)),
      ),
    "Playbook",
  );
  requireValue(
    Array.isArray(next.adjustments) &&
      next.adjustments.every(
        (a) =>
          record(a) &&
          validState(a.before) &&
          validState(a.after) &&
          (a.playCount === undefined || integer(a.playCount, 0, next.plays.length)) &&
          (a.timeoutTeam === undefined ||
            (team(a.timeoutTeam) && a.after.timeouts !== undefined &&
              a.after.timeouts[a.timeoutTeam] === (a.before.timeouts?.[a.timeoutTeam] ?? 3) - 1)) &&
          text(a.at),
      ) && validChallenges(next.adjustments),
    "Spielkorrekturen",
  );
  requireValue(
    Array.isArray(next.revisions) &&
      next.revisions.every(
        (r) =>
          record(r) &&
          text(r.id) &&
          text(r.reason, 10000) &&
          text(r.at) &&
          plays(r.before) &&
          plays(r.after),
      ),
    "Review-Verlauf",
  );
  // Clone the accepted object so a caller cannot later mutate installed state through the input reference.
  return JSON.parse(JSON.stringify(next));
}

export interface LocalStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}
/** Atomic primary write. A backup failure leaves the current game untouched. */
export function replaceStoredSnapshot(
  storage: LocalStore,
  next: GameSnapshot | string,
  previousOverride?: string | null,
  nextDraft?: SavedDraft | null,
) {
  const serialized = typeof next === "string" ? next : JSON.stringify(next);
  const previous =
    previousOverride === undefined
      ? storage.getItem(STORAGE_KEY)
      : previousOverride;
  const oldRecovery = storage.getItem(RECOVERY_KEY);
  const oldDraft = nextDraft === undefined ? null : storage.getItem(DRAFT_KEY);
  function write(key: string, value: string | null) {
    if (value !== null) storage.setItem(key, value);
    else storage.removeItem?.(key);
  }
  // The primary key is the commit signal for other tabs. Update it last.
  // Undo the ancillary writes in reverse order if storage runs out.
  let draftWritten = false;
  if (previous !== null) write(RECOVERY_KEY, previous);
  try {
    if (nextDraft !== undefined) {
      write(DRAFT_KEY, nextDraft ? JSON.stringify(nextDraft) : null);
      draftWritten = true;
    }
    storage.setItem(STORAGE_KEY, serialized);
  } catch (error) {
    if (draftWritten) write(DRAFT_KEY, oldDraft);
    if (previous !== null) write(RECOVERY_KEY, oldRecovery);
    throw error;
  }
  return serialized;
}

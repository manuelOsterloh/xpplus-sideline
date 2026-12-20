import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { archivePackage } from "./archive-transfer";
import { draftForGame } from "./draft";
import { record } from "./validation";
import { parseSnapshot, MAX_ARCHIVE_GAMES, MAX_BACKUP_BYTES, type ArchivedGame, type GameSnapshot } from "./storage";

// Only the on-device copy uses compression. Downloaded JSON remains a normal
// v1 snapshot, readable without this codec. Never compress the live game per tap.
interface PackedArchive {
  format: "midfield-deflate-1";
  size: number;
  checksum: number;
  data: string;
}

const invalidArchive = () => new Error("Sicherung ungültig: Spielarchiv. Die vorhandenen Daten bleiben erhalten.");

function checksum(bytes: Uint8Array) {
  let hash = 2166136261;
  for (let i = 0; i < bytes.length; i++) hash = Math.imul(hash ^ bytes[i]!, 16777619);
  return hash >>> 0;
}

function pack(archive: ArchivedGame[]) {
  // A club image is normally identical for the entire season. DEFLATE's window
  // is smaller than one game, so store a reference to its first occurrence.
  const logos = new Map<string, number>();
  let repeated = 0;
  const games = archive.map((entry, index) => {
    const { club } = entry.game;
    const source = logos.get(club.logo);
    if (!club.logo || source === undefined) {
      logos.set(club.logo, index);
      return entry;
    }
    repeated += club.logo.length + 2 - String(source).length;
    return { ...entry, game: { ...entry.game, club: { ...club, logo: source } } };
  });
  const bytes = strToU8(JSON.stringify(games));
  const size = bytes.length + repeated;
  if (size > MAX_BACKUP_BYTES) throw invalidArchive();
  if (size < 32 * 1024) return { packed: archive, size };
  const packed: PackedArchive = {
    format: "midfield-deflate-1",
    size: bytes.length,
    checksum: checksum(bytes),
    data: btoa(strFromU8(deflateSync(bytes, { level: 4 }), true)),
  };
  return { packed, size };
}

function unpack(packed: unknown) {
  if (!record(packed) || packed.format !== "midfield-deflate-1" ||
    typeof packed.size !== "number" || !Number.isInteger(packed.size) ||
    packed.size <= 0 || packed.size > MAX_BACKUP_BYTES || typeof packed.data !== "string")
    throw invalidArchive();
  // Bound both the inflated bytes and the expanded logo references. The extra
  // byte detects overflow because inflateSync truncates an undersized buffer.
  const bytes = inflateSync(strToU8(atob(packed.data), true), { out: new Uint8Array(packed.size + 1) });
  if (bytes.length !== packed.size || checksum(bytes) !== packed.checksum) throw invalidArchive();
  const games = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  if (!Array.isArray(games) || games.length > MAX_ARCHIVE_GAMES) throw invalidArchive();
  let size = bytes.length;
  for (const [index, entry] of games.entries()) {
    const club = entry?.game?.club;
    if (typeof club?.logo !== "number") continue;
    const source = club.logo;
    const logo = games[source]?.game?.club?.logo;
    if (!Number.isInteger(source) || source < 0 || source >= index ||
      typeof logo !== "string" || !/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(logo))
      throw invalidArchive();
    size += logo.length + 2 - String(source).length;
    if (size > MAX_BACKUP_BYTES) throw invalidArchive();
    club.logo = logo;
  }
  return { games, size };
}

function checkPortableSize(snapshot: GameSnapshot, encoded: string, archiveSize: number) {
  // A downloaded JSON must itself fit the import limit. Avoid re-encoding
  // the active match if even an upper bound is well within the limit.
  if (archiveSize + encoded.length * 3 > MAX_BACKUP_BYTES &&
    archiveSize + strToU8(JSON.stringify({ ...snapshot, archive: [] })).length - 2 > MAX_BACKUP_BYTES)
    throw invalidArchive();
}

function readJson(raw: string) {
  if (raw.length > MAX_BACKUP_BYTES ||
    (raw.length > MAX_BACKUP_BYTES / 3 && strToU8(raw).length > MAX_BACKUP_BYTES)) throw invalidArchive();
  return JSON.parse(raw);
}

export interface RecoveredCopies {
  backup?: string;
  archive?: string;
  archiveCount: number;
}

/** Inspect an unreadable device record without mutating it. Never fill gaps
 * with the demo, repair individual snaps or trust a failed checksum. */
export function recoveryCopies(raw: string, defaults: GameSnapshot, draft?: string | null): RecoveredCopies {
  const result: RecoveredCopies = { archiveCount: 0 };
  let value: unknown;
  try { value = readJson(raw); } catch { return result; }
  if (!record(value) || value.version !== 1 || value.format !== undefined) return result;
  const { archive, draft: embedded, ...source } = value;
  let active: GameSnapshot | undefined;
  if (record(source.club) && record(source.settings) && Array.isArray(source.roster) && Array.isArray(source.playbook)) {
    try {
      const match = parseSnapshot({ ...source, archive: [] }, defaults);
      if (!match.isDemo) {
        active = match;
        const saved = draftForGame(match, draft ?? JSON.stringify(embedded));
        if (saved) active.draft = saved;
      }
    } catch { /* an invalid live game does not prevent an archive export */ }
  }

  let entries: unknown[] = [];
  if (Array.isArray(archive)) {
    if (archive.length <= MAX_ARCHIVE_GAMES) entries = archive;
  } else if (record(archive)) {
    try { entries = unpack(archive).games; }
    catch { /* do not extract anything from a damaged compressed stream */ }
  }
  const known = new Set<string>();
  const ambiguous = new Set<string>();
  for (const entry of entries) {
    if (!record(entry) || typeof entry.id !== "string") continue;
    if (known.has(entry.id)) ambiguous.add(entry.id);
    known.add(entry.id);
  }
  const verified: ArchivedGame[] = [];
  for (const entry of entries) {
    if (!record(entry) || typeof entry.id !== "string" || ambiguous.has(entry.id)) continue;
    try {
      const parsed = parseSnapshot({ version: 1, plays: [], isDemo: true, archive: [entry] }, defaults);
      const item = parsed.archive?.[0];
      if (item && !item.game.isDemo) verified.push(item);
    } catch { /* keep only whole, independently valid games */ }
  }

  // Verify the exact portable files, including their expanded size. A near-full
  // archive may need to travel separately from the active game and its draft.
  if (active) {
    try {
      const backup = JSON.stringify({ ...active, archive: verified });
      parseSnapshot(backup, defaults);
      return { backup, archiveCount: verified.length };
    } catch {
      try {
        const backup = JSON.stringify(active);
        parseSnapshot(backup, defaults);
        result.backup = backup;
      } catch { /* no valid standalone backup */ }
    }
  }
  if (verified.length) {
    try {
      const file = archivePackage(verified, verified.map((entry) => entry.id));
      parseSnapshot(file, defaults, "transfer");
      result.archive = file;
      result.archiveCount = verified.length;
    } catch { /* leave the original export available */ }
  }
  return result;
}

/** One instance per game. Appending a game always replaces the immutable archive array. */
export function createDeviceStorage() {
  const cache = new WeakMap<ArchivedGame[], ReturnType<typeof pack>>();
  function encode(snapshot: GameSnapshot): string {
    if (!snapshot.archive?.length) {
      const raw = JSON.stringify(snapshot);
      if (raw.length > MAX_BACKUP_BYTES / 3 && strToU8(raw).length > MAX_BACKUP_BYTES) throw invalidArchive();
      return raw;
    }
    let archive = cache.get(snapshot.archive);
    if (!archive) {
      archive = pack(snapshot.archive);
      cache.set(snapshot.archive, archive);
    }
    const raw = JSON.stringify({ ...snapshot, archive: archive.packed });
    checkPortableSize(snapshot, raw, archive.size);
    return raw;
  }
  function decode(raw: string): string {
    const snapshot = readJson(raw);
    if (!snapshot?.archive || Array.isArray(snapshot.archive)) return raw;
    snapshot.archive = unpack(snapshot.archive).games;
    return JSON.stringify(snapshot);
  }
  function read(raw: string, defaults: GameSnapshot): GameSnapshot {
    const data = readJson(raw);
    if (!data?.archive || Array.isArray(data.archive)) return parseSnapshot(data, defaults);

    // Observer tabs receive the entire local record for every snap. Only
    // reuse the installed, validated archive when all compressed bytes match.
    // The active game still goes through validation on every read.
    const { archive: packed, ...active } = data;
    const known = defaults.archive && cache.get(defaults.archive);
    if (known && !Array.isArray(known.packed) &&
      known.packed.format === packed.format && known.packed.size === packed.size &&
      known.packed.checksum === packed.checksum && known.packed.data === packed.data) {
      const next = parseSnapshot(active, defaults);
      checkPortableSize(next, raw, known.size);
      next.archive = defaults.archive;
      return next;
    }

    const { games, size } = unpack(packed);
    const next = parseSnapshot({ ...active, archive: games }, defaults);
    checkPortableSize(next, raw, size);
    cache.set(next.archive!, { size, packed });
    return next;
  }
  return { encode, decode, read };
}

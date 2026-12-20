import type { StoredPlayer } from "./storage";
import type { Team } from "./game";
import type { MidfieldLocale } from "./i18n";
import { playerPositions } from "./profiles";
import { csvCell } from "./export-csv";

type Searchable = Pick<StoredPlayer, "number" | "name" | "position">;

function fold(text: string) {
  return text.toLowerCase().replace(/ß/g, "ss").normalize("NFD").replace(/\p{M}/gu, "");
}

/** A leading hash means an exact jersey. Bare digits rank exact matches first. */
export function findPlayers<T extends Searchable>(players: T[], query: string): T[] {
  const search = fold(query.trim());
  const term = search.replace(/^#\s*/, "");
  return players.filter((player) => {
    if (!term) return true;
    if (search.startsWith("#")) return /^\d+$/.test(term) && Number(player.number) === Number(term);
    if (/^\d+$/.test(term)) return player.number.includes(term);
    const name = fold(player.name);
    return name.includes(term) || name.includes(term.replace(/([aou])e/g, "$1")) ||
      fold(player.position).includes(term);
  }).sort((a, b) => Number(b.number === term) - Number(a.number === term) ||
    Number(a.number) - Number(b.number));
}

export const MAX_ROSTER_BYTES = 512 * 1024;
const headings = {
  de: ["Nummer", "Name", "Position", "Kurzprofil"],
  en: ["Number", "Name", "Position", "Bio"],
};

export function buildRosterCsv(players: StoredPlayer[], locale: MidfieldLocale) {
  const delimiter = locale === "de" ? ";" : ",";
  const rows = findPlayers(players, "").map((p) => [p.number, p.name, p.position, p.bio ?? ""]
    .map(csvCell).join(delimiter));
  return "\uFEFF" + [headings[locale].join(delimiter), ...rows].join("\r\n") + "\r\n";
}

const formatError = () => new Error("CSV prüfen. Erwartet werden Nummer, Name, Position und optional Kurzprofil.");

// Accept spreadsheet paste, German Excel CSV and comma-separated files. Quotes
// can contain delimiters, doubled quotes and line breaks. Never evaluate cells.
function readCells(raw: string) {
  if (raw.length > MAX_ROSTER_BYTES || new TextEncoder().encode(raw).length > MAX_ROSTER_BYTES)
    throw new Error("CSV zu groß. Maximal 512 KB.");
  const text = raw.replace(/^\uFEFF/, "").trim().replace(/\r\n?/g, "\n");
  if (!text || text.includes("\0")) throw formatError();
  const separator = text.split("\n", 1)[0]?.match(/[,;\t]/)?.[0];
  if (!separator) throw formatError();
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let closed = false;
  for (let i = 0; i <= text.length; i++) {
    const char = text[i] ?? "\n";
    if (quoted) {
      if (char !== '"') field += char;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (char === separator || char === "\n") {
      row.push(field.trim());
      field = "";
      closed = false;
      if (row.length > 32) throw formatError();
      if (char === "\n") {
        if (row.some(Boolean)) rows.push(row);
        if (rows.length > 501) throw new Error("Pro Datei sind bis zu 500 Spieler möglich.");
        row = [];
      }
    } else if (char === '"' && !field && !closed) {
      quoted = true;
    } else if (char === '"' || (closed && char.trim())) {
      throw formatError();
    } else if (!closed) field += char;
  }
  if (quoted) throw formatError();
  return rows;
}

export interface RosterRow {
  player: StoredPlayer;
  issue: string;
}

export function previewRosterCsv(raw: string, roster: StoredPlayer[], team: Team): RosterRow[] {
  const rows = readCells(raw);
  const fields = rows[0]?.map((header) => fold(header).trim()) ?? [];
  const numberCol = fields.findIndex((h) => ["nummer", "trikotnummer", "number", "jersey", "nr", "nr.", "#"].includes(h));
  const hasHeader = numberCol !== -1;
  const nameCol = hasHeader ? fields.findIndex((h) => ["name", "spieler", "player"].includes(h)) : 1;
  const positionCol = hasHeader ? fields.findIndex((h) => ["position", "pos", "pos."].includes(h)) : 2;
  const bioCol = hasHeader ? fields.findIndex((h) => ["kurzprofil", "bio"].includes(h)) : 3;
  if (nameCol < 0 || positionCol < 0) throw formatError();
  if (hasHeader) rows.shift();
  if (!rows.length) throw formatError();
  if (rows.length > 500) throw new Error("Pro Datei sind bis zu 500 Spieler möglich.");
  const existing = new Set(roster.filter((p) => p.team === team).map((p) => Number(p.number)));
  const numbers = new Map<number, number>();
  const entries = rows.map((row) => {
    const number = (row[hasHeader ? numberCol : 0] || "").replace(/^#/, "");
    const name = (row[nameCol] ?? "").replace(/^'(?=[=+@-])/, "");
    const position = (row[positionCol] ?? "").toUpperCase();
    const bio = (row[bioCol] ?? "").replace(/^'(?=[=+@-])/, "");
    const player = { number, name, position, team, bio };
    let issue = "";
    if ((hasHeader && row.length > fields.length) || (!hasHeader && row.length > 4)) issue = "Spalten prüfen";
    else if (!/^\d{1,2}$/.test(number)) issue = "Nummer 0–99";
    else if (!name || name.length > 60 || name.includes("\n")) issue = "Name prüfen";
    else if (!playerPositions.some((p) => p === position)) issue = "Position prüfen";
    else if (bio.length > 240) issue = "Kurzprofil zu lang";
    else if (existing.has(Number(number))) issue = "Nummer belegt";
    else numbers.set(Number(number), (numbers.get(Number(number)) ?? 0) + 1);
    return { player, issue };
  });
  for (const row of entries) {
    if (!row.issue && numbers.get(Number(row.player.number)) !== 1) row.issue = "Doppelte Nummer";
  }
  return entries;
}

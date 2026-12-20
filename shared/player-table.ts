import type { defenseBox, offenseBox } from "./analysis";
import type { PlayerStats } from "./player-lines";
import type { Play } from "./game";
import type { StoredPlayer } from "./storage";

type OffensePlayer = ReturnType<typeof offenseBox>[number];
type DefensePlayer = ReturnType<typeof defenseBox>[number];
type Value = string | number | null;
export interface BoxPlayer extends StoredPlayer {
  group: Play[];
  statKey?: string;
  caption?: string;
  appearances?: number;
  playedOn?: string;
}
interface Column<Row> {
  label: string;
  meaning: string;
  value: (player: Row) => Value;
  display?: (player: Row, numbers: Intl.NumberFormat) => string;
}
const yards = (count: number, value: number) => count || value ? value : null;

const offenseColumns: Column<OffensePlayer>[] = [
  { label: "Pos", meaning: "Position", value: p => p.position || null },
  { label: "C/A", meaning: "Angekommene Pässe / Passversuche", value: p => p.attempts ? p.completions : null,
    display: p => p.completions + "/" + p.attempts },
  { label: "Pass Yds", meaning: "Pass-Yards", value: p => yards(p.attempts, p.passYards) },
  { label: "Rush", meaning: "Laufversuche", value: p => p.rushAtt || null },
  { label: "Rush Yds", meaning: "Lauf-Yards", value: p => yards(p.rushAtt, p.rushYards) },
  { label: "Rec/Tgt", meaning: "Fänge / Anspiele", value: p => p.targets ? p.receptions : null,
    display: p => p.receptions + "/" + p.targets },
  { label: "Rec Yds", meaning: "Yards als Passempfänger", value: p => yards(p.targets, p.recYards) },
  { label: "INT", meaning: "Geworfene Interceptions", value: p => p.attempts ? p.intercepted : null },
  { label: "TD", meaning: "Touchdowns per Pass / Lauf / Fang", value: p => p.passTD + p.rushTD + p.recTD,
    display: p => [p.passTD, p.rushTD, p.recTD].join(" / ") },
];
const defenseColumns: Column<DefensePlayer>[] = [
  { label: "Tot", meaning: "Tackles gesamt inklusive Assists", value: p => p.solo + p.assists },
  { label: "Solo", meaning: "Alleinige Tackles", value: p => p.solo },
  { label: "Ast", meaning: "Unterstützte Tackles", value: p => p.assists },
  { label: "Sack/Yds", meaning: "Sacks / Yardverlust", value: p => p.sacks,
    display: (p, n) => n.format(p.sacks) + " / " + p.sackYards },
  { label: "TFL/Yds", meaning: "Tackles für Raumverlust / Yardverlust", value: p => p.tfl,
    display: (p, n) => n.format(p.tfl) + " / " + p.tflYards },
  { label: "INT", meaning: "Abgefangene Pässe", value: p => p.interceptions },
  { label: "PBU", meaning: "Abgewehrte Pässe", value: p => p.breakups },
  { label: "PD", meaning: "Verteidigte Pässe inklusive Interceptions", value: p => p.interceptions + p.breakups },
  { label: "FF", meaning: "Erzwungene Fumbles", value: p => p.forced },
  { label: "FR", meaning: "Gesicherte gegnerische Fumbles", value: p => p.recoveries },
  { label: "QBH", meaning: "Quarterback Hurries", value: p => p.hurries },
  { label: "BLK", meaning: "Geblockte Punts und Field Goals", value: p => p.blocks },
];

type SpecialPlayer = BoxPlayer & PlayerStats;
const ratio = (count: number, attempts: number) => attempts ? count + "/" + attempts : "—";
const specialColumns: Column<SpecialPlayer>[] = [
  { label: "FG", meaning: "Field Goals erzielt / versucht", value: p => p.fgAtt ? p.fg : null,
    display: p => ratio(p.fg, p.fgAtt) },
  { label: "Long", meaning: "Längstes FG", value: p => p.longest },
  { label: "PAT", meaning: "Extrapunkte per Kick erzielt / versucht", value: p => p.patAtt ? p.pat : null,
    display: p => ratio(p.pat, p.patAtt) },
  { label: "2P", meaning: "Zweipunktversuche erfolgreich / gesamt", value: p => p.twoAtt ? p.two : null,
    display: p => ratio(p.two, p.twoAtt) },
  { label: "2P Rec", meaning: "Fänge für zwei Punkte", value: p => p.catches },
  { label: "Def 2P", meaning: "Defensive Zweipunktversuche erfolgreich / gesamt",
    value: p => p.defKickAtt + p.defTurnoverAtt ? p.defKick + p.defTurnover : null,
    display: p => ratio(p.defKick + p.defTurnover, p.defKickAtt + p.defTurnoverAtt) },
  { label: "Punt", meaning: "Punts", value: p => p.punts },
  { label: "Punt Yds", meaning: "Punt-Yards", value: p => p.punts ? p.puntYards : null },
  { label: "I20", meaning: "Punts innerhalb der 20", value: p => p.inside20 },
  { label: "KO/TB", meaning: "Kickoffs / Touchbacks", value: p => p.kickoffs || null,
    display: p => p.kickoffs + "/" + p.touchbacks },
  { label: "Ret", meaning: "Returns", value: p => p.returns },
  { label: "Ret Yds", meaning: "Yards aus Returns", value: p => yards(p.returns, p.returnYards) },
  { label: "Ret TD", meaning: "Touchdowns aus Returns", value: p => p.returnTD },
  { label: "BLK", meaning: "Geblockte Kicks inklusive PAT", value: p => p.kickBlocks },
  { label: "Recov", meaning: "Gesicherte freie Kicks und Scrimmage Kicks", value: p => p.kickRecoveries },
  { label: "Muff/L", meaning: "Muffs / davon verloren", value: p => p.muffs || null,
    display: p => p.muffs + "/" + p.lost },
];

export interface StatSort {
  column: string;
  direction: "ascending" | "descending";
}
export function nextSort(previous: StatSort | null, column: string): StatSort | null {
  const initial = column === "Spieler" || column === "Pos" ? "ascending" : "descending";
  if (previous?.column !== column) return { column, direction: initial };
  if (previous.direction !== initial) return null;
  return { column, direction: initial === "ascending" ? "descending" : "ascending" };
}

function table<Row extends BoxPlayer>(rows: Row[], fields: Column<Row>[], sort: StatSort | null, locale: string) {
  const games = rows[0]?.playedOn !== undefined;
  const columns = [...fields];
  if (rows[0]?.appearances !== undefined) columns.unshift({
    label: "Sp.", meaning: "Spiele mit Werten in diesem Bereich", value: (player) => player.appearances ?? null,
  });
  const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const result = rows.slice();
  const order = sort?.column === "Spieler"
    ? (player: Row) => player.number ? Number(player.number) : null
    : sort?.column === "Spiel" ? (player: Row) => player.playedOn || null
    : columns.find((col) => col.label === sort?.column)?.value;
  if (order && sort) {
    // Unrecorded values stay at the end, even when a measured gain is negative.
    const multiplier = sort.direction === "descending" ? -1 : 1;
    const collator = new Intl.Collator(locale, { numeric: true });
    result.sort((a, b) => {
      const left = a.group.length ? order(a) : null;
      const right = b.group.length ? order(b) : null;
      if (left === null || right === null) return Number(left === null) - Number(right === null);
      return multiplier * (typeof left === "number" && typeof right === "number"
        ? left - right : collator.compare(String(left), String(right)));
    });
  }
  return {
    columns: [games ? { label: "Spiel", meaning: "Spieldatum" } : { label: "Spieler", meaning: "Trikotnummer" }, ...columns],
    rows: result.map((player) => ({
      player,
      cells: columns.map((col) => {
        const value = col.value(player);
        if (!player.group.length || value === null) return "—";
        return col.display?.(player, numbers) ?? (typeof value === "number" ? numbers.format(value) : value);
      }),
    })),
  };
}
export function offenseTable(rows: OffensePlayer[], sort: StatSort | null, locale: string) {
  return table(rows, offenseColumns, sort, locale);
}
export function defenseTable(rows: DefensePlayer[], sort: StatSort | null, locale: string) {
  return table(rows, defenseColumns, sort, locale);
}
export function specialTable(rows: SpecialPlayer[], sort: StatSort | null, locale: string) {
  return table(rows, specialColumns, sort, locale);
}

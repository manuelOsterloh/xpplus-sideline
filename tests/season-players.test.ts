import test from "node:test";
import assert from "node:assert/strict";
import { initialState, blankInput, applyPlay, type Play } from "../shared/game";
import type { SeasonGame } from "../shared/season";
import { seasonPlayers, unitRows } from "../shared/season-players";
import { defenseTable, offenseTable, specialTable } from "../shared/player-table";
import { buildSeasonPlayerCsv } from "../shared/export-csv";
import { csvRow } from "./csv-row";

const id = "11111111-2222-4333-a444-555555555555";
function match(day: string, number: string, plays: Play[], playerId: string | undefined = id): { game: SeasonGame } {
  return { game: {
    club: { name: "Original Team", short: "NEW", opponent: "Guest", opponentShort: "GST",
      primary: "#000000", secondary: "#ffffff", accent: "#eeeeee", logo: "" },
    roster: [{ team: "home", number, playerId, name: "=Sam", position: "RB", bio: "Private" },
      { team: "away", number, name: "Guest Player", position: "QB" }],
    playedOn: day, plays, isDemo: false, override: { ...initialState(), home: 3, ended: true },
  } };
}
const run = (number: string, yards: number) => applyPlay(initialState(), {
  ...blankInput(), kind: "run", player: number, yards, tackler: number, note: "Secret",
});

test("a season follows a profile across jerseys and team sides, never a repeated name or number", () => {
  const east = match("2026-03-01", "7", [run("7", 12), run("", 3)]);
  const west = match("2026-03-18", "32", [
    run("32", 11), applyPlay({ ...initialState(), possession: "away" }, {
      ...blankInput(), kind: "sack", player: "32", tackler: "32", assist: "4", yards: -5,
    }),
  ]);
  const next = match("2026-03-20", "7", [run("7", 37)], "22222222-2222-4333-a444-555555555555");
  const demo = match("2026-03-21", "32", [run("32", 52)]);
  demo.game.isDemo = true;
  const paused = match("2026-03-22", "32", [run("32", 73)]);
  paused.game.override!.ended = false;
  const players = seasonPlayers([east, paused, next, demo, west]);
  assert.equal(players.length, 3); // Two backs plus the unlisted assistant.
  assert.deepEqual(players.map((p) => p.numbers.join("/")).sort(), ["32/7", "4", "7"]);
  const index = players.findIndex((p) => p.number === "32");
  const total = players[index]!;
  assert.equal(total.stats.rushYards, 23);
  assert.equal(total.stats.solo, 0);
  assert.equal(total.stats.sacks, 0.5);
  assert.equal(total.stats.sackYards, 3);
  assert.equal(total.records[1]?.line.number, "7");
  const offense = offenseTable(unitRows(players, "offense"), { column: "Sp.", direction: "descending" }, "de");
  assert.deepEqual(offense.rows.map((r) => r.cells[0]), ["2", "1"]);
  assert.ok(offense.columns.every((col) => !col.label.includes("Sack")));
  const defense = defenseTable(unitRows(players, "defense"), { column: "Sack/Yds", direction: "descending" }, "de");
  assert.deepEqual(defense.rows.map((r) => r.cells[0]), ["1", "1"]);
  const csv = buildSeasonPlayerCsv("2026", players, "en");
  assert.doesNotMatch(csv, /11111111|Secret|Guest Player|Private/);
  const values = csvRow(csv, index);
  assert.equal(values["Games with stats"], "2");
  assert.equal(values["Jersey numbers"], "#32 / #7");
  assert.equal(values.Name, "'=Sam");
  assert.equal(values["Rushing yards"], "23");
  assert.equal(values["Defensive sacks"], "0.5");
  assert.equal(values["Sack yards"], "3");
});

test("legacy and unlisted numbers are kept separate for every match", () => {
  const games = ["01", "02", "03"].map((day) => match("2026-05-" + day, "00", [run("00", 8)]));
  for (const { game } of games) delete game.roster![0]!.playerId;
  delete games[1]!.game.roster;
  const players = seasonPlayers(games);
  assert.equal(players.length, 3);
  assert.ok(players.every((p) => !p.linked && p.records.length === 1 && p.stats.rushYards === 8));
  assert.equal(players[1]!.name, "");
  const csv = buildSeasonPlayerCsv("2026", players, "de");
  assert.equal(csvRow(csv).Einzelspiel, "1");
  assert.equal(csvRow(csv, 2).Spieldatum, "2026-05-01");
});

test("season kicking totals take the longest made FG, account for unknown distances and deduplicate PATs", () => {
  const kick = (yards: number) => applyPlay(initialState(), {
    ...blankInput(), kind: "fieldgoal", result: "good", player: "7", yards,
  });
  const a = match("2026-04-10", "7", [kick(47), applyPlay({ ...initialState(), phase: "try" }, {
    ...blankInput(), kind: "pat", result: "good", player: "7",
  })]);
  const b = match("2026-04-11", "7", [kick(32), applyPlay(initialState(), {
    ...blankInput(), kind: "punt", result: "out", player: "7", yards: 41,
  })]);
  const players = seasonPlayers([a, b]);
  assert.equal(players[0]!.stats.longest, 47);
  const specials = specialTable(unitRows(players, "special"), null, "en");
  assert.equal(specials.rows[0]!.player.group.length, 4);
  assert.deepEqual(specials.rows[0]!.cells.slice(0, 4), ["2", "2/2", "47", "1/1"]);
  const c = match("2026-04-12", "7", [kick(0), applyPlay(initialState(), {
    ...blankInput(), kind: "punt", result: "out", player: "7", yards: 0,
  })]);
  const full = seasonPlayers([a, b, c]);
  const values = csvRow(buildSeasonPlayerCsv("2026", full, "en"));
  assert.equal(values["FG made"], "3");
  assert.equal(values["Longest FG"], "");
  assert.equal(values["Punt yards"], "");
  assert.equal(values["Punts"], "2");
});

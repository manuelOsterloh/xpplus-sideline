import test from "node:test";
import assert from "node:assert/strict";
import { applyPlay, blankInput, initialState, makeDemo } from "../shared/game";
import { matchReport } from "../shared/match-report";
import { sampleRoster } from "../shared/sample-roster";

function source() {
  const plays = makeDemo();
  return {
    club: {
      name: "Home", short: "ABC", opponent: "Away", opponentShort: "DEF",
      primary: "#153022", secondary: "#84ef22", accent: "#eeeeee", logo: "",
    },
    plays,
    roster: sampleRoster(),
    isDemo: false,
    override: { ...plays.at(-1)!.after },
    playedOn: "2025-08-03",
  };
}

test("reports use confirmed scores and reveal no private notes, calls or bios", () => {
  const game = source();
  game.plays[0]!.note = "private note";
  game.plays[0]!.concept = "private call";
  game.roster[0]!.bio = "private bio";
  const report = matchReport(game, "2025", "de");
  assert.doesNotMatch(JSON.stringify(report), /private/);
  assert.match(report.date, /3\. August 2025/);
  assert.equal(report.status, "Zwischenstand · Q1 · 04:12");
  assert.deepEqual(report.total, { home: 14, away: 7 });
  assert.equal(report.columns.length, 4);
  assert.equal(report.columns[1]!.away, "-");
  assert.equal(report.leaders[0]!.home!.name, "Max Weber");
  assert.equal(report.leaders[0]!.away!.line, "2/4 · 56 Yds · 1 TD");
  assert.deepEqual(report.tables[0]!.rows[2], { label: "Yards pro Spielzug", home: "10,4", away: "11,1" });
  game.club.name = "Other";
  game.roster[0]!.name = "New player";
  game.override.home = 21;
  assert.equal(report.club.name, "Home");
  assert.equal(report.leaders[0]!.home!.name, "Max Weber");
  assert.equal(report.total.home, 14);
});

test("report identifies manual points, summarizes multiple overtimes and handles a missing date", () => {
  const game = source();
  game.override = { ...game.override, ended: true, quarter: 7, home: 16, away: 6, clock: 0 };
  const report = matchReport({ ...game, playedOn: undefined }, "2025", "en");
  assert.equal(report.date, "");
  assert.equal(report.status, "Final");
  assert.deepEqual(report.columns.at(-2), { label: "OT", home: "0", away: "0" });
  assert.deepEqual(report.columns.at(-1), { label: "+/-", home: "+2", away: "-1" });
  assert.match(report.notes.join(" "), /manual changes.*3 overtime periods.*timed plays/);
  assert.equal(report.tables[0]!.rows[2]!.home, "10.4");
});

test("the only runner is a leader even with negative yards and a pending play contributes nothing", () => {
  const first = applyPlay(initialState(), { ...blankInput(), kind: "run", player: "41", yards: -3 });
  const last = applyPlay(first.after, { ...blankInput(), kind: "run", player: "22", yards: 20 });
  const report = matchReport({ ...source(), plays: [first, { ...last, autoYardsPending: true }] }, "2026", "en");
  assert.equal(report.leaders[1]!.home!.number, "41");
  assert.equal(report.leaders[1]!.home!.name, "");
  assert.equal(report.leaders[1]!.away, null);
  assert.equal(report.leaders[0]!.home, null);
  assert.equal(report.tables[0]!.rows[0]!.home, -3);
  assert.deepEqual(report.total, { home: 0, away: 0 });
  assert.match(report.notes[0]!, /waiting for its spot/);
});

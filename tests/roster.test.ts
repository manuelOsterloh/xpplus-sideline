import test from "node:test";
import assert from "node:assert/strict";
import { findPlayers, buildRosterCsv, previewRosterCsv, MAX_ROSTER_BYTES } from "../shared/roster";
import type { StoredPlayer } from "../shared/storage";

const players: StoredPlayer[] = [
  { team: "home", number: "12", name: "Jan Müller", position: "QB", bio: "Linkshänder" },
  { team: "home", number: "22", name: "Sam Groß", position: "RB", bio: "" },
  { team: "home", number: "2", name: "Michael", position: "K", bio: "" },
  { team: "away", number: "12", name: "García", position: "TE", bio: "" },
];

test("roster and quick picker share number ranking, exact jersey and accent-insensitive search", () => {
  assert.deepEqual(findPlayers(players, "2").map((p) => p.number), ["2", "12", "12", "22"]);
  assert.deepEqual(findPlayers(players, "#2").map((p) => p.number), ["2"]);
  assert.deepEqual(findPlayers(players, "#12").map((p) => p.team), ["home", "away"]);
  for (const term of ["muller", "MUELLER", "Müller", "QB", " qb "]) assert.equal(findPlayers(players, term)[0], players[0]);
  assert.equal(findPlayers(players, "gross")[0], players[1]);
  assert.equal(findPlayers(players, "Garcia")[0], players[3]);
  assert.equal(findPlayers(players, "#oops").length, 0);
  assert.equal(players[0]!.number, "12");
});

test("DE and EN roster CSV files round-trip quoted fields and prevent formula evaluation", () => {
  const special: StoredPlayer[] = [
    { team: "home", name: 'Lee "LJ", Mike', number: "0", position: "P", bio: "Starter;\nCaptain" },
    { team: "home", name: "=Example()", number: "90", position: "DL", bio: "-10" },
  ];
  for (const locale of ["de", "en"] as const) {
    const file = buildRosterCsv(special, locale);
    assert.ok(file.startsWith("\uFEFF"));
    assert.match(file, /"'=Example\(\)"/);
    assert.match(file, /"'-10"/);
    const rows = previewRosterCsv(file, [], "home");
    assert.deepEqual(rows.map(({ player }) => player), special);
    assert.deepEqual(rows.map(({ issue }) => issue), ["", ""]);
  }
});

test("pasted rows honor the chosen team, skip existing jerseys and reject ambiguous assignments", () => {
  const text = "Name\tNr.\tPos\tBio\r\nBen\t2\tP\tOK\r\nPat\t12\tTE\r\nOne\t01\ts\r\nOther\t1\twr\r\nZed\t#99\tls\r\n";
  const rows = previewRosterCsv(text, players, "away");
  assert.deepEqual(rows.map(({ issue }) => issue), ["", "Nummer belegt", "Doppelte Nummer", "Doppelte Nummer", ""]);
  assert.deepEqual(rows[4]!.player, { team: "away", name: "Zed", number: "99", position: "LS", bio: "" });
  assert.equal(previewRosterCsv(text, players, "home")[0]!.issue, "Nummer belegt");
  assert.equal(previewRosterCsv("0;A. Player;K", players, "home")[0]?.issue, "");
  assert.equal(players.length, 4);
});

test("invalid files and oversized inputs fail with a visible reason", () => {
  for (const file of ["", "{}", "Nummer;Name", "Name,Number,Age\nTom,12,4", '1,"unclosed,WR', "1,Name,\0RB"]) {
    assert.throws(() => previewRosterCsv(file, [], "home"), /CSV prüfen/);
  }
  assert.throws(() => previewRosterCsv("0,É,RB\n".repeat(MAX_ROSTER_BYTES / 7), [], "home"), /512 KB/);
  assert.throws(() => previewRosterCsv("0,x,RB\n".repeat(501), [], "home"), /500 Spieler/);
  const rows = previewRosterCsv("100,A,WR\n0,,K\n3,B,BAD\n7,C,RB," + "x".repeat(241) + "\n2,D,LS,bio,extra", [], "home");
  assert.deepEqual(rows.map(({ issue }) => issue), ["Nummer 0–99", "Name prüfen", "Position prüfen", "Kurzprofil zu lang", "Spalten prüfen"]);
});

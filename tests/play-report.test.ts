import assert from "node:assert/strict";
import test from "node:test";
import { applyPlay, blankInput, initialState, openingKickoff, startOvertime, takeTimeout } from "../shared/game";
import { describeEntries, gainText, matchesEntry, outcomeText, playFeedback, situationText } from "../shared/play-report";
import { playLog } from "../shared/play-log";
import { buildSeasonCsv } from "../shared/export-csv";
import { localMatchDate, validMatchDate } from "../shared/new-game";
import { archiveFilename, gameScore, seasonRecord, seasonStats } from "../shared/season";
import type { ArchivedGame, StoredPlayer } from "../shared/storage";

const club = { short: "NEW", opponentShort: "OLD" };
const roster: StoredPlayer[] = [
  { team: "home", number: "12", name: "Ann Weber", position: "QB" },
  { team: "away", number: "12", name: "Opposing 12", position: "DB" },
  { team: "home", number: "2", name: "Ben Receiver", position: "WR" },
  { team: "away", number: "22", name: "Sam Defender", position: "LB" },
];

test("team-aware play log indexes calls, notes and exact numbers without translating names", () => {
  const play = applyPlay(initialState(), {
    ...blankInput(), kind: "pass", player: "12", target: "2", tackler: "22",
    yards: 12, airYards: 7, note: "Signaler", concept: "Links", coverage: "Cover 2",
  });
  const row = describeEntries(playLog([play], []), club, roster, "en")[0]!;
  assert.equal(row.facts, "#12 Ann Weber → #2 Ben Receiver");
  assert.equal(row.outcome, "First Down");
  assert.equal(row.yards, "+12");
  assert.ok(row.detail.includes("NEW · Links"));
  assert.ok(row.detail.includes("OLD · Cover 2"));
  assert.ok(row.detail.includes("7 Air Yards · 5 YAC"));
  assert.equal(matchesEntry(row, "#2 weBeR SIGNALER LINKS"), true);
  assert.equal(matchesEntry(row, "#22 defender"), true);
  assert.equal(matchesEntry(row, "#1"), false);
  assert.equal(matchesEntry(row, "opposing"), false);
});

test("phase-specific situations, translated timeouts and scores are unambiguous in overtime", () => {
  assert.equal(situationText(openingKickoff(15), "en"), "Kickoff");
  assert.equal(situationText({ ...initialState(), phase: "try" }, "de"), "Conversion");
  const ot = startOvertime({ ...initialState(), quarter: 4, clock: 0 }, "away");
  const after = takeTimeout(ot, "home");
  const play = applyPlay(after, { ...blankInput(), yards: 25 });
  const entries = playLog([play], [{ before: ot, after, at: "now", playCount: 0, timeoutTeam: "home" }]);
  const [td, timeout] = describeEntries(entries, club, roster, "en");
  assert.equal(td!.score, "0 : 6");
  assert.equal(td!.period, "OT1");
  assert.equal(td!.time, "Series 1/2");
  assert.equal(timeout!.title, "Timeout");
  assert.equal(timeout!.outcome, "0 remaining");
  assert.equal(timeout!.situation, "1st & 10");
  assert.equal(timeout!.team, "NEW");
  assert.equal(td!.team, "OLD");
});

test("the pending fourth down is not displayed as a turnover, a score or a zero yard gain", () => {
  const play = applyPlay({ ...initialState(), down: 4 }, { ...blankInput(), autoYardsPending: true });
  assert.equal(play.after.possession, "away");
  assert.equal(gainText(play), "—");
  assert.equal(outcomeText(play, "en"), "Ball spot pending");
  assert.equal(outcomeText(play, "de"), "Ballposition offen");
  const row = describeEntries(playLog([play], []), club, roster, "de")[0]!;
  assert.equal(row.score, "");
  assert.equal(row.outcome, "Ballposition offen");
});

function archived(home: number, away: number, ended: boolean): ArchivedGame {
  const state = { ...initialState(), home, away, ended };
  return {
    id: "archive-1", season: "2026", archivedAt: "2026-12-10T12:00:00Z",
    game: {
      version: 1, plays: [], adjustments: [], roster, playbook: [], isDemo: false,
      revisions: [], override: state, settings: { night: false, quarterMinutes: 12, playClock: 25 },
      club: { ...club, name: "New", opponent: "Old", primary: "#000000", secondary: "#ffffff", accent: "#eeeeee", logo: "" },
    },
  };
}

test("season records exclude unfinished games and respect final manual scoreboard corrections", () => {
  const games = [archived(27, 24, true), archived(6, 9, true), archived(34, 3, false)];
  assert.deepEqual(seasonRecord(games), { final: 2, wins: 1, losses: 1, draws: 0, pointsFor: 33, pointsAgainst: 33 });
  assert.equal(gameScore(games[0]!.game)?.home, 27);
  assert.match(archiveFilename(games[0]!), /^midfield-2026-new-old-2026-12-10-/);
});

test("season stats count each game's drives separately and weight rates by actual attempts", () => {
  const games = [archived(7, 0, true), archived(3, 7, true), archived(77, 7, false), archived(100, 0, true)];
  games[3]!.game.isDemo = true;
  const third = { ...initialState(), ball: 85, down: 3, distance: 5 };
  games[0]!.game.plays = [applyPlay(third, { ...blankInput(), yards: 15 })];
  const failed = applyPlay(third, { ...blankInput(), kind: "pass", result: "incomplete" });
  games[1]!.game.plays = [failed, { ...failed, id: "another-drive", before: { ...failed.before, drive: 2 } }];
  games[2]!.game.plays = games[3]!.game.plays = games[0]!.game.plays;
  const report = seasonStats(games);
  assert.equal(report.games.length, 2);
  assert.equal(seasonRecord(games).pointsFor, 10);
  assert.equal(report.sums.home.redzone, 3);
  assert.equal(report.sums.home.redzoneScored, 1);
  assert.equal(report.sums.home.thirdAttempts, 3);
  assert.equal(report.sums.home.thirdMade, 1);
  assert.equal(report.sums.home.yards / report.sums.home.plays, 5);
  assert.equal(report.sums.away.plays, 0);
});

test("season CSV is bilingual, groups both teams and uses real match days only", () => {
  const current = archived(20, 17, true);
  current.game.club.opponent = '=Visitors "A"';
  current.game.playedOn = "2026-10-04";
  const report = seasonStats([current, archived(0, 0, false)]);
  for (const [locale, title] of [["de", "Spieldatum"], ["en", "Game date"]] as const) {
    const lines = buildSeasonCsv("2026", report, locale).split("\r\n");
    assert.equal(lines.length, 3);
    assert.ok(lines[0]!.includes(title));
    assert.ok(lines[1]!.includes('"2026-10-04"'));
    assert.ok(lines[1]!.includes("'=Visitors"));
    assert.ok(lines[2]!.includes('"17","20"'));
    assert.ok(lines.every(row => row.split(",").length === 26));
  }
  assert.ok(archiveFilename(current).includes("2026-10-04"));
  assert.equal(localMatchDate(new Date(2026, 9, 4, 0, 2)), "2026-10-04");
  assert.ok(validMatchDate("2028-02-29"));
  for (const invalid of ["2026-02-29", "", "2026-04-31", "2026-2-1", "2026-11-28T07:00Z", null])
    assert.equal(validMatchDate(invalid), false);
});

test("scoreboard feedback shows jersey and gain, and never reports yards on a nullified snap", () => {
  const run = applyPlay(initialState(), { ...blankInput(), player: "7", yards: 1 });
  assert.equal(playFeedback(run, "de"), "Lauf #7 · +1 Yd");
  const pass = applyPlay(initialState(), { ...blankInput(), kind: "pass", player: "09", target: "30", yards: 11 });
  assert.equal(playFeedback(pass, "en"), "Pass #09 → #30 · +11 Yds · First Down");
  assert.equal(playFeedback({ ...pass, countsStats: false, firstDown: false }, "de"), "Pass · Kein Spielzug");
  const missed = applyPlay(initialState(), { ...blankInput(), kind: "pass", player: "09", result: "incomplete" });
  assert.equal(playFeedback(missed, "en"), "Pass #09 · Incomplete");
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  applyPlay, blankInput, makeDemo, initialState, openingKickoff, nextPeriod,
  type PlayInput, type State, type Penalty,
} from "../shared/game";
import { driveStatus, gameDrives, liveDrive, scoringSummary } from "../shared/drives";

const play = (state: State, patch: Partial<PlayInput>) =>
  applyPlay(state, { ...blankInput(), ...patch });
const foul: Penalty = {
  status: "accepted", timing: "dead", name: "Personal Foul", team: "home", yards: 15,
  mode: "next", keepStats: true, safety: false, halfDistance: false, foulSpot: 25, spot: "end",
};

test("touchdown drives include exactly the offensive series, not the try or kickoff", () => {
  const events = makeDemo();
  const drives = gameDrives(events);
  assert.deepEqual(drives.map((d) => [d.team, d.result, d.plays, d.yards, d.seconds]), [
    ["home", "Touchdown", 7, 75, 189],
    ["away", "Touchdown", 4, 75, 108],
    ["home", "Touchdown", 7, 75, 189],
    ["away", "Punt", 4, 3, 108],
    ["home", "Läuft", 2, 17, 54],
  ]);
  assert.equal(drives[3]!.end, 28);
  assert.equal(drives[4]!.start, 35);
  assert.deepEqual(liveDrive(events, events.at(-1)!.after), drives.at(-1));
  assert.equal(liveDrive(events.slice(0, 7), events[6]!.after), undefined);
  const score = scoringSummary(events, undefined);
  assert.deepEqual(score.adjustment, { home: 0, away: 0 });
  assert.equal(score.scoring.length, 6);
  assert.deepEqual(score.scoring.map((p) => p.kind), ["pass", "pat", "pass", "pat", "pass", "pat"]);
  assert.deepEqual(score.columns.map((e) => e.started), [true, false, false, false]);
});

test("scoring from the field goal line includes the kick as a play without its yards", () => {
  const first = play({ ...initialState(), clock: 10 }, { yards: 30, elapsed: 10 });
  const third = play(nextPeriod(first.after, 15), { yards: 10, timeEstimated: true, elapsed: 5 });
  const fg = play(third.after, { kind: "fieldgoal", result: "good", yards: 52, elapsed: 9 });
  const events = [first, third, fg];
  const [drive] = gameDrives(events);
  assert.equal(drive!.start, 25);
  assert.equal(drive!.end, 65);
  assert.equal(drive!.yards, 40);
  assert.equal(drive!.plays, 3);
  assert.equal(drive!.seconds, 24);
  assert.equal(drive!.estimated, true);
  assert.equal(drive!.result, "Field Goal");
  assert.deepEqual(scoringSummary(events, fg.after, "Q1").scoring, []);
  assert.deepEqual(scoringSummary(events, fg.after, "Q2").total, { home: 3, away: 0 });
  assert.deepEqual(scoringSummary(events, fg.after, "second").total, { home: 0, away: 0 });
});

test("a pick-six is a defensive score, never a successful offensive drive", () => {
  const run = play(initialState(), { yards: 6 });
  const pick = play(run.after, { kind: "pass", result: "interception", elapsed: 7,
    returns: [{ player: "3", team: "away", type: "interception", from: 30, to: 100, fumbled: false }] });
  const points = play(pick.after, { kind: "two", result: "good" });
  const events = [run, pick, points];
  const [drive] = gameDrives(events);
  assert.equal(drive!.result, "Return-TD");
  assert.equal(drive!.scored, false);
  assert.equal(drive!.yards, 6);
  assert.equal(drive!.seconds, null);
  const score = scoringSummary(events, { ...points.after, home: 3, away: 7 });
  assert.deepEqual(score.total, { home: 3, away: 7 });
  assert.deepEqual(score.adjustment, { home: 3, away: -1 });
  assert.deepEqual(score.scoring, [pick, points]);
  assert.equal(score.columns[0]!.away, 8);
});

test("penalty spots affect drive yardage while a repeated down is excluded from the count", () => {
  const spot = { ...initialState(), ball: 50, down: 2 };
  const repeat = play(spot, { kind: "penalty", penaltyMode: "repeat", penaltyTeam: "home", yards: 10 });
  const first = play(repeat.after, { kind: "penalty", penaltyMode: "first", penaltyTeam: "away", yards: 15 });
  const td = play(first.after, { yards: 45 });
  const [drive] = gameDrives([repeat, first, td]);
  assert.equal(drive!.group.length, 3);
  assert.equal(drive!.plays, 2);
  assert.equal(drive!.yards, 50);
});

test("kicking team dead-ball fouls after touchbacks count, kickoff time does not", () => {
  const start = play(openingKickoff(15), {
    kind: "kickoff", result: "touchback", elapsed: 3, penalties: [foul],
  });
  const score = play(start.after, { yards: 60, elapsed: 10 });
  const [drive] = gameDrives([start, score]);
  assert.deepEqual([drive!.plays, drive!.start, drive!.yards, drive!.seconds], [2, 25, 75, 10]);
  assert.equal(drive!.team, "away");
  assert.equal(liveDrive([start], start.after)?.yards, 15);
});

test("the pending fourth down is excluded from both drive totals and the scoreboard", () => {
  const first = play({ ...initialState(), down: 3, ball: 94, distance: 6 }, { yards: 2, elapsed: 0, elapsedRecorded: true });
  const pending = play(first.after, { autoYardsPending: true });
  const [drive] = gameDrives([first, pending]);
  assert.equal(drive!.result, "Läuft");
  assert.equal(drive!.plays, 1);
  assert.equal(drive!.seconds, 0);
  assert.equal(gameDrives([pending]).length, 0);
  const over = play(first.after, { yards: 2 });
  const [failed] = gameDrives([first, over]);
  assert.equal(failed!.result, "Turnover on Downs");
  assert.equal(failed!.yards, 4);
  const td = play(first.after, { yards: 4 });
  assert.equal(scoringSummary([first, { ...td, autoYardsPending: true }], undefined).scoring.length, 0);
});

test("shootout series stay distinct by quarter and never report a timed scoring drive", () => {
  const ot: State = {
    ...initialState(), quarter: 7, clock: 0, ball: 97, phase: "try",
    overtime: { round: 3, first: "home", series: 1 },
  };
  const a = play(ot, { kind: "two", result: "good" });
  const b = play(a.after, { kind: "two", result: "missed" });
  const drives = gameDrives([a, b]);
  assert.deepEqual(drives.map((d) => [d.team, d.shootout, d.scored, d.seconds]), [
    ["home", true, true, null], ["away", true, false, null],
  ]);
  const score = scoringSummary([a, b], b.after, "ot");
  assert.equal(score.columns.at(-1)!.label, "OT3");
  assert.equal(score.columns.at(-1)!.home, 2);
  assert.deepEqual(score.scoring, [a]);
});

test("the first scrimmage series is Drive 1 even after a return touchdown or kickoff foul", () => {
  const foulBeforeKick = play(openingKickoff(15), {
    kind: "penalty", penaltyMode: "repeat", penaltyTeam: "home", yards: 5,
  });
  const kick = play(foulBeforeKick.after, {
    kind: "kickoff", returns: [{ type: "kickoff", team: "away", player: "7", from: 4, to: 100, fumbled: false }],
  });
  const tryPlay = play(kick.after, { kind: "pat", result: "good" });
  const touchback = play(tryPlay.after, { kind: "kickoff", result: "touchback" });
  const log = [foulBeforeKick, kick, tryPlay, touchback];
  assert.equal(gameDrives(log).length, 0);
  assert.equal(driveStatus(log, touchback.after).number, 1);
  const run = play(touchback.after, { yards: 5 });
  log.push(run);
  assert.equal(liveDrive(log, run.after)?.number, 1);
  const turnover = play(run.after, { kind: "pass", result: "interception" });
  log.push(turnover);
  assert.equal(driveStatus(log, turnover.after).number, 2);
  assert.equal(driveStatus(log, turnover.after).current, undefined);
  const next = play(turnover.after, { yards: 5 });
  log.push(next);
  assert.deepEqual(gameDrives(log).map((d) => d.number), [1, 2]);
});

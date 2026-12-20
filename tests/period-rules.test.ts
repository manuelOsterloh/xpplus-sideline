import { csvRow } from "./csv-row";
import test from "node:test";
import assert from "node:assert/strict";
import {
  applyPlay, blankInput, canEndRegulation, captureKinds, editableInput, fairCatchDistance,
  initialState, nextPeriod, openingKickoff, regulationTry, startOvertime, takeTimeout,
  type Penalty, type PlayInput, type State,
} from "../shared/game";
import { revisePlay } from "../shared/review";
import { validState, validPlayInput } from "../shared/validation";
import { buildGameCsv } from "../shared/export-csv";

const input = (values: Partial<PlayInput> = {}): PlayInput => ({ ...blankInput(), ...values });
const atHalf = (quarter = 2): State => ({ ...initialState(), clock: 4, quarter, ball: 10 });
const fairCatch = input({ kind: "punt", result: "faircatch", yards: 40, fairCatchSpot: 50, elapsed: 4 });
const kick = input({ kind: "fieldgoal", result: "good", fairCatchKick: true });
const deadBall: Penalty = {
  status: "accepted", timing: "dead", name: "Personal Foul", team: "home", yards: 15,
  mode: "next", keepStats: true, safety: false, halfDistance: false, foulSpot: 50, spot: "end",
};

test("a fair catch as the half expires permits a kick but never a normal snap", () => {
  for (const quarter of [2, 4]) {
    const received = applyPlay(atHalf(quarter), fairCatch);
    assert.equal(received.after.clock, 0);
    assert.equal(fairCatchDistance(received.after), 60);
    assert.equal(captureKinds(received.after, "2025").includes("faircatchkick"), false);
    assert.ok(captureKinds(received.after, "2026").includes("faircatchkick"));
    assert.throws(() => applyPlay(received.after, input()), /Quarter/);
    assert.throws(() => applyPlay(received.after, { ...kick, fairCatchKick: false }), /Quarter/);
    const score = applyPlay(takeTimeout(received.after, "away"), kick);
    assert.equal(score.after.away, 3);
    assert.equal(score.yards, 60);
    assert.equal(score.after.fairCatchLine, undefined);
    assert.equal(canEndRegulation(score.after), quarter === 4);
    assert.equal(score.after.clock, 0);
    assert.equal(editableInput(score).fairCatchKick, true);
    assert.equal(validState(score.before), true);
    const csv = buildGameCsv([received, score], { short: "A", opponentShort: "B" }, "en");
    assert.equal(csvRow(csv).FairCatchKick, "false");
    assert.equal(csvRow(csv).CatchSpot, "50");
    assert.equal(csvRow(csv, 1).FairCatchKick, "true");
    assert.equal(csvRow(csv, 1).CatchSpot, "");
  }
  assert.equal(nextPeriod(applyPlay(atHalf(), fairCatch).after, 12).fairCatchLine, undefined);
  assert.equal(startOvertime(applyPlay(atHalf(4), fairCatch).after, "home").fairCatchLine, undefined);
});

test("Q1 and Q3 carry a fair catch to the next period without an untimed down", () => {
  for (const quarter of [1, 3]) {
    const received = applyPlay(atHalf(quarter), fairCatch);
    assert.throws(() => applyPlay(received.after, kick), /Fair Catch Kick/);
    const next = nextPeriod(received.after, 15);
    assert.equal(next.possession, "away");
    assert.equal(applyPlay(next, kick).after.away, 3);
  }
});

test("a fair catch kick uses the catch, succeeding spot or returned miss, never the snap allowance", () => {
  const receive = applyPlay(openingKickoff(15), {
    ...fairCatch, kind: "kickoff", fairCatchSpot: 17,
  }).after;
  assert.equal(receive.ball, 25);
  assert.equal(applyPlay(receive, kick).yards, 93);
  assert.equal(applyPlay(receive, { ...kick, result: "missed" }).after.ball, 83);
  const penalty = applyPlay(initialState(), { ...fairCatch, penalties: [deadBall] });
  assert.equal(penalty.after.fairCatchLine, 65);
  assert.equal(penalty.after.distance, 10);
  assert.equal(applyPlay(penalty.after, kick).yards, 45);
  const miss = applyPlay(penalty.after, {
    ...kick, result: "missed", returns: [{ team: "home", type: "fieldgoal", from: 0, to: 35, player: "7", fumbled: false }],
  });
  assert.equal(miss.after.possession, "home");
  assert.equal(miss.after.ball, 35);
  assert.equal(miss.after.home + miss.after.away, 0);
  assert.equal(miss.after.fairCatchLine, undefined);
});

test("only the correct receiving team gets one opportunity to elect a fair catch kick", () => {
  const received = applyPlay(initialState(), fairCatch);
  const afterSnap = applyPlay(received.after, input({ yards: 1 }));
  const foul = applyPlay(received.after, input({
    penalties: [{ ...deadBall, spot: "previous", timing: "before", yards: 5, mode: "repeat" }],
  }));
  for (const invalid of [initialState(), afterSnap.after, foul.after]) {
    assert.throws(() => applyPlay(invalid, kick), /Fair Catch Kick/);
  }
  assert.throws(() => applyPlay(received.after, { ...kick, kind: "pat" }), /Fair Catch Kick/);
  assert.equal(validState({ ...received.after, fairCatchLine: -1 }), false);
  assert.equal(validPlayInput({ ...kick, fairCatchKick: 1 }), false);
  assert.equal(validPlayInput({ ...kick, kind: "run" }), false);
  const score = applyPlay(received.after, kick);
  const corrected = revisePlay([received, score], received.id, { ...fairCatch, fairCatchSpot: 55 });
  assert.equal(corrected[1]!.yards, 55);
  assert.throws(() => revisePlay([received, score], received.id, { ...fairCatch, result: "out" }), /Fair Catch Kick/);
});

test("at 0:00 in Q4 a try is required for a tie or a one/two-point deficit, optional when narrowly ahead", () => {
  for (const difference of [-4, -3, -2, -1, 0, 1, 2, 3, 6]) {
    const td = applyPlay({ ...atHalf(4), away: 6 - difference }, input({ elapsed: 4, yards: 90 }));
    if (Math.abs(difference) > 2) {
      assert.equal(regulationTry(td.after), "omit");
      assert.equal(td.after.ended, true);
      assert.throws(() => applyPlay(td.after, input({ kind: "pat", result: "good" })), /beendet/);
    } else {
      assert.equal(regulationTry(td.after), difference > 0 ? "optional" : "required");
      assert.equal(canEndRegulation(td.after), difference > 0);
      assert.equal(applyPlay(td.after, input({ kind: "two", result: "good" })).after.home, 8);
    }
  }
  for (const state of [atHalf(2), { ...atHalf(4), clock: 5 }]) {
    const td = applyPlay(state, input({ yards: 90, elapsed: 4 }));
    assert.equal(regulationTry(td.after), undefined);
    assert.equal(td.after.phase, "try");
    assert.notEqual(td.after.ended, true);
  }
});

test("a game-ending defensive touchdown uses the returning team's lead", () => {
  const result = applyPlay({ ...atHalf(4), home: 4 }, input({
    elapsed: 4, kind: "pass", result: "interception",
    returns: [{ team: "away", type: "interception", from: 73, to: 100, player: "7", fumbled: false }],
  }));
  assert.equal(regulationTry(result.after), "optional");
  assert.ok(canEndRegulation(result.after));
});

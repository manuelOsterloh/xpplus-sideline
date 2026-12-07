import test from "node:test";
import assert from "node:assert/strict";
import {
  applyPlay,
  blankInput,
  initialState,
  takeTimeout,
} from "../shared/game";
import { reviseGame, revisePlay } from "../shared/review";
test("review replays following plays with stable ids and retains quarter boundary", () => {
  const a = applyPlay(initialState(), { ...blankInput(), yards: 2 }, "a");
  const b = applyPlay(
    { ...a.after, quarter: 2, clock: 900 },
    { ...blankInput(), yards: 1 },
    "b",
  );
  const next = revisePlay([a, b], "a", { ...a, yards: 3 });
  assert.equal(next[1]?.after.ball, 29);
  assert.equal(next[1]?.before.quarter, 2);
  assert.equal(next[1]?.id, "b");
  assert.equal(a.after.ball, 27);
});
test("review rejects invalid scoring sequence atomically", () => {
  const a = applyPlay(initialState(), { ...blankInput(), yards: 2 }, "a");
  const b = applyPlay(a.after, { ...blankInput(), yards: 1 }, "b");
  assert.throws(() => revisePlay([a, b], "a", { ...a, yards: 75 }));
  assert.equal(a.after.ball, 27);
});

test("legacy controls retain their explicit clock resets even when they cancel out in the old snapshot", () => {
  const snap = applyPlay(
    initialState(),
    { ...blankInput(), yards: 3, elapsed: 5 },
    "one",
  );
  const clockSet = { ...snap.after, clock: 500 };
  const timeout = takeTimeout(clockSet, "away");
  const restoredClock = { ...timeout, clock: snap.after.clock };
  const nextSnap = applyPlay(
    restoredClock,
    { ...blankInput(), elapsed: 2 },
    "two",
  );
  const controls = [
    { before: snap.after, after: clockSet, at: "1" },
    { before: clockSet, after: timeout, at: "2" },
    { before: timeout, after: restoredClock, at: "3" },
  ];
  const revised = reviseGame(
    [snap, nextSnap],
    "one",
    { ...snap, elapsed: 12, yards: 4 },
    controls,
    null,
  );
  assert.deepEqual(
    revised.adjustments.map((control) => control.playCount),
    [1, 1, 1],
  );
  assert.equal(revised.adjustments[1]?.timeoutTeam, "away");
  assert.equal(revised.adjustments[0]?.before.clock, 888);
  assert.equal(revised.adjustments[1]?.before.ball, 29);
  assert.deepEqual(revised.plays[1]?.before.timeouts, { home: 3, away: 2 });
  assert.equal(revised.plays[1]?.before.clock, 895);
  assert.equal(revised.plays[1]?.after.clock, 893);
  assert.equal(controls[0]?.before.clock, 895);
});

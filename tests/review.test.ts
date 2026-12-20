import test from "node:test";
import assert from "node:assert/strict";
import {
  applyPlay,
  blankInput,
  initialState,
  takeTimeout,
} from "../shared/game";
import { correctionPlan, reviseGame, revisePlay } from "../shared/review";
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


test("review preserves changed play call details when replaying later plays", () => {
  const first = applyPlay(initialState(), { ...blankInput(), yards: 2, formation: "Old" }, "a");
  const second = applyPlay(first.after, { ...blankInput(), yards: 1, formation: "Later" }, "b");
  const replacement = {
    ...first, personnel: "11", formation: "Trips", motion: "Jet", tag: "RPO", concept: "Mesh",
    alignment: "4-3", coverage: "Cover 2", coverageType: "Zone", blitz: "Mike", stunt: "Texas",
  };
  const revised = revisePlay([first, second], "a", replacement);
  for (const key of ["personnel", "formation", "motion", "tag", "concept", "alignment", "coverage", "coverageType", "blitz", "stunt"] as const)
    assert.equal(revised[0]?.[key], replacement[key]);
  assert.equal(revised[1]?.formation, "Later");
  assert.deepEqual(revised[1]?.after, second.after);
});

test("review and commit agree on the next down, current game state and affected snaps", () => {
  const a = applyPlay(initialState(), { ...blankInput(), yards: 2 }, "a");
  const b = applyPlay(a.after, { ...blankInput(), yards: 4 }, "b");
  const update = correctionPlan([a, b], a.id, { ...a, yards: 6 }, [], null);
  assert.deepEqual(update.changed, [0, 1]);
  assert.equal(update.impact.following, 1);
  assert.equal(update.impact.play.after.distance, 4);
  assert.equal(update.impact.current.ball, 35);
  assert.equal(update.impact.current.down, 1);
  assert.equal(update.impact.immediateChange, true);
  assert.equal(update.impact.currentChange, true);
  assert.equal(b.after.ball, 31);
  assert.equal(update.next.plays[1]?.after, update.impact.current);
  assert.throws(() => correctionPlan([a, b], a.id, { ...a, result: "fumble" }, [], null), /Ballbesitz vor Play 2/);
});

test("a metadata-only correction preserves the recorded suffix and any last override exactly", () => {
  const a = applyPlay(initialState(), { ...blankInput(), yards: 2 }, "a");
  const b = applyPlay(a.after, { ...blankInput(), yards: 4 }, "b");
  const override = { ...b.after, clock: 10 };
  const update = correctionPlan([a, b], a.id, { ...a, player: "7" }, [], override);
  assert.deepEqual(update.changed, [0]);
  assert.equal(update.impact.following, 0);
  assert.equal(update.impact.immediateChange, false);
  assert.equal(update.impact.currentChange, false);
  assert.equal(update.next.plays[1], b);
  assert.equal(update.next.override, override);
  assert.equal(update.impact.current.clock, 10);
});

import test from "node:test";
import assert from "node:assert/strict";
import { initialState, applyPlay, blankInput, makeDemo, teamStats } from "../shared/game";
import { callBreakdown } from "../shared/analysis";
import { distanceBand, tendencies } from "../shared/tendencies";

const plays = makeDemo();
const state = plays.at(-1)!.after;

test("the live sample matches the same drive situation, wider filters and the selected formation", () => {
  assert.deepEqual([1, 3, 4, 6, 7, 42].map(distanceBand), ["short", "short", "medium", "medium", "long", "long"]);
  const now = tendencies(plays, state, "situation");
  assert.equal(now.count, 2);
  assert.equal(now.passShare, 100);
  assert.equal(now.runShare, 0);
  assert.deepEqual(now.passes.map((p) => p.yards), [17, 0]);
  assert.equal(tendencies(plays, state, "situation", "Trips Right").passes[0]?.yards, 17);
  assert.equal(tendencies(plays, state, "situation", "Pistol").passShare, null);
  const sameDown = tendencies(plays, state, "down");
  assert.equal(sameDown.count, 5);
  assert.equal(sameDown.sacks, 1);
  assert.equal(sameDown.runShare, 20);
  assert.equal(sameDown.passShare, 80);
  const all = tendencies(plays, state, "all");
  assert.equal(all.count, 16);
  assert.equal(all.runShare! + all.passShare!, 100);
});

test("distance comparisons separate goal to go, opposing plays and non-counting plays", () => {
  const ordinary = { ...initialState(), down: 3, distance: 2, ball: 41 };
  const goal = { ...ordinary, goalToGo: true, ball: 98 };
  const snap = applyPlay(goal, { ...blankInput(), yards: 1 });
  const prior = [
    snap, { ...snap, id: "ignored", countsStats: false }, { ...snap, id: "pending", autoYardsPending: true },
    applyPlay({ ...ordinary, possession: "away" }, blankInput()),
    applyPlay(ordinary, { ...blankInput(), kind: "pass", yards: 5 }),
    applyPlay({ ...goal, distance: 7, ball: 93 }, blankInput()),
  ];
  assert.equal(tendencies(prior, ordinary, "situation").count, 1);
  assert.equal(tendencies(prior, goal, "situation").count, 2);
  assert.equal(tendencies(prior, ordinary, "down").count, 3);
  assert.equal(tendencies(prior, { ...ordinary, possession: "away" }, "all").count, 1);
  assert.equal(tendencies([], goal, "all").runShare, null);
});

test("coaching and statistical splits distinguish sacks, intentional grounding and clock-stopping plays", () => {
  const before = initialState();
  const prior = [
    applyPlay(before, { ...blankInput(), kind: "run", yards: 6 }),
    applyPlay(before, { ...blankInput(), kind: "sack", yards: -4 }),
    applyPlay(before, { ...blankInput(), kind: "grounding", yards: -7 }),
    applyPlay(before, { ...blankInput(), kind: "spike", result: "incomplete" }),
    applyPlay(before, { ...blankInput(), kind: "kneel", yards: -1 }),
  ];
  const stats = teamStats(prior, "home");
  const calls = tendencies(prior, before, "all");
  assert.equal(calls.count, 3);
  assert.equal(calls.runShare, 33);
  assert.equal(calls.sacks, 1);
  assert.equal(calls.grounding, 1);
  const official = callBreakdown(prior, "home", "concept", 0, "all")[0]!;
  assert.equal(official.runYpp, stats.rushYards / 4);
  const coaching = callBreakdown(prior, "home", "concept", 0, "all", true)[0]!;
  assert.equal(coaching.runYpp, 6);
  assert.equal(coaching.passYpp, -5.5);
  assert.equal(coaching.run, 33);
  assert.deepEqual(teamStats(prior, "home"), stats);
});

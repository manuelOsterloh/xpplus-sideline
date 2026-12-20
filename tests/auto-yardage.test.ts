import { strict as assert } from "node:assert";
import { test } from "node:test";
import { applyPlay, blankInput, initialState, individualYards, teamStats } from "../shared/game";
import { canInferYardage, inferYardage } from "../shared/auto-yardage";
import { reviseGame } from "../shared/review";

function pending(kind: "run" | "pass" | "sack" = "run") {
  const before = { ...initialState(), phase: "scrimmage" as const, possession: "home" as const, ball: 40, down: 1, distance: 10 };
  return applyPlay(before, { ...blankInput(), kind, player: "22", yards: 0, autoYardsPending: true }, "pending");
}

test("next spot revises the play, situation, individual and team statistics", () => {
  const play = pending();
  const input = inferYardage(play, 53);
  const result = reviseGame([play], play.id, input, [], null).plays;
  assert.equal(result[0]!.yards, 13);
  assert.equal(result[0]!.after.ball, 53);
  assert.equal(result[0]!.after.down, 1);
  assert.equal(result[0]!.autoYardsPending, false);
  assert.equal(teamStats(result, "home").rushYards, 13);
  assert.equal(individualYards(result[0]!, "22"), 13);
});

test("loss and no gain are inferred; invalid spots and positive sack yards are rejected", () => {
  assert.equal(inferYardage(pending(), 35).yards, -5);
  assert.equal(inferYardage(pending(), 40).yards, 0);
  assert.throws(() => inferYardage(pending(), 100));
  assert.throws(() => inferYardage(pending("sack"), 41));
});

test("returns, incomplete passes and penalties remain explicit rulings", () => {
  const input = { ...blankInput(), kind: "pass" as const };
  assert.equal(canInferYardage(input), true);
  assert.equal(canInferYardage({ ...input, result: "incomplete" }), false);
  assert.equal(canInferYardage({ ...input, result: "interception" }), false);
  assert.equal(canInferYardage({ ...input, laterals: [{ player: "1", yards: 3 }] }), false);
});


test("fourth-down provisional turnover is corrected when the next spot earns a first down", () => {
  const before = { ...initialState(), phase: "scrimmage" as const, possession: "home" as const, ball: 40, down: 4, distance: 3 };
  const play = applyPlay(before, { ...blankInput(), kind: "run", yards: 0, autoYardsPending: true }, "fourth");
  assert.equal(play.after.possession, "away");
  const corrected = reviseGame([play], play.id, inferYardage(play, 45), [], null).plays[0]!;
  assert.equal(corrected.after.possession, "home");
  assert.equal(corrected.after.down, 1);
});

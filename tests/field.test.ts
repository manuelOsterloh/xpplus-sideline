import assert from "node:assert/strict";
import test from "node:test";
import { fieldAnchor, fieldDirection, fieldX, hashPosition, readFieldAnchor } from "../shared/field";
import { initialState } from "../shared/game";

test("sideline orientation follows changes of team and end only during this half", () => {
  const start = { ...initialState(), possession: "home" as const };
  const anchor = fieldAnchor("a", start, "left");
  assert.equal(fieldDirection("a", start, anchor), "left");
  assert.equal(fieldDirection("a", { ...start, possession: "away" }, anchor), "right");
  assert.equal(fieldDirection("a", { ...start, quarter: 2 }, anchor), "right");
  assert.equal(fieldDirection("a", { ...start, quarter: 2, possession: "away" }, anchor), "left");
  assert.equal(fieldDirection("a", { ...start, quarter: 3 }, anchor), "fixed");
  assert.equal(fieldDirection("b", start, anchor), "fixed");
  assert.equal(fieldDirection("a", start, fieldAnchor("a", start, "fixed")), "fixed");
  assert.deepEqual(readFieldAnchor(JSON.stringify(anchor)), anchor);
  assert.equal(readFieldAnchor("bad"), null);
  assert.equal(readFieldAnchor(JSON.stringify({ ...anchor, left: "yes" })), null);
});

test("both series of one overtime attack the same end, even after a team change", () => {
  const state = { ...initialState(), quarter: 5, overtime: { round: 1, series: 1 as const, first: "home" as const } };
  const anchor = fieldAnchor("a", state, "left");
  assert.equal(fieldDirection("a", { ...state, possession: "away" }, anchor), "left");
  assert.equal(fieldDirection("a", { ...state, quarter: 6, overtime: { ...state.overtime, round: 2 } }, anchor), "fixed");
});

test("view coordinates are reversible and never alter credit or the offense's hash", () => {
  for (const left of [false, true]) {
    for (let yard = 0; yard <= 100; yard++) assert.equal(fieldX(fieldX(yard, left), left), yard);
    assert.equal(hashPosition("middle", left), "50%");
    assert.equal(hashPosition("left", left), hashPosition("right", !left));
  }
  assert.equal(fieldX(75, true), 25);
});

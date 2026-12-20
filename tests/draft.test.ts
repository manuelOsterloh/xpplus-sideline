import test from "node:test";
import assert from "node:assert/strict";
import { draftAnchor, readDraft } from "../shared/draft";
import { applyPlay, blankInput, initialState } from "../shared/game";

const state = initialState();
const last = applyPlay(state, { ...blankInput(), autoYardsPending: true }, "last-play");
const current = draftAnchor(state, "game-1", last);
const input = { ...blankInput(), kind: "pass", note: "Keep me" };
const saved = { ...current, input, pendingSpot: 52, conversion: null };

test("reload keeps the exact pending spot and the operator's draft", () => {
  const result = readDraft(JSON.stringify(saved), current);
  assert.equal(result?.input.note, "Keep me");
  assert.equal(result?.input.kind, "pass");
  assert.equal(result?.pendingSpot, 52);
  assert.equal(readDraft(JSON.stringify({ ...saved, pendingSpot: 100 }), current)?.pendingSpot, state.ball);
});

test("matching clocks and field positions alone do not identify a game or an open snap", () => {
  for (const anchor of [
    draftAnchor(state, "game-2", last),
    draftAnchor(state, "game-1", { ...last, id: "another" }),
    draftAnchor(state, "game-1", { ...last, autoYardsPending: false }),
    draftAnchor({ ...state, drive: 2 }, "game-1", last),
  ]) assert.equal(readDraft(JSON.stringify(saved), anchor), null);
});

test("legacy drafts restore only into legacy games and never attach to pending plays", () => {
  const legacy = JSON.stringify({ anchor: state, input });
  assert.equal(readDraft(legacy, draftAnchor(state, undefined))?.input.note, "Keep me");
  assert.equal(readDraft(legacy, draftAnchor(state, "fresh")), null);
  assert.equal(readDraft(legacy, draftAnchor(state, undefined, last)), null);
});

test("a broken draft cannot put the capture screen in an invalid state", () => {
  for (const data of [
    "{", null, "null", "false",
    ...[{ penalties: {} }, { laterals: ["bad"] }, { returns: [null] },
      { kind: "pat" }, { kind: ["run"] }, { result: {} }, { formation: [] },
      { player: {} }, { alignment: { value: "invalid" } }]
      .map((fields) => JSON.stringify({ ...saved, input: { ...input, ...fields } })),
  ]) assert.equal(readDraft(data, current), null);
});

test("stored conversion choices cannot inject extra fields or restore invalid options", () => {
  const choice = (conversion: unknown) =>
    readDraft(JSON.stringify({ ...saved, conversion }), current)?.conversion;
  assert.deepEqual(choice({ kind: "pat", result: "good", yards: 300 }), { kind: "pat", result: "good" });
  assert.equal(choice({ kind: "run", result: "good" }), null);
});

test("stored tries keep the receiver and passer while ignoring untrusted or unrelated fields", () => {
  const choice = (conversion: unknown) =>
    readDraft(JSON.stringify({ ...saved, conversion }), current)?.conversion;
  const pass = { kind: "two", result: "good", tryType: "pass", player: "12", target: "81" };
  assert.deepEqual(choice({ ...pass, yards: 99, penalties: ["bad"] }), pass);
  assert.deepEqual(choice({ ...pass, tryType: "run", player: 12 }), { kind: "two", tryType: "run", result: "good" });
  assert.deepEqual(choice({ ...pass, kind: "pat", player: "123" }), { kind: "pat", result: "good" });
});

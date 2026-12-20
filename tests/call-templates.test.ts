import test from "node:test";
import assert from "node:assert/strict";
import { makeTemplate, selectedTemplate, editTemplate, validTemplates, TEMPLATE_LIMIT } from "../shared/call-templates";
import { blankInput } from "../shared/game";
import { applyCall } from "../shared/playbook";

const input = {
  ...blankInput(), coverage: "Cover 1", coverageType: "Man", alignment: "Bear",
  personnel: "11", formation: "Trips", motion: "Jet", concept: "Mesh", tag: "X",
  player: "7", target: "11", note: "Sensitive", yards: 12, elapsed: 30,
};
const offense = makeTemplate([], "offense", "Trips X", input);
const defense = makeTemplate([], "defense", "Box", input);

test("only terms from a single unit are stored, including coverage type", () => {
  assert.deepEqual(offense.tags, { personnel: "11", formation: "Trips", motion: "Jet", concept: "Mesh", tag: "X" });
  assert.deepEqual(defense.tags, { alignment: "Bear", coverage: "Cover 1", coverageType: "Man" });
  assert.ok(validTemplates([offense, defense]));
  assert.doesNotMatch(JSON.stringify([offense, defense]), /player|target|note|Sensitive|elapsed|yards/);
  const draft = { ...input, coverage: "Cover 3", coverageType: "Zone", motion: "", tag: "", yards: -2 };
  assert.equal(selectedTemplate([offense], draft, "offense"), undefined);
  applyCall(draft, "offense", offense.tags);
  assert.equal(selectedTemplate([offense], draft, "offense"), offense);
  assert.equal(draft.coverageType, "Zone");
  applyCall(draft, "defense", defense.tags);
  assert.deepEqual(draft, { ...input, yards: -2 });
  assert.equal(selectedTemplate([defense], { ...draft, coverageType: "Zone" }, "defense"), undefined);
});

test("saved combinations have unique names per side and survive edits without changing old plays", () => {
  assert.throws(() => makeTemplate([offense], "offense", "  TRIPS   x  ", { tag: "New" }), /Vorlagennamen/);
  const sameTerms = { ...input, note: "Another note" };
  assert.throws(() => makeTemplate([offense], "offense", "Trips 2", sameTerms), /bereits gespeichert/);
  assert.throws(() => makeTemplate([], "offense", "Blank", { formation: "Nicht erfasst" }), /Begriff/);
  assert.throws(() => makeTemplate(Array(TEMPLATE_LIMIT).fill(offense), "offense", "New", input), /100/);
  const saved = [offense, defense];
  const next = editTemplate(saved, offense, "save", { name: "Box", tags: { formation: "Pistol" } });
  assert.equal(next[0]!.id, offense.id);
  assert.equal(next[0]!.tags.formation, "Pistol");
  assert.equal(offense.tags.formation, "Trips");
  assert.throws(() => editTemplate(next, offense, "remove"), /erneut/);
  assert.equal(editTemplate(next, defense, "first")[0]!.id, defense.id);
  assert.deepEqual(editTemplate(next, defense, "remove"), [next[0]]);
  assert.ok(validTemplates(next));
});

test("a transfer cannot inject player credits, a result, opposite unit tags or invalid coverage", () => {
  for (const extra of [{ coverage: "5" }, { player: "7" }, { result: "fumble" }, { motion: "" }, { tag: "x".repeat(201) }])
    assert.equal(validTemplates([{ ...offense, tags: { ...offense.tags, ...extra } }]), false);
  for (const tags of [{ coverageType: "Zone" }, { coverage: "2", coverageType: "unknown" }, []])
    assert.equal(validTemplates([{ ...defense, tags }]), false);
  assert.equal(validTemplates([{ ...defense, id: offense.id }, offense]), false);
  assert.equal(validTemplates([{ ...defense, id: "another", name: "two" }, defense]), false);
  assert.equal(validTemplates([]), true);
});

import assert from "node:assert/strict";
import test from "node:test";
import { blankInput, makeDemo } from "../shared/game";
import {
  applyCall, defaultPlaybook, describeCall, editCall, findCalls, latestCall, MAX_PLAYBOOK_ENTRIES,
  planCallNames, quickCalls, QUICK_CALLS,
} from "../shared/playbook";

test("reusing a call is scoped to the side and does not change player, direction or result", () => {
  const draft = { ...blankInput(), player: "22", note: "First", alignment: "Bear", direction: "Rechts", yards: 7 };
  const last = {
    ...blankInput(), formation: "Trips", concept: "Mesh", alignment: "4-2-5", coverage: "Cover 1",
    coverageType: "Man", player: "3", yards: -4, result: "fumble" as const,
  };
  applyCall(draft, "offense", last);
  assert.equal(describeCall(draft, "offense"), "Trips · Mesh");
  assert.equal(describeCall(draft, "defense"), "Bear");
  applyCall(draft, "defense", last);
  assert.equal(draft.coverageType, "Man");
  assert.equal(describeCall(draft, "defense"), "4-2-5 · Cover 1");
  applyCall(draft, "defense");
  assert.equal(draft.coverageType, "");
  assert.equal(describeCall(draft, "defense"), "");
  assert.equal(draft.formation, "Trips");
  applyCall(draft, "offense");
  assert.equal(describeCall(draft, "offense"), "");
  assert.equal(draft.player, "22");
  assert.equal(draft.yards, 7);
  assert.equal(draft.direction, "Rechts");
  assert.equal(draft.result, "normal");
  assert.equal(draft.note, "First");
  assert.equal(last.coverage, "Cover 1");
});

test("last tagged call ignores other teams, kicks, no-plays and pending spots", () => {
  const last = makeDemo().at(-1)!;
  const away = { ...last, before: { ...last.before, possession: "away" as const } };
  const unknown = { ...last, formation: "Nicht erfasst", personnel: "", motion: "", tag: "", concept: "" };
  const events = [
    last, unknown, away, { ...last, kind: "punt" as const }, { ...last, countsStats: false },
    { ...last, autoYardsPending: true },
  ];
  assert.equal(latestCall(events, "home", "offense"), last);
  assert.equal(latestCall(events, "away", "offense"), away);
  assert.equal(latestCall(events, "home", "defense"), unknown);
  assert.equal(latestCall([unknown], "home", "offense"), undefined);
});

test("bulk paste skips existing or duplicate terms within the category and blocks invalid values", () => {
  const book = defaultPlaybook();
  const result = planCallNames(book, "formation", "\n Pistol \r\nTrips left\nDeep   left\n DEEP left \n  Mesh ");
  assert.deepEqual(result, { names: ["Deep   left", "Mesh"], duplicates: 3, error: "" });
  assert.ok(planCallNames(book, "formation", "x".repeat(51)).error);
  assert.ok(planCallNames(book, "formation", "Nicht erfasst").error);
  const full = Array.from({ length: MAX_PLAYBOOK_ENTRIES }, () => book[0]!);
  assert.ok(planCallNames(full, "formation", "Fresh").error);
  assert.equal(planCallNames(full, "formation", "Fresh", "entry").error, "");
});

test("the shortcut list preserves selected historical tags and finds dash variants", () => {
  const book = defaultPlaybook();
  assert.equal(findCalls(book, "425")[0]?.name, "4–2–5");
  assert.equal(findCalls(book, "4-2-5")[0]?.name, "4–2–5");
  assert.equal(findCalls(book, "zone").filter(c => c.category === "coverage").length, 4);
  const terms = book.filter(c => c.category === "concept");
  assert.equal(quickCalls(terms, "Nicht erfasst").extra, false);
  assert.equal(quickCalls(terms, terms[2]!.name).extra, false);
  const selected = quickCalls(terms, "Custom term");
  assert.equal(selected.extra, true);
  assert.equal(selected.shortlist.length + 1, QUICK_CALLS);
});

test("deletion and reordering are immutable and reject stale edits", () => {
  const book = defaultPlaybook();
  const old = book.filter(c => c.category === "formation");
  const first = editCall(book, old[3]!, "first");
  const reordered = first.filter(c => c.category === "formation");
  assert.deepEqual(reordered, [old[3], old[0], old[1], old[2], ...old.slice(4)]);
  assert.deepEqual(first.filter(c => c.category !== "formation"), book.filter(c => c.category !== "formation"));
  const changed = editCall(book, old[0]!, { ...old[0]!, name: "New" });
  assert.throws(() => editCall(changed, old[0]!, "remove"));
  assert.equal(editCall(book, old[0]!, "remove").length, book.length - 1);
  assert.equal(book.find(c => c.id === old[0]?.id)?.name, "Shotgun");
});

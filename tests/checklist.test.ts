import test from "node:test";
import assert from "node:assert/strict";
import { followUp, missingDetails, nextReview, reviewQueue } from "../shared/checklist";
import { applyPlay, blankInput, initialState, openingKickoff, type PlayInput } from "../shared/game";
import { assignSuggestions, playerDefaults, suggestedPlayers } from "../shared/player-number";
import { sampleRoster } from "../shared/sample-roster";

const play = (values: Partial<PlayInput> = {}) => applyPlay(initialState(), { ...blankInput(), ...values });
const roster = sampleRoster().filter((p) => p.team === "home");

test("real games never infer a player's participation from the roster", () => {
  const draft = blankInput();
  assert.equal(draft.player, "");
  assert.equal(draft.target, "");
  for (const kind of ["run", "pass", "punt", "fieldgoal", "pat", "kickoff", "sack", "two"] as const) {
    assert.deepEqual(suggestedPlayers([], "home", kind, roster, false), { player: "", target: "" });
  }
  assert.equal(suggestedPlayers([], "home", "run", roster, true).player, "22");
  assert.equal(playerDefaults(undefined, false), "qb");
  assert.equal(playerDefaults(undefined, true), "recent");
});

test("suggestions remember only confirmed roles on the same team, preselecting just the most recent QB by default", () => {
  const a = play({ kind: "pass", player: "7", target: "12" });
  const b = play({ kind: "run", player: "21" });
  const c = play({ kind: "sack", player: "4", yards: -4 });
  const d = play({ kind: "pass", player: "77", target: "81", autoYardsPending: true });
  const group = [a, b, c, d];
  const picks = suggestedPlayers(group, "home", "pass", roster, false);
  assert.deepEqual(picks, { player: "4", target: "12" });
  assert.equal(suggestedPlayers(group, "away", "pass", [], false).player, "");
  assert.equal(suggestedPlayers(group, "home", "run", roster, false).player, "21");
  const draft = blankInput();
  draft.kind = "pass";
  assignSuggestions(draft, "qb", picks);
  assert.deepEqual([draft.player, draft.target], ["4", ""]);
  assignSuggestions(draft, "recent", picks);
  assert.deepEqual([draft.player, draft.target], ["4", "12"]);
  assignSuggestions(draft, "off", picks);
  assert.deepEqual([draft.player, draft.target], ["", ""]);
});

test("one snap with multiple missing fields counts once per category and once in total", () => {
  const a = play({ kind: "pass", yards: 7 });
  const b = play({ kind: "run", player: "0", elapsedRecorded: true });
  const c = play({ kind: "run", player: "2", autoYardsPending: true });
  const checks = followUp([a, b, c]);
  assert.equal(checks.rows.size, 2);
  assert.deepEqual(checks.counts, { player: 1, kick: 0, clock: 1, spot: 1 });
  assert.deepEqual(checks.rows.get(a.id)?.map((gap) => gap.label), ["Quarterback", "Receiver", "Spielzeit (Sek.)"]);
  assert.deepEqual(checks.rows.get(c.id)?.map((gap) => gap.label), ["Ballposition"]);
  assert.equal(checks.rows.has(b.id), false);
});

test("the checklist never demands an unrecorded optional receiver, an individual on a team punt or a time on a try", () => {
  assert.deepEqual(missingDetails(play({ kind: "pass", result: "incomplete", player: "8", elapsed: 2 })), []);
  assert.deepEqual(missingDetails(play({ kind: "punt", result: "blocked", blockedBy: "22", elapsed: 1 })), []);
  const pat = applyPlay({ ...initialState(), phase: "try" }, { ...blankInput(), kind: "pat", result: "good", player: "9" });
  assert.deepEqual(missingDetails(pat), []);
  const before = play({ kind: "run" });
  assert.deepEqual(missingDetails({ ...before, countsStats: false, elapsed: 2 }), []);
});

test("kick distances, loose balls, times and missing returners open the part of the review that needs attention", () => {
  const start = openingKickoff(12);
  const a = applyPlay(start, { ...blankInput(), kind: "kickoff", player: "8", result: "normal" });
  assert.deepEqual(missingDetails(a).map((g) => [g.area, g.section]), [["kick", "ruling"], ["clock", "details"]]);
  const b = play({ kind: "punt", result: "muff", player: "3", elapsed: 3, recoveryTeam: "away" });
  assert.deepEqual(missingDetails(b).map((g) => g.label), ["Muff durch", "Recovery durch", "Punt-Yards", "Erste Berührung"]);
  const c = play({ kind: "pass", player: "7", elapsed: 10, result: "interception" });
  assert.deepEqual(missingDetails(c).map((g) => g.label), ["Interception durch"]);
});

test("the checklist visits the tapped row first and walks its filtered matches exactly once", () => {
  const [a, b, c] = [play(), play(), play()] as const;
  const pending = play({ autoYardsPending: true });
  const queue = reviewQueue([a, pending, b, c], b.id, "player");
  assert.deepEqual(queue, { ids: [b.id, c.id, a.id], index: 0, area: "player" });
  assert.equal(reviewQueue([a, pending], pending.id, "all"), undefined);
  const second = nextReview([a,b,c], queue);
  assert.equal(second?.play, c);
  const last = nextReview([a,b,c], second?.queue);
  assert.equal(last?.play, a);
  assert.equal(nextReview([a,b,c], last?.queue), undefined);
});

test("review continuation uses the recalculated play and skips resolved or removed rows", () => {
  const [a, b, c, d] = [play(), play(), play(), play()] as const;
  const queue = reviewQueue([a,b,c,d], a.id, "player");
  const latest = { ...d, before: { ...d.before, clock: 400 } };
  const changed = [a, { ...b, player: "7" }, latest];
  const next = nextReview(changed, queue);
  assert.equal(next?.play, latest);
  assert.equal(next?.section, "main");
  assert.equal(next?.queue.index, 3);
  assert.equal(nextReview(changed, reviewQueue([a,b,c,d], a.id, "clock"))?.section, "details");
  assert.equal(nextReview([a, { ...b, autoYardsPending: true }], queue), undefined);
});

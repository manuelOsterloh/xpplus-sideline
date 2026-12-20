import { csvRow } from "./csv-row";
import test from "node:test";
import assert from "node:assert/strict";
import { applyPlay, blankInput, captureKinds, defensiveCredits, initialState, openingKickoff } from "../shared/game";
import { clearIncompatibleDetails, creditError, creditFields, setCredit } from "../shared/play-details";
import { buildGameCsv } from "../shared/export-csv";

test("the sack option is only offered on scrimmage downs, legacy options stay hidden", () => {
  assert.deepEqual(captureKinds(initialState()), ["run", "pass", "punt", "fieldgoal", "sack"]);
  assert.deepEqual(captureKinds(openingKickoff(15)), ["kickoff"]);
  assert.deepEqual(captureKinds({ ...initialState(), phase: "try" }), ["pat", "two"]);
});

test("incomplete passes drop hidden gains, laterals, air yards and tackle credits", () => {
  const draft = blankInput();
  draft.kind = "pass";
  draft.target = "81";
  draft.yards = 12;
  draft.airYards = 4;
  draft.tackler = "44";
  draft.hurry = "55";
  draft.laterals = [{ player: "7", yards: 3 }];
  draft.result = "incomplete";
  clearIncompatibleDetails(draft);
  assert.equal(draft.tackler, "");
  assert.equal(draft.airYards, null);
  assert.equal(draft.yards, 0);
  assert.deepEqual(draft.laterals, []);
  assert.equal(draft.target, "81");
  assert.deepEqual(creditFields(draft), ["breakup", "hurry"]);
  setCredit(draft, "breakup", "44");
  const play = applyPlay(initialState(), draft);
  assert.equal(defensiveCredits([play], "away", "44").breakups, 1);
  assert.equal(defensiveCredits([play], "away", "55").hurries, 1);
  assert.equal(defensiveCredits([play], "home", "55").hurries, 0);
});

test("pass rush and targets are cleared on a change to a run", () => {
  const draft = { ...blankInput(), hurry: "3", interceptor: "26", breakup: "8", tackler: "41" };
  clearIncompatibleDetails(draft);
  assert.equal(draft.target, "");
  assert.equal(draft.hurry, "");
  assert.equal(draft.interceptor, "");
  assert.equal(draft.breakup, "");
  assert.equal(draft.tackler, "41");
  assert.deepEqual(creditFields(draft), ["tackler", "assist"]);
});

test("a shared tackle requires two players, and reselecting one removes the stale assist", () => {
  const draft = blankInput();
  draft.assist = "44";
  assert.ok(creditError(draft));
  setCredit(draft, "tackler", "54");
  assert.equal(creditError(draft), "");
  setCredit(draft, "tackler", "44");
  assert.equal(draft.assist, "");
  draft.assist = "44";
  assert.ok(creditError(draft));
  setCredit(draft, "tackler", "");
  assert.equal(creditError(draft), "");
});

test("linked return credits follow corrections while explicit different returners are preserved", () => {
  const draft = blankInput();
  draft.kind = "pass";
  draft.result = "interception";
  draft.returns = [{ type: "interception", team: "away", from: 50, to: 62, fumbled: false, player: "" }];
  setCredit(draft, "interceptor", "31");
  assert.equal(draft.returns[0]!.player, "31");
  setCredit(draft, "interceptor", "24");
  assert.equal(draft.returns[0]!.player, "24");
  draft.returns[0]!.player = "15";
  setCredit(draft, "interceptor", "52");
  assert.equal(draft.returns[0]!.player, "15");
});

test("export includes optional credits, unsigned elapsed seconds and unresolved spot status", () => {
  const attempt = applyPlay(initialState(), { ...blankInput(), kind: "pass", hurry: "11", elapsed: 3 });
  const pending = applyPlay(attempt.after, { ...blankInput(), autoYardsPending: true });
  const csv = buildGameCsv([attempt, pending], { short: "H", opponentShort: "A" }, "de");
  assert.equal(csvRow(csv)["QB Hurry"], "11");
  assert.equal(csvRow(csv)["Spielzeit (Sek.)"], "3");
  assert.equal(csvRow(csv)["Ballposition offen"], "false");
  assert.equal(csvRow(csv, 1).Yards, "");
  assert.equal(csvRow(csv, 1)["Spielzeit (Sek.)"], "");
  assert.equal(csvRow(csv, 1)["Ballposition offen"], "true");
});

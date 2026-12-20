import test from "node:test";
import assert from "node:assert/strict";
import { applyPlay, blankInput, editableInput, initialState, teamStats, type PlayInput } from "../shared/game";
import { defenseBox, offenseBox } from "../shared/analysis";
import { creditError, creditFields } from "../shared/play-details";
import { missingDetails } from "../shared/checklist";
import { validPlayInput } from "../shared/validation";
import { buildGameCsv } from "../shared/export-csv";
import { csvRow } from "./csv-row";

const state = { ...initialState(), ball: 80 };
const input = (spot: number, recoveredAt: number, end: number, extra: Partial<PlayInput> = {}): PlayInput =>
  ({ ...blankInput(), result: "fumble-kept", player: "7", recoveredBy: "3", yards: end - state.ball,
    keptFumble: { kind: "teammate", spot, recoveredAt }, ...extra });

test("a teammate's fourth-down recovery is dead at the less advanced spot, even in the end zone", () => {
  const fourth = { ...state, down: 4, distance: 5 };
  for (const [spot, recoveredAt, left] of [[83, 91, 83], [89, 84, 84], [84, 100, 84]] as const) {
    const play = applyPlay(fourth, input(spot, recoveredAt, 100));
    assert.deepEqual([play.yards, play.firstDown, play.touchdown, play.after.possession, play.after.ball],
      [left - state.ball, false, false, "away", 100 - left]);
    assert.deepEqual([teamStats([play], "home").fumbles, teamStats([play], "home").turnovers], [1, 0]);
  }
  const legal = applyPlay(fourth, input(86, 100, 100));
  assert.deepEqual([legal.firstDown, legal.touchdown, legal.after.ball, legal.after.down], [true, false, 86, 1]);
  // The actual fumbler may recover and advance. Legacy explicit end spots remain valid.
  assert.equal(applyPlay(fourth, input(82, 82, 100, { recoveredBy: "7", keptFumble: undefined })).touchdown, true);
});

test("a retained fumble out of bounds between the goal lines takes the less advanced spot", () => {
  for (const [spot, recoveredAt] of [[85, 97], [92, 85]] as const) {
    const p = applyPlay(state, input(spot, recoveredAt, 97, { keptFumble: { kind: "out", spot, recoveredAt } }));
    assert.deepEqual([p.yards, p.after.ball, p.after.distance, p.recoveredBy], [5, 85, 5, ""]);
    assert.equal(creditFields(p).includes("recoveredBy"), false);
    assert.deepEqual(editableInput(p).keptFumble, p.keptFumble);
  }
  assert.equal(validPlayInput(input(83, 100, 100, { keptFumble: { kind: "out", spot: 83, recoveredAt: 100 } })), false);
});

// Statistics Manual §13, Arts. 2 and 3. Recovery beyond, at, and behind the line.
test("one rush can credit two runners with signed yardage and a single scorer", () => {
  for (const [lost, recovered, end, a, b] of [
    [85, 85, 95, 5, 10], [85, 83, 90, 3, 7], [95, 100, 100, 20, 0],
    [74, 75, 100, 0, 20], [74, 75, 78, -2, 0], [74, 73, 70, -7, -3],
    [82, 80, 83, 0, 3], [87, 87, 85, 7, -2],
  ] as const) {
    const play = applyPlay(state, input(lost, recovered, end));
    const box = offenseBox([play], [], "home");
    const runner = box.find(p => p.number === "7")!;
    const finisher = box.find(p => p.number === "3")!;
    assert.deepEqual([runner.rushAtt, runner.rushYards, runner.rushTD], [1, a, 0]);
    assert.deepEqual([finisher.rushAtt, finisher.rushYards, finisher.rushTD], [0, b, Number(end === 100)]);
    assert.equal(teamStats([play], "home").rushYards, a + b);
    assert.equal(defenseBox([play], [], "away").length, 0);
  }
});

test("a teammate in the end zone earns a receiving TD without a second catch, including in the play export", () => {
  const play = applyPlay(state, input(90, 100, 90, { kind: "pass", target: "81" }));
  const box = offenseBox([play], [], "home");
  const qb = box.find(p => p.number === "7")!;
  const receiver = box.find(p => p.number === "81")!;
  const finisher = box.find(p => p.number === "3")!;
  assert.deepEqual([qb.passYards, qb.completions, qb.passTD], [20, 1, 1]);
  assert.deepEqual([receiver.recYards, receiver.receptions, receiver.recTD], [20, 1, 0]);
  assert.deepEqual([finisher.recYards, finisher.receptions, finisher.recTD], [0, 0, 1]);
  const row = csvRow(buildGameCsv([play], { short: "A", opponentShort: "B" }, "en"));
  assert.deepEqual([row.FumbleRetention, row.FumbleSpot, row.RecoveryOrOutSpot, row.TeammateYards],
    ["teammate", "90", "100", "0"]);
});

test("fumble details stay optional, validate both spots and reject duplicate numbers", () => {
  const pending = input(82, 84, 86, { recoveredBy: "" });
  assert.ok(missingDetails(applyPlay(state, pending)).some(gap => gap.label === "Recovery durch"));
  const duplicate = input(82, 84, 86, { recoveredBy: "07" });
  assert.ok(creditError(duplicate));
  assert.throws(() => applyPlay(state, duplicate), /anderen Spieler/);
  assert.throws(() => applyPlay(state, input(82, 84, 86, { result: "normal" })), /Fumble/);
  for (const bad of [input(100, 90, 90), input(78.5, 79, 83), input(78, -2, 84), input(78, 101, 84)]) {
    assert.equal(validPlayInput(bad), false);
    assert.throws(() => applyPlay(state, bad), /Fumble/);
  }
});

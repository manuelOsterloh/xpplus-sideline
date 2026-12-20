import test from "node:test";
import assert from "node:assert/strict";
import { applyPlay, blankInput, editableInput, initialState, teamStats, type PlayInput } from "../shared/game";
import { comparisonPlays, kickingBox, offenseBox, returnBox } from "../shared/analysis";
import { buildGameCsv } from "../shared/export-csv";
import { addReturn, changeReturner, creditedReturns, selectBlock, setRecoveryOwner } from "../shared/kicks";
import { creditFields, setCredit } from "../shared/play-details";
import { validPlayInput } from "../shared/validation";
import { csvRow } from "./csv-row";

const state = { ...initialState(), ball: 30, down: 4, distance: 10 };
function block(options: Partial<PlayInput> = {}): PlayInput {
  const kick: PlayInput = { ...blankInput(), kind: options.kind ?? "punt", result: "blocked", player: "3" };
  selectBlock(kick, state);
  return { ...kick, blockedBy: "44", recoveredBy: "7", returnSpot: 80, ...options };
}

// NCAA Football Statistics Manual, Section 7, Art. 1, A.R. 1–4.
test("a blocked team punt splits one return between blocker and runner without adding a possession", () => {
  for (const runner of ["7", "44"]) {
    const input = block({ recoveredBy: runner });
    addReturn(input, state, "punt");
    const leg = input.returns![0]!;
    assert.deepEqual([leg.from, leg.to, leg.player], [80, 80, runner]);
    leg.to = 100;
    const play = applyPlay(state, input);
    assert.deepEqual([play.yards, play.puntTeam, play.after.away, play.after.phase], [0, true, 6, "try"]);
    assert.equal(validPlayInput(play), true);
    assert.equal(kickingBox([play], "home").length, 0);
    const a = teamStats([play], "home");
    const b = teamStats([play], "away");
    assert.deepEqual([a.punts, a.puntYards, a.puntNet], [1, 0, "-30.0"]);
    assert.deepEqual([b.puntReturns, b.puntReturnYards, b.returnTD], [1, 30, 1]);
    const rows = returnBox([play]).map((r) => [r.number, r.attempts, r.yards, r.td]);
    assert.deepEqual(rows, runner === "44" ? [["44", 1, 30, 1]] : [["44", 1, 10, 0], ["7", 0, 20, 1]]);
    assert.equal(play.returns?.length, 1);
    assert.equal(play.returns?.[0]?.type, "punt");
    assert.deepEqual(creditedReturns(applyPlay(state, editableInput(play))), creditedReturns(play));
  }
});

test("kicking team recovery behind the line charges the blocker a return and the team a lost fumble except on fourth", () => {
  for (const down of [3, 4]) {
    const play = applyPlay({ ...state, down }, block({ recoveryTeam: "home", returnSpot: 20 }));
    const b = teamStats([play], "away");
    const losses = down === 3 ? 1 : 0;
    assert.deepEqual([b.puntReturns, b.puntReturnYards, b.fumbles, b.turnovers], [1, 10, losses, losses]);
    assert.equal(play.turnover, false);
    assert.equal(play.after.possession, down === 3 ? "home" : "away");
    assert.equal(play.after.ball, down === 3 ? 20 : 80);
    assert.equal(comparisonPlays([play], "away").turnovers.length, losses);
    assert.equal(teamStats([play], "home").rushAttempts, 0);
  }
});

test("rush after a block starts at recovery but a first down still uses the original line to gain", () => {
  const input = block({ recoveryTeam: "home", blockRunFrom: 20, returnSpot: 40 });
  const play = applyPlay(state, input);
  assert.deepEqual([play.after.possession, play.after.down, play.after.ball, play.firstDown], ["home", 1, 40, true]);
  const a = teamStats([play], "home");
  assert.deepEqual([a.punts, a.puntYards, a.rushYards, a.rushAttempts, a.rushingFirstDowns, a.fourthMade], [1, 0, 20, 1, 1, 1]);
  assert.equal(teamStats([play], "away").puntReturnYards, 10);
  const runners = offenseBox([play], [], "home").map((p) => [p.number, p.rushAtt, p.rushYards, p.rushTD]);
  assert.deepEqual(runners, [["7", 1, 20, 0]]);
  assert.equal(comparisonPlays([play], "home").rushYards[0]?.id, play.id);
  const short = applyPlay(state, { ...input, returnSpot: 33 });
  assert.equal(short.after.possession, "away");
  assert.equal(short.firstDown, false);
  assert.equal(short.success, false);
  const score = applyPlay(state, { ...input, returnSpot: 100 });
  assert.equal(teamStats([score], "home").returnTD, 0);
  assert.equal(offenseBox([score], [], "home")[0]?.rushTD, 1);
  assert.throws(() => applyPlay(state, { ...input, blockRunFrom: 31 }), /Line/);
  const csv = csvRow(buildGameCsv([play], { short: "A", opponentShort: "B" }, "en"));
  assert.equal(csv.RushAfterBlockYards, "20");
  assert.equal(csv.BlockType, "opponent");
});

test("a blocked punt downed beyond the line belongs to the receiver and is measured to recovery", () => {
  const play = applyPlay({ ...state, distance: 3 }, block({ recoveryTeam: "home", returnSpot: 35 }));
  assert.deepEqual([play.after.possession, play.after.ball, play.yards], ["away", 65, 5]);
  assert.equal(play.firstDown, false);
  assert.deepEqual(creditedReturns(play), []);
  const short = applyPlay(state, block({ returnSpot: 14 }));
  assert.equal(short.yards, 56);
  assert.equal(teamStats([short], "home").inside20, 1);
});

test("a punt hitting a teammate can be negative and has no opponent block credit", () => {
  const play = applyPlay(state, block({ blockType: "teammate" }));
  assert.deepEqual([play.yards, play.blockedBy], [-10, ""]);
  assert.equal(creditFields(play).includes("blockedBy"), false);
  assert.equal(teamStats([play], "away").puntReturns, 0);
  assert.equal(teamStats([play], "home").puntNet, "-10.0");
});

test("a blocked field goal keeps its own kick distance and miscellaneous yards out of punting and rushing", () => {
  const line = { ...state, ball: 80, down: 3 };
  const play = applyPlay(line, block({ kind: "fieldgoal", returnSpot: 30, yards: 37,
    returns: [{ type: "fieldgoal", from: 30, to: 45, player: "7", team: "away", fumbled: false }] }));
  assert.equal(kickingBox([play], "home")[0]!.fgAtt, 1);
  assert.equal(play.yards, 37);
  const b = teamStats([play], "away");
  assert.deepEqual([b.puntReturns, b.puntReturnYards, b.fieldGoalMiscYards], [0, 0, 25]);
  assert.deepEqual(returnBox([play]).map((r) => [r.kind, r.number, r.yards]), [["fieldgoal", "44", 10], ["fieldgoal", "7", 15]]);
  const kept = applyPlay(line, block({ kind: "fieldgoal", recoveryTeam: "home", returnSpot: 75, yards: 37 }));
  assert.equal(teamStats([kept], "home").fieldGoalMiscYards, -5);
  assert.equal(teamStats([kept], "away").turnovers, 0);
  assert.equal(teamStats([kept], "home").rushAttempts, 0);
});

test("a change of owner mirrors the recovery spot, clears the run and never transfers players", () => {
  const input = block();
  addReturn(input, state, "punt");
  changeReturner(input, 0, "25");
  assert.equal(input.recoveredBy, "25");
  setCredit(input, "recoveredBy", "41");
  assert.equal(input.returns![0]!.player, "41");
  input.returns![0]!.to = 95;
  setRecoveryOwner(input, "home", "home");
  assert.deepEqual([input.recoveredBy, input.returnSpot, input.returns?.length], ["", 20, 0]);
  input.blockRunFrom = 20;
  input.returnSpot = 40;
  setRecoveryOwner(input, "home", "away");
  assert.deepEqual([input.returnSpot, input.blockRunFrom], [80, undefined]);
  assert.equal(validPlayInput({ ...input, blockRunFrom: 120 }), false);
  assert.equal(validPlayInput({ ...input, blockType: "other" }), false);
  const legacy = applyPlay(state, { ...blankInput(), kind: "punt", result: "blocked" });
  assert.equal(legacy.yards, 0);
  assert.deepEqual(creditedReturns(legacy), []);
});

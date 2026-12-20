import test from "node:test";
import assert from "node:assert/strict";
import { applyPlay, blankInput, editableInput, initialState, teamStats, tryInput, type PlayInput } from "../shared/game";
import { conversionBox, defensiveAttempt } from "../shared/conversions";
import { defenseBox, kickingBox, offenseBox, recoveryBox, returnBox } from "../shared/analysis";
import { buildGameCsv, buildPlayerCsv } from "../shared/export-csv";
import { changePlayNumber, unlistedPlayers } from "../shared/player-number";
import { clearIncompatibleDetails } from "../shared/play-details";
import { validPlayInput } from "../shared/validation";
import { missingDetails } from "../shared/checklist";
import { csvRow } from "./csv-row";

const state = { ...initialState(), phase: "try" as const, ball: 97, home: 6 };
const attempt = (args: Partial<PlayInput> = {}) => applyPlay(state,
  { ...blankInput(), kind: "two", result: "good", ...args });
const club = { short: "ABC", opponentShort: "DEF" };

test("a successful passing try credits the passer with a conversion and the receiver with points only", () => {
  const input = tryInput({ kind: "two", tryType: "pass", player: "7", target: "8", result: "good" });
  const kick = applyPlay(state, input);
  const a = conversionBox([kick], "home");
  assert.deepEqual([a.totals.pass, a.totals.twoAtt, a.totals.catches, a.totals.points], [1, 1, 1, 2]);
  assert.deepEqual(a.players.map((p) => [p.number, p.passAtt, p.pass, p.catches, p.points]),
    [["7", 1, 1, 0, 0], ["8", 0, 0, 1, 2]]);
  assert.equal(kick.after.home, 8);
  assert.equal(teamStats([kick], "home").attempts, 0);
  assert.equal(offenseBox([kick], [], "home").length, 0);
  assert.deepEqual(missingDetails(kick), []);
  const missed = attempt({ ...input, result: "missed" });
  assert.equal(conversionBox([missed], "home").players.length, 1);
  assert.equal(conversionBox([missed], "home").players[0]?.points, 0);
  assert.equal(changePlayNumber(kick, "home", "8", "88").target, "88");
  assert.deepEqual(unlistedPlayers([kick], []).map((p) => p.number), ["7", "8"]);
  const csv = buildPlayerCsv([kick], [], club, "en");
  assert.equal(csvRow(csv)["2P passes made"], "1");
  assert.equal(csvRow(csv)["Extra points scored"], "0");
  assert.equal(csvRow(csv, 1)["2P catches"], "1");
  assert.equal(csvRow(csv, 1)["Extra points scored"], "2");
  assert.equal(csvRow(csv, 1).Receptions, "0");
});

test("rushing conversions do not inflate attempts, yards or quarterback points on old tries", () => {
  const success = attempt({ player: "22", tryType: "run", yards: 3 });
  const failure = attempt({ player: "22", tryType: "run", result: "missed" });
  const cancelled = { ...success, countsStats: false };
  const b = conversionBox([success, failure, cancelled], "home");
  assert.deepEqual([b.totals.two, b.totals.twoAtt, b.totals.points], [1, 2, 2]);
  assert.deepEqual([b.players[0]?.run, b.players[0]?.runAtt, b.players[0]?.points], [1, 2, 2]);
  assert.equal(success.yards, 0);
  assert.equal(teamStats([success, failure], "home").plays, 0);
  const legacy = conversionBox([attempt({ player: "17" })], "home");
  assert.equal(legacy.players.find((p) => p.number === "17")?.points, 0);
  assert.equal(legacy.totals.points, 2);
});

test("defense needs possession for an attempt on a blocked PAT and the returner gets the points", () => {
  const block = attempt({ kind: "pat", player: "3", result: "blocked", blockedBy: "44" });
  const stopped = attempt({ ...editableInput(block), tryReturn: "kick", tryReturner: "7", tryReturnYards: 0 });
  const score = attempt({ ...editableInput(stopped), result: "defensive-two", tryReturnYards: 85 });
  const plays = [block, stopped, score];
  const a = conversionBox(plays, "home");
  const b = conversionBox(plays, "away");
  assert.deepEqual([a.totals.pat, a.totals.patAtt, a.totals.points], [0, 3, 0]);
  assert.deepEqual([b.totals.defKickAtt, b.totals.defKick, b.totals.points], [2, 1, 2]);
  assert.deepEqual(b.players.map((p) => [p.number, p.points]), [["7", 2]]);
  assert.equal(kickingBox(plays, "home")[0]?.patAtt, 3);
  assert.equal(recoveryBox(plays, "away")[0]?.blocks, 3);
  assert.deepEqual(returnBox(plays), []);
  assert.equal(teamStats(plays, "away").returnTD, 0);
  assert.equal(changePlayNumber(score, "away", "7", "14").tryReturner, "14");
  assert.equal(changePlayNumber(score, "home", "7", "14").tryReturner, "7");
  const row = csvRow(buildGameCsv([score], club, "en"));
  assert.equal(row.DefensiveTry, "kick");
  assert.equal(row.TryReturner, "7");
  assert.equal(row.TryReturnYards, "85");
});

test("extra-point interceptions and recovered fumbles are grouped separately from normal defensive stats", () => {
  const plays = [
    attempt({ tryType: "pass", result: "defensive-two", tryReturn: "interception", tryReturner: "9", tryReturnYards: 100 }),
    attempt({ tryType: "run", result: "missed", tryReturn: "fumble", tryReturner: "9", tryReturnYards: 5 }),
  ];
  const stats = conversionBox(plays, "away").totals;
  assert.deepEqual([stats.defTurnover, stats.defTurnoverAtt, stats.points], [1, 2, 2]);
  assert.equal(defenseBox(plays, [], "away").length, 0);
  assert.equal(teamStats(plays, "home").turnovers, 0);
  assert.equal(teamStats(plays, "away").intReturnYards, 0);
  assert.equal(teamStats(plays, "away").fumbleReturnYards, 0);
  assert.equal(defensiveAttempt(attempt({ result: "defensive-two" })), "unknown");
});

test("one-point safeties go to the right team and team kick errors do not penalize a kicker", () => {
  const offense = attempt({ result: "offensive-safety-one" });
  const defense = attempt({ result: "safety-one" });
  assert.equal(conversionBox([offense], "home").totals.points, 1);
  assert.equal(conversionBox([defense], "away").totals.points, 1);
  const team = attempt({ kind: "pat", player: "3", teamKick: true, result: "missed" });
  assert.equal(team.player, "");
  assert.equal(conversionBox([team], "home").totals.patAtt, 1);
  assert.equal(kickingBox([team], "home").length, 0);
  assert.deepEqual(missingDetails(team), []);
  assert.throws(() => attempt({ kind: "pat", teamKick: true }), /Team-Kick/);
});

test("changing a try never carries the opposing returner or return yards into the next result", () => {
  const draft = editableInput(attempt({ result: "defensive-two", tryReturner: "44", tryReturnYards: 87 }));
  assert.equal(validPlayInput(draft), true);
  assert.equal(validPlayInput({ ...draft, tryType: "unknown" }), false);
  assert.equal(validPlayInput({ ...draft, tryReturner: "999" }), false);
  assert.equal(validPlayInput({ ...draft, tryReturnYards: 101 }), false);
  draft.result = "good";
  clearIncompatibleDetails(draft);
  assert.equal(draft.tryReturn, undefined);
  assert.equal(draft.tryReturner, undefined);
  assert.equal(draft.tryReturnYards, undefined);
  assert.equal(validPlayInput(draft), true);
});

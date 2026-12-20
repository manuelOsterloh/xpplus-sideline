import test from "node:test";
import assert from "node:assert/strict";
import { applyPlay, blankInput, editableInput, initialState, openingKickoff, teamStats, type PlayInput } from "../shared/game";
import { recoveryBox, returnBox } from "../shared/analysis";
import { buildGameCsv, buildPlayerCsv } from "../shared/export-csv";
import { selectMuff, setRecoveryOwner } from "../shared/kicks";
import { creditFields, creditTeam } from "../shared/play-details";
import { changePlayNumber, unlistedPlayers } from "../shared/player-number";
import { validPlayInput } from "../shared/validation";
import { csvRow } from "./csv-row";

const state = { ...initialState(), ball: 30 };
const muff = (overrides: Partial<PlayInput> = {}): PlayInput => ({
  ...blankInput(), kind: "punt", player: "3", result: "muff", muffedBy: "44", recoveredBy: "44",
  muffSpot: 30, recoveryTeam: "home", measurePunt: true, returnSpot: 80, ...overrides,
});

test("a muff lost on a punt charges the receiving team with the lost ball and signed return", () => {
  const play = applyPlay(state, muff());
  assert.equal(play.after.ball, 80);
  assert.equal(play.after.possession, "home");
  assert.equal(play.after.down, 1);
  assert.equal(play.yards, 40);
  const a = teamStats([play], "home");
  const b = teamStats([play], "away");
  assert.deepEqual([a.punts, a.puntYards, a.puntNet, a.turnovers, a.inside20], [1, 40, "50.0", 0, 0]);
  assert.deepEqual([b.puntReturns, b.puntReturnYards, b.fumbles, b.turnovers], [1, -10, 1, 1]);
  assert.equal(returnBox([play])[0]?.number, "44");
  assert.equal(returnBox([play])[0]?.yards, -10);
  assert.equal(recoveryBox([play], "home")[0]!.recoveries, 1);
  assert.equal(recoveryBox([play], "home")[0]!.muffs, 0);
  assert.equal(recoveryBox([play], "away")[0]!.lost, 1);
  assert.equal(recoveryBox([play], "away")[0]!.recoveries, 0);
});

test("kickoff muff credits first touch through recovery and handles an unadvanced same-team muff", () => {
  const drop = muff({ kind: "kickoff", muffSpot: 10, returnSpot: 72 });
  const kick = applyPlay(openingKickoff(15), drop);
  assert.equal(teamStats([kick], "away").kickReturnYards, 18);
  assert.equal(kick.after.ball, 72);
  assert.equal(kick.after.possession, "home");
  setRecoveryOwner(drop, "home", "away");
  assert.equal(drop.returnSpot, 28);
  assert.equal(drop.recoveredBy, "");
  const retained = applyPlay(openingKickoff(15), { ...drop, muffSpot: 30 });
  const stats = teamStats([retained], "away");
  assert.deepEqual([stats.kickReturnYards, stats.kickReturns, stats.fumbles, stats.turnovers], [-2, 1, 1, 0]);
  const noReturn = applyPlay(openingKickoff(15), { ...drop, muffSpot: 28, muffNoReturn: true });
  assert.equal(teamStats([noReturn], "away").fumbles, 1);
  assert.equal(returnBox([noReturn]).length, 0);
});

test("muff recoveries in the end zone credit only the correct touchdown type", () => {
  const recovered = applyPlay(state, muff({ muffSpot: 8, returnSpot: 100 }));
  assert.equal(recovered.after.home, 6);
  assert.equal(recovered.after.phase, "try");
  assert.equal(teamStats([recovered], "home").inside20, 1);
  assert.equal(teamStats([recovered], "home").returnTD, 0);
  assert.equal(returnBox([recovered])[0]!.td, 0);
  const returned = applyPlay(openingKickoff(15), muff({
    kind: "kickoff", recoveryTeam: "away", muffSpot: 3, returnSpot: 100,
  }));
  assert.equal(returned.after.away, 6);
  assert.equal(returned.after.possession, "away");
  assert.equal(teamStats([returned], "away").returnTD, 1);
  assert.equal(returnBox([returned])[0]!.td, 1);
  assert.equal(returnBox([returned])[0]!.yards, 97);
});

test("no return is fabricated for an unknown spot or nullified play", () => {
  const draft = muff();
  selectMuff(draft, state);
  const play = applyPlay(state, draft);
  assert.equal(returnBox([play]).length, 0);
  assert.equal(teamStats([play], "away").turnovers, 1);
  assert.equal(teamStats([play], "home").puntNet, "—");
  const erased = { ...play, countsStats: false };
  assert.equal(recoveryBox([erased], "home").length, 0);
  assert.equal(teamStats([erased], "away").turnovers, 0);
  assert.equal(teamStats([erased], "away").fumbles, 0);
  assert.throws(() => applyPlay(state, muff({ muffSpot: 70 })), /Erste Berührung/);
  assert.throws(() => applyPlay(state, muff({ recoveryTeam: undefined })), /Recovery-Team/);
  assert.equal(validPlayInput(muff({ muffSpot: 100 })), false);
  assert.equal(validPlayInput(muff({ muffNoReturn: true })), true);
});

test("muff and recovery credits are independent even with identical jersey numbers", () => {
  const play = applyPlay(state, muff());
  const revised = changePlayNumber(play, "away", "44", "9");
  assert.equal(revised.muffedBy, "9");
  assert.equal(revised.recoveredBy, "44");
  assert.equal(changePlayNumber(revised, "home", "44", "6").recoveredBy, "6");
  assert.equal(editableInput(revised).muffedBy, "9");
  assert.equal(editableInput(revised).muffSpot, 30);
  assert.deepEqual(unlistedPlayers([play], []).filter((p) => p.number === "44").map((p) => p.team).sort(), ["away", "home"]);
  const club = { short: "ABC", opponentShort: "DEF" };
  const csv = csvRow(buildGameCsv([revised], club, "en"));
  assert.equal(csv.MuffedBy, "9");
  assert.equal(csv.FirstTouch, "30");
  assert.equal(csv.RecoveryTeam, "home");
  assert.equal(csv.ReturnSpot, "80");
  const players = buildPlayerCsv([revised], [], club, "en");
  const rows = players.split("\n").slice(1).map((_, i) => csvRow(players, i));
  assert.ok(rows.some((p) => p.Team === "ABC" && p.Number === "44" &&
    p.Muffs === "0" && p["Lost muffs"] === "0" && p["Kick recoveries"] === "1"));
  assert.ok(rows.some((p) => p.Team === "DEF" && p.Number === "9" &&
    p.Muffs === "1" && p["Lost muffs"] === "1" && p["Kick recoveries"] === "0"));
});

test("kick recoveries use the correct club and remain distinct from scrimmage recovery credits", () => {
  for (const result of ["onside", "blocked"] as const) {
    const kick = { ...blankInput(), result, kind: result === "onside" ? "kickoff" as const : "punt" as const,
      recoveryTeam: "home" as const, recoveredBy: "56", returnSpot: 47 };
    assert.ok(creditFields(kick).includes("recoveredBy"));
    assert.equal(creditTeam(kick, "home", "recoveredBy"), "home");
    assert.equal(creditTeam(kick, "home", "blockedBy"), "away");
    setRecoveryOwner(kick, "home", "away");
    assert.equal(kick.returnSpot, 53);
    assert.equal(kick.recoveredBy, "");
    assert.equal(creditTeam(kick, "home", "recoveredBy"), "away");
  }
});

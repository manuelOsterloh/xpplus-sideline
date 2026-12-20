import { changeRecoveryTeam, moveReturnPoint } from "../shared/return-chain";
import { returnBox } from "../shared/analysis";
import test from "node:test";
import assert from "node:assert/strict";
import {
  applyPlay, blankInput, editableInput, initialState, specialTeamsStats, teamStats,
  type PlayInput, type ReturnLeg,
} from "../shared/game";
import { addReturn, changeReturner, distanceUnknown, fieldGoalOptions, initialReturnSpot, measuredPunt } from "../shared/kicks";
import { revisePlay } from "../shared/review";

const line = { ...initialState(), ball: 50 };
const punt = (options: Partial<PlayInput> = {}): PlayInput =>
  ({ ...blankInput(), kind: "punt", measurePunt: true, ...options });
const returned: ReturnLeg = { team: "away", type: "punt", from: 15, to: 30, player: "7", fumbled: false };

test("punt distance comes from the catch, goal line or out spot, independent of next snap", () => {
  for (const [result, point, expected] of [
    ["faircatch", 15, 35], ["downed", 10, 40], ["out", 20, 30], ["out", 60, -10], ["touchback", 20, 50],
  ] as const) {
    const play = applyPlay(line, punt({ result, returnSpot: point, fairCatchSpot: point, yards: 12 }));
    assert.equal(play.yards, expected);
    assert.equal(play.after.ball, point);
    assert.equal(editableInput(play).measurePunt, true);
  }
  assert.equal(measuredPunt(line, punt({ returnSpot: 33 })), undefined);
  assert.equal(applyPlay(line, punt({ result: "normal", yards: 40, returnSpot: 30 })).yards, 40);
  assert.equal(applyPlay(line, punt({ result: "blocked", yards: 0 })).yards, 0);
});

test("replaying a catch corrects linked punt yards, preserving manual and legacy overrides", () => {
  for (const measurePunt of [true, false, undefined]) {
    const play = applyPlay(line, punt({ result: "faircatch", fairCatchSpot: 10, measurePunt, yards: 39 }));
    const revised = revisePlay([play], play.id, { ...editableInput(play), fairCatchSpot: 5 })[0]!;
    assert.equal(revised.after.ball, 5);
    assert.equal(revised.yards, measurePunt ? 45 : 39);
  }
  assert.equal(applyPlay(line, punt({ result: "touchback", creditedYards: 47 })).yards, 47);
});

test("inside 20 is measured before the returning team's dead ball penalty", () => {
  const foul = {
    status: "accepted", timing: "dead", name: "Personal Foul", team: "away", yards: 15,
    mode: "next", keepStats: true, safety: false, halfDistance: false, foulSpot: 30, spot: "end",
  } as const;
  const play = applyPlay(line, punt({ returns: [returned], penalties: [foul] }));
  assert.equal(play.yards, 35);
  assert.equal(play.after.ball, 15);
  assert.equal(specialTeamsStats([play], "home").inside20, 0);
  assert.equal(specialTeamsStats([play], "home").puntNet, "20.0");
  const short = applyPlay(line, punt({ returns: [{ ...returned, to: 18 }] }));
  assert.equal(specialTeamsStats([short], "home").inside20, 1);
});

test("net punt yardage excludes a later fumble recovery runback", () => {
  const play = applyPlay(line, punt({ returns: [
    { ...returned, fumbled: true },
    { team: "home", type: "fumble", from: 70, to: 75, player: "3", fumbled: true },
    { team: "away", type: "fumble", from: 25, to: 28, player: "9", fumbled: false },
  ] }));
  assert.equal(specialTeamsStats([play], "home").puntNet, "20.0");
  assert.equal(specialTeamsStats([play], "away").fumbleReturnYards, 3);
});

test("a return starts at a known catch and uses only the explicitly entered end spot", () => {
  const play = punt({ yards: 35, returnSpot: 32, kickSpotOverride: true });
  assert.equal(initialReturnSpot(line, play), 15);
  addReturn(play, line, "punt");
  assert.deepEqual(play.returns?.[0], { ...returned, player: "", to: 32 });
  addReturn(play, line, "punt");
  assert.equal(play.returns?.[1]?.type, "lateral");
  assert.equal(play.returns?.[1]?.from, 32);
  play.returns![1]!.fumbled = true;
  addReturn(play, line, "punt");
  assert.equal(play.returns?.[2]?.from, 68);
  assert.equal(play.returns?.[2]?.team, "home");
  assert.equal(play.returns?.[2]?.type, "fumble");
});

test("field goal presets use the selected holder spot and 10 end-zone yards", () => {
  assert.deepEqual(fieldGoalOptions({ ...line, ball: 80 }), [
    { depth: 7, yards: 37 }, { depth: 8, yards: 38 }, { depth: 9, yards: 39 },
  ]);
  assert.deepEqual(fieldGoalOptions({ ...line, ball: 6 }), []);
});

test("recovery follows the end of a run unless the operator chooses a different spot", () => {
  const dropped = { ...blankInput(), result: "fumble" as const, recoveryAtEnd: true, yards: 6 };
  const lost = applyPlay(line, dropped);
  assert.equal(lost.after.ball, 44);
  assert.equal(lost.after.possession, "away");
  const manual = applyPlay(line, { ...dropped, returnSpot: 39, kickSpotOverride: true });
  assert.equal(manual.after.ball, 39);
  assert.equal(applyPlay(line, { ...dropped, recoveryAtEnd: undefined, returnSpot: 38 }).after.ball, 38);
});

test("return details link the first interceptor or recovery only when no other player was credited", () => {
  for (const [type, field] of [["interception", "interceptor"], ["fumble", "recoveredBy"]] as const) {
    const play = punt();
    addReturn(play, line, type);
    changeReturner(play, 0, "35");
    assert.equal(play[field], "35");
    play[field] = "55";
    changeReturner(play, 0, "7");
    assert.equal(play[field], "55");
    assert.equal(play.returns?.[0]?.player, "7");
  }
});

test("missing and zero-yard punts remain distinguishable", () => {
  assert.equal(distanceUnknown(punt()), true);
  assert.equal(distanceUnknown(punt({ result: "blocked" })), false);
  assert.equal(distanceUnknown(punt({ result: "downed", returnSpot: 50 })), false);
  const known = applyPlay(line, punt({ result: "blocked" }));
  const missing = applyPlay(line, punt());
  assert.equal(specialTeamsStats([known, missing], "home").unmeasuredPunts, 1);
});

test("reselecting a punt result keeps a known catch except for an unmeasured muff", () => {
  assert.equal(initialReturnSpot(line, punt({ result: "faircatch", fairCatchSpot: 17 })), 17);
  assert.equal(initialReturnSpot(line, punt({ result: "out", returnSpot: 12 })), 12);
  assert.equal(initialReturnSpot(line, punt({ result: "out", returnSpot: 12, measurePunt: false, yards: 40 })), 10);
  assert.equal(distanceUnknown(punt({ result: "muff" })), true);
  assert.equal(distanceUnknown(punt({ returns: [{ ...returned, from: 50 }] })), false);
});


test("editing either side of an exchange moves the same physical spot and keeps the endpoint", () => {
  const legs: ReturnLeg[] = [
    { ...returned, to: 29 },
    { ...returned, player: "18", type: "lateral", from: 29, to: 45, fumbled: true },
    { ...returned, player: "81", type: "fumble", team: "home", from: 55, to: 61 },
  ];
  moveReturnPoint(legs, 0, "to", 31);
  assert.deepEqual(legs.map(l => [l.from, l.to]), [[15, 31], [31, 45], [55, 61]]);
  moveReturnPoint(legs, 2, "from", 63);
  assert.deepEqual(legs.map(l => [l.from, l.to]), [[15, 31], [31, 37], [63, 61]]);
  moveReturnPoint(legs, 1, "to", 41);
  assert.equal(legs[2]?.from, 59);
  changeRecoveryTeam(legs, 2, "away");
  assert.deepEqual(legs.map(l => [l.from, l.to]), [[15, 31], [31, 41], [41, 39]]);
  assert.equal(legs[2]?.player, "");
  changeRecoveryTeam(legs, 1, "home");
  assert.equal(legs[1]?.team, "away");
});

test("recovery by a teammate after a return fumble continues the original attempt", () => {
  const legs: ReturnLeg[] = [
    { ...returned, fumbled: true },
    { ...returned, player: "18", type: "fumble", from: 30, to: 40 },
  ];
  const p = applyPlay(line, punt({ returns: legs }));
  const stats = teamStats([p], "away");
  assert.deepEqual([stats.puntReturns, stats.puntReturnYards, stats.fumbles, stats.turnovers, stats.fumbleReturnYards], [1,25,1,0,0]);
  assert.deepEqual(returnBox([p]).map(r => [r.number,r.attempts,r.yards]), [["7",1,15],["18",0,10]]);
  assert.equal(p.returns?.[1]?.type, "fumble");
});

test("free kicks out of bounds use the real restraining line and charge only the chosen penalty", () => {
  const before = { ...line, ball: 35, phase: "kickoff" as const };
  const out: PlayInput = { ...blankInput(), kind: "kickoff", result: "out", returnSpot: 23 };
  for (const [option, ball, yards] of [["line", 35, 0], ["plus", 28, 5], ["rekick", 30, 5], ["spot", 23, 0]] as const) {
    const play = applyPlay(before, { ...out, kickOut: option });
    assert.equal(play.after.ball, ball);
    assert.equal(play.after.phase, option === "rekick" ? "kickoff" : "scrimmage");
    assert.equal(play.after.possession, option === "rekick" ? "home" : "away");
    assert.equal(teamStats([play], "home").penaltyYards, yards);
    assert.equal(specialTeamsStats([play], "away").kickReturns, 0);
    assert.deepEqual(editableInput(play).penalties, []);
    assert.deepEqual(applyPlay(before, play).penalties, play.penalties);
  }
  assert.equal(applyPlay({ ...before, ball: 20, freeKick: true }, { ...out, kickOut: "line" }).after.ball, 50);
  assert.equal(applyPlay(before, { ...out, kickOut: "plus", returnSpot: 96 }).after.ball, 98);
  assert.equal(applyPlay(before, out).after.ball, 23);
});

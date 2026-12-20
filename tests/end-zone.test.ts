import test from "node:test";
import assert from "node:assert/strict";
import { applyPlay, blankInput, editableInput, initialState, markReturnTouchdown, openingKickoff, teamStats, type PlayInput, type ReturnLeg } from "../shared/game";
import { defenseBox, returnBox } from "../shared/analysis";
import { interceptionTouchback } from "../shared/end-zone";
import { validPlayInput } from "../shared/validation";
import { missingDetails } from "../shared/checklist";

const pick = (): PlayInput => ({ ...blankInput(), kind: "pass", player: "7", result: "interception", interceptor: "21" });
const leg = (values: Partial<ReturnLeg> = {}): ReturnLeg => ({
  type: "interception", team: "away", player: "21", from: 3, to: 0, fumbled: false, ...values,
});

test("intercepting in the end zone for a touchback credits one zero-yard interception", () => {
  const draft = pick();
  interceptionTouchback(draft, "home");
  const play = applyPlay(initialState(), draft);
  assert.deepEqual([play.turnover, play.safety, play.after.home, play.after.possession, play.after.ball], [true, false, 0, "away", 20]);
  assert.equal(defenseBox([play], [], "away")[0]!.interceptions, 1);
  assert.deepEqual(returnBox([play]).map(r => [r.number,r.yards,r.attempts,r.td]), [["21",0,1,0]]);
  assert.ok(validPlayInput(editableInput(play)));
  interceptionTouchback(draft, "home");
  assert.deepEqual(draft.returns, []);
});

test("intercepting in the opponent's end zone can score without a return yard", () => {
  const draft = pick();
  assert.ok(markReturnTouchdown(draft, initialState(), 100));
  const play = applyPlay(initialState(), draft);
  assert.equal(play.after.away, 6);
  assert.deepEqual(returnBox([play]).map(r => [r.yards,r.td]), [[0,1]]);
  assert.equal(teamStats([play], "away").returnTD, 1);
});

test("only explicit momentum places the ball back at the catch, and changing to TD clears it", () => {
  const values = { ...pick(), returns: [leg({ endZone: "momentum" })] };
  const play = applyPlay(initialState(), values);
  assert.equal(play.after.ball, 3);
  assert.equal(play.after.possession, "away");
  assert.equal(play.after.home, 0);
  assert.equal(teamStats([play], "away").intReturnYards, 0);
  const safety = applyPlay(initialState(), { ...pick(), returns: [leg()] });
  assert.equal(safety.safety, true);
  assert.equal(safety.after.home, 2);
  assert.equal(teamStats([safety], "away").intReturnYards, -3);
  assert.ok(markReturnTouchdown(values, initialState()));
  assert.equal(values.returns[0]!.endZone, undefined);
  assert.equal(applyPlay(initialState(), values).after.away, 6);
});

test("momentum after a punt or free kick is not a return attempt", () => {
  for (const kind of ["punt", "kickoff"] as const) {
    const play = applyPlay(kind === "punt" ? initialState() : openingKickoff(15), {
      ...blankInput(), kind, player: "12", measurePunt: kind === "punt", returns: [
        leg({ type: kind, player: "", endZone: "momentum", from: 2 }),
      ],
    });
    assert.equal(play.after.ball, 2);
    assert.deepEqual(returnBox([play]), []);
    assert.deepEqual(missingDetails(play).filter(row => row.area === "player"), []);
    if (kind === "punt") {
      const stats = teamStats([play], "home");
      assert.equal(stats.inside20, 1);
      assert.equal(stats.puntYards, 98 - play.before.ball);
      assert.equal(stats.puntNet, stats.puntYards.toFixed(1));
    }
  }
});

test("a lost fumble is measured to recovery, then return yardage belongs only to the opponent", () => {
  const line = { ...initialState(), ball: 80 };
  const values = { ...blankInput(), result: "fumble" as const, yards: 5, recoveredBy: "21", recoveryAtEnd: true,
    returns: [leg({ type: "fumble", from: 13, to: 20 })] };
  const play = applyPlay(line, values);
  assert.equal(play.yards, 7);
  assert.equal(teamStats([play], "away").fumbleReturnYards, 7);
  assert.equal(applyPlay(line, { ...values, recoveryAtEnd: undefined }).yards, 5);
  const mom = applyPlay(line, { ...values, returns: [leg({ type: "fumble", endZone: "momentum" })] });
  assert.deepEqual([mom.yards, mom.after.ball, mom.after.home, returnBox([mom]).length], [17, 3, 0, 0]);
});

test("incompatible end-zone decisions are rejected on save and on import", () => {
  for (const bad of [
    leg({ endZone: "momentum", from: 5 }), leg({ endZone: "momentum", from: 0 }),
    leg({ endZone: "touchback" }), leg({ endZone: "touchback", from: 0, to: 20 }),
    leg({ endZone: "momentum", fumbled: true }), leg({ endZone: "momentum", type: "lateral" }),
  ]) {
    const values = { ...pick(), returns: [bad] };
    assert.equal(validPlayInput(values), false);
    assert.throws(() => applyPlay(initialState(), values), /Endzonenentscheidung/);
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { applyPlay, blankInput, initialState } from "../shared/game";
import { changePlayNumber, recentQuarterback, resolveJersey, rosterLinker, unlistedPlayers } from "../shared/player-number";

test("changing a jersey number preserves team-specific play and return credits", () => {
  const play = applyPlay(initialState(), { ...blankInput(), kind: "run", player: "12", tackler: "12", assist: "12", yards: 3 });
  play.returns = [{ type: "fumble", player: "12", team: "away", from: 30, to: 35, fumbled: false }];
  const home = changePlayNumber(play, "home", "12", "7");
  assert.equal(home.player, "7");
  assert.equal(home.tackler, "12");
  assert.equal(home.returns?.[0]?.player, "12");
  const away = changePlayNumber(play, "away", "12", "9");
  assert.equal(away.player, "12");
  assert.equal(away.tackler, "9");
  assert.equal(away.assist, "9");
  assert.equal(away.returns?.[0]?.player, "9");
  assert.equal(play.player, "12");
});

test("unlisted numbers are side-specific and include special teams and laterals only when involved", () => {
  const run = applyPlay(initialState(), { ...blankInput(), player: "7", tackler: "7", yards: 3 });
  const receiver = applyPlay(run.after, {
    ...blankInput(), kind: "pass", player: "0", target: "7", yards: 12, hurry: "3",
  });
  receiver.laterals = [{ player: "8", yards: 5 }];
  const punt = applyPlay(receiver.after, { ...blankInput(), kind: "punt", player: "6", returnSpot: 20 });
  punt.returns = [{ type: "punt", player: "9", team: "away", from: 30, to: 35, fumbled: false }];
  const names = [{ team: "away" as const, number: "7", name: "Guest", position: "S" }];
  assert.deepEqual(unlistedPlayers([run, receiver, punt], names).map((p) => p.team + p.number),
    ["home7", "home0", "away3", "home8", "home6", "away9"]);
  assert.deepEqual(unlistedPlayers([run], []).map((p) => p.team + p.number), ["home7", "away7"]);
});

test("a profile only resolves the matching team's numeric aliases, including zero", () => {
  const draft = { ...blankInput(), player: "7", target: "08", tackler: "7", assist: "0" };
  const names = [
    { team: "home" as const, number: "07", name: "New", position: "QB" },
    { team: "away" as const, number: "00", name: "Defense", position: "DL" },
  ];
  rosterLinker(names)(draft, initialState());
  assert.deepEqual([draft.player, draft.tackler, draft.target, draft.assist], ["07", "7", "08", "00"]);
  assert.equal(resolveJersey(names, "7"), "07");
  assert.equal(resolveJersey([], "00"), "0");
  assert.equal(resolveJersey([], "05"), "5");
  assert.equal(resolveJersey(names, "100"), "");
  assert.equal(resolveJersey(names, "WR"), "");
});

test("the last confirmed quarterback never carries across teams or picks up an incomplete entry", () => {
  const pass = applyPlay(initialState(), { ...blankInput(), kind: "pass", player: "0", yards: 12 });
  const sack = applyPlay(pass.after, { ...blankInput(), kind: "sack", player: "4", yards: -2 });
  const opponent = applyPlay({ ...initialState(), possession: "away" }, { ...blankInput(), kind: "pass", player: "5" });
  assert.equal(recentQuarterback([pass, sack, opponent], "home"), "4");
  assert.equal(recentQuarterback([pass, { ...sack, countsStats: false }], "home"), "0");
  assert.equal(recentQuarterback([pass, { ...sack, autoYardsPending: true }], "home"), "0");
  assert.equal(recentQuarterback([pass], "away"), "");
});

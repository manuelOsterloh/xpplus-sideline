import test from "node:test";
import assert from "node:assert/strict";
import { applyPlay, blankInput, defensiveCredits, editableInput, initialState, teamStats } from "../shared/game";
import { defenseBox, offenseBox } from "../shared/analysis";
import { creditError, creditFields, clearIncompatibleDetails, setCredit } from "../shared/play-details";
import { lossYards } from "../shared/defense";
import { inferYardage } from "../shared/auto-yardage";
import { buildGameCsv, buildPlayerCsv } from "../shared/export-csv";
import { changePlayNumber, jerseyExcluded, unlistedPlayers } from "../shared/player-number";
import { validPlayInput } from "../shared/validation";
import { csvRow } from "./csv-row";

const club = { short: "ABC", opponentShort: "DEF" };
const pressure = { ...blankInput(), kind: "sack" as const, yards: -12, player: "7", tackler: "22", pressureGrounding: true };

test("NCAA basic interpretations, third and 15 at midfield, pressure forces grounding 12 yards deep", () => {
  const before = { ...initialState(), down: 3, distance: 15, ball: 50 };
  const play = applyPlay(before, pressure);
  const stats = teamStats([play], "home");
  assert.deepEqual([play.after.down, play.after.distance, play.after.ball], [4, 27, 38]);
  assert.deepEqual([stats.thirdAttempts, stats.thirdMade, stats.penaltyCount, stats.penaltyYards], [1, 0, 1, 0]);
  assert.deepEqual([stats.rushYards, stats.rushAttempts, stats.attempts, stats.sacks], [-12, 1, 0, 1]);
  const qb = offenseBox([play], [], "home")[0]!;
  assert.deepEqual([qb.number, qb.rushAtt, qb.rushYards], ["7", 1, -12]);
  const d = defenseBox([play], [], "away")[0]!;
  assert.deepEqual([d.number, d.solo, d.sacks, d.sackYards, d.tfl, d.tflYards], ["22", 1, 1, 12, 1, 12]);
  assert.equal(creditFields(play).includes("assist"), false);
  assert.throws(() => applyPlay(before, { ...pressure, assist: "4" }), /Assist/);
  const edit = editableInput(play);
  assert.deepEqual(edit.penalties, []);
  const revised = applyPlay(before, { ...edit, yards: -7 });
  assert.equal(revised.penalties?.length, 1);
  assert.equal(revised.penalties?.[0]?.foulSpot, 43);
  const normal = applyPlay(before, { ...editableInput(revised), pressureGrounding: undefined });
  assert.equal(normal.penalties?.length, 0);
  assert.equal(csvRow(buildGameCsv([play], club, "en")).ForcedGrounding, "true");
});

test("pressured grounding on the goal line is one safety and one zero-yard penalty", () => {
  const play = applyPlay({ ...initialState(), ball: 5 }, { ...pressure, yards: -5 });
  assert.deepEqual([play.after.away, play.after.ball, play.after.phase, play.after.possession], [2, 20, "kickoff", "home"]);
  assert.equal(play.safety, true);
  assert.equal(teamStats([play], "home").penaltyCount, 1);
  assert.equal(defensiveCredits([play], "away", "22").sackYards, 5);
  assert.equal(validPlayInput(play), true);
});

test("a sack needs a loss including in spot mode, and a pending one has no premature penalty", () => {
  const before = initialState();
  assert.throws(() => applyPlay(before, { ...pressure, yards: 0 }), /Yardverlust/);
  const pending = applyPlay(before, { ...pressure, yards: 0, autoYardsPending: true });
  assert.equal(pending.penalties?.length, 0);
  assert.throws(() => applyPlay(before, inferYardage(pending, before.ball)), /Yardverlust/);
  const final = applyPlay(before, inferYardage(pending, 17));
  assert.equal(teamStats([final], "home").penaltyCount, 1);
  assert.equal(defensiveCredits([final], "away", "22").tflYards, 8);
});

test("split losses including odd yardage give each defender half a sack or tackle for loss", () => {
  for (const kind of ["run", "sack", "pass"] as const) {
    for (const yards of [-1, -6, -9]) {
      for (const extra of [true, false]) {
        const play = applyPlay(initialState(), {
          ...blankInput(), kind, yards, tackler: "88", assist: "44", lossExtraToAssist: extra,
        });
        const first = defensiveCredits([play], "away", "88");
        const second = defensiveCredits([play], "away", "44");
        assert.equal(first.tfl, 0.5);
        assert.equal(second.tfl, 0.5);
        assert.equal(first.assists, 1);
        assert.equal(second.solo, 0);
        assert.equal(first.tflYards + second.tflYards, -yards);
        assert.equal(second.tflYards, (extra ? Math.ceil : Math.floor)(-yards / 2));
        assert.equal(first.sackYards + second.sackYards, kind === "sack" ? -yards : 0);
        assert.equal(lossYards(play, "8"), 0);
      }
    }
  }
  const play = applyPlay(initialState(), { ...blankInput(), kind: "sack", yards: -9, tackler: "88", assist: "44", lossExtraToAssist: true });
  const row = csvRow(buildGameCsv([play], club, "en"));
  assert.deepEqual([row.TackleLossYards, row.AssistLossYards], ["4", "5"]);
  const players = buildPlayerCsv([play], [], club, "en");
  const assist = csvRow(players, 1);
  assert.deepEqual([assist.Number, assist["TFL yards"], assist["Sack yards"]], ["44", "5", "5"]);
});

test("a deflection and an interception belong to different defenders, and a second tip survives roster renumbering", () => {
  const draft = { ...blankInput(), kind: "pass" as const, result: "interception" as const, player: "4", interceptor: "5", breakup: "8" };
  assert.ok(creditFields(draft).includes("secondBreakup"));
  setCredit(draft, "secondBreakup", "12");
  assert.equal(creditError(draft), "");
  const play = applyPlay(initialState(), draft);
  const defended = defenseBox([play], [], "away");
  assert.equal(defended.find((p) => p.number === "8")?.breakups, 1);
  assert.equal(defended.find((p) => p.number === "5")?.breakups, 0);
  assert.equal(defended.find((p) => p.number === "5")?.interceptions, 1);
  assert.equal(defended.find((p) => p.number === "12")?.breakups, 1);
  assert.equal(changePlayNumber(play, "away", "12", "52").secondBreakup, "52");
  assert.ok(unlistedPlayers([play], []).some((p) => p.number === "12" && p.team === "away"));
  assert.equal(csvRow(buildGameCsv([play], club, "en")).SecondBreakup, "12");
  assert.notEqual(creditError({ ...draft, secondBreakup: "05" }), "");
  assert.equal(validPlayInput({ ...play, secondBreakup: "05" }), false);
  assert.equal(jerseyExcluded("05", ["8", "5"]), true);
  setCredit(draft, "interceptor", "8");
  assert.equal(draft.breakup, "12");
  assert.equal(draft.secondBreakup, undefined);
  const complete = { ...draft, result: "normal" as const };
  clearIncompatibleDetails(complete);
  assert.equal(complete.breakup, "");
  assert.equal(complete.interceptor, "");
});

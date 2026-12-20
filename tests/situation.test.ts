import { csvRow } from "./csv-row";
import test from "node:test";
import assert from "node:assert/strict";
import {
  applyPlay,
  blankInput,
  initialState,
  nextPeriod,
  openingKickoff,
  parseClockInput,
} from "../shared/game";
import { validState } from "../shared/storage";
import { buildGameCsv } from "../shared/export-csv";

test("new games and the second half start with a kickoff; a touchback starts a series", () => {
  const opening = openingKickoff(12, "away");
  assert.equal(opening.clock, 720);
  assert.equal(opening.ball, 35);
  const resumed = applyPlay(opening, {
    ...blankInput(),
    kind: "kickoff",
    result: "touchback",
  }).after;
  assert.equal(resumed.possession, "home");
  assert.equal(resumed.phase, "scrimmage");
  const halftime = nextPeriod(
    { ...resumed, clock: 0, quarter: 2, ball: 78 },
    12,
    "home",
  );
  assert.equal(halftime.phase, "kickoff");
  assert.equal(halftime.ball, 35);
  assert.equal(halftime.possession, "home");
});

test("the pre-snap hash and edited play clock are recorded with the play", () => {
  const state = { ...initialState(), hash: "left" as const, playClock: 17 };
  const play = applyPlay(state, {
    ...blankInput(),
    yards: 4,
    direction: "Rechts",
  });
  assert.equal(play.before.playClock, 17);
  assert.equal(play.after.playClock, undefined);
  const csv = buildGameCsv([play], { short: "H", opponentShort: "A" }, "en");
  const record = csvRow(csv);
  assert.equal(record.Hash, "left");
  assert.equal(record["Recorded Play Clock (sec.)"], "17");
  assert.equal(record.SpotPending, "false");
  assert.equal(record.Throwaway, "false");
  assert.equal(play.before.hash, "left");
  assert.equal(play.after.hash, "left");
  const turnover = applyPlay(
    { ...state, down: 4 },
    { ...blankInput(), yards: 1 },
  );
  assert.equal(turnover.after.possession, "away");
  assert.equal(turnover.after.hash, "right");
});

test("legacy situation snapshots are accepted and invalid field controls are rejected", () => {
  const legacy = initialState();
  delete legacy.hash;
  assert.ok(validState(legacy));
  assert.ok(validState({ ...legacy, hash: "middle", playClock: 0 }));
  assert.equal(validState({ ...legacy, hash: "upfield" }), false);
  assert.equal(validState({ ...legacy, playClock: 41 }), false);
});


test("stadium clock accepts MM:SS and tablet keypad digits without accepting invalid seconds", () => {
  for (const [raw, seconds] of [
    ["0", 0], ["05", 5], ["59", 59], ["100", 60], ["412", 252], ["0412", 252], ["4:12", 252],
    [" 04:12 ", 252], ["1500", 900], ["00:00", 0],
  ] as const) assert.equal(parseClockInput(raw), seconds, raw);
  for (const raw of ["", "60", "995", "15:60", "0:1", "12:7", "00123", "-12", "1.25", " :30"])
    assert.equal(parseClockInput(raw), null, raw);
});

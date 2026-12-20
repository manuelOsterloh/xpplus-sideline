import test from "node:test";
import assert from "node:assert/strict";
import { recognizeCall } from "../shared/voice-call";
import { defaultPlaybook, describeCall } from "../shared/playbook";
import { editableInput, applyPlay, blankInput, initialState } from "../shared/game";
import { validPlayInput } from "../shared/validation";
import { buildGameCsv } from "../shared/export-csv";

const entries = defaultPlaybook();
test("voice proposals keep snap, formation and defensive coverage separate", () => {
  const spoken = "Eleven, shotgun, Trips Right Jet inside zone. Cover two!";
  assert.deepEqual(recognizeCall(spoken, "offense", entries, []), {
    personnel: "11", snap: "Shotgun", formation: "Trips Right", motion: "Jet", concept: "Inside Zone",
  });
  assert.deepEqual(recognizeCall(spoken, "defense", entries, []), { coverage: "Cover 2", coverageType: "Zone" });
  assert.deepEqual(recognizeCall("Mike Cover drei", "defense", entries, []), { blitz: "Mike", coverage: "Cover 3", coverageType: "Zone" });
  assert.deepEqual(recognizeCall("unknown call", "offense", entries, []), {});
  assert.deepEqual(recognizeCall("blue 42", "offense", entries, [
    { id: "1", name: "Blue 42", side: "offense", tags: { snap: "Wildcat", concept: "Power" } },
  ]), { snap: "Wildcat", concept: "Power" });
});
test("snap, original call and scorer survive editing and export without changing yardage", () => {
  const play = applyPlay(initialState(), { ...blankInput(), snap: "Under Center", formation: "Trips Left",
    audibleFrom: "Shotgun · Mesh", recordedBy: "Mara", yards: 7 });
  const draft = editableInput(play);
  assert.equal(describeCall(draft, "offense"), "Under Center · Trips Left");
  assert.equal(draft.audibleFrom, "Shotgun · Mesh");
  assert.equal(draft.recordedBy, "Mara");
  assert.equal(play.after.ball, 32);
  assert.equal(validPlayInput({ ...play, snap: "invalid" }), false);
  assert.match(buildGameCsv([play], { short: "A", opponentShort: "B" }, "en"), /"Under Center","Shotgun · Mesh","Mara"/);
});

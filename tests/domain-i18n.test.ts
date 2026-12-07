import test from "node:test";
import assert from "node:assert/strict";
import { applyPlay, blankInput, initialState } from "../shared/game";
import { revisePlay } from "../shared/review";
import { parseSnapshot, type GameSnapshot } from "../shared/storage";
import { translateDomain } from "../shared/messages-domain";

function messageFrom(action: () => unknown) {
  try {
    action();
  } catch (error) {
    assert.ok(error instanceof Error);
    return error.message;
  }
  throw new Error("Expected a validation failure");
}

test("rule and replay errors keep the play number and translate the underlying reason", () => {
  const input = { ...blankInput(), yards: 5 };
  const original = applyPlay(initialState(), input, "test-play");
  const reason = messageFrom(() =>
    revisePlay([original], original.id, { ...input, yards: 200 }),
  );
  assert.equal(
    translateDomain(reason),
    "Review at play 1: The end spot is outside the field.",
  );
  assert.equal(
    translateDomain(
      "Review verändert Ballbesitz vor Play 12. Folgeplays zuerst prüfen.",
    ),
    "This correction changes possession before play 12. Review subsequent plays first.",
  );
});

test("backup errors translate the failing field while preserving the existing-data guarantee", () => {
  const message = messageFrom(() =>
    parseSnapshot('{"version":0}', {} as GameSnapshot),
  );
  assert.equal(
    translateDomain(message),
    "Invalid backup: file format or version. Your current data is unchanged.",
  );
});

test("stored direction and unknown custom labels remain distinct", () => {
  assert.equal(translateDomain("Links"), "Left");
  assert.equal(translateDomain("Mitte"), "Middle");
  assert.equal(translateDomain("Power Rechts"), "Power Rechts");
  assert.equal(translateDomain("constructor"), "constructor");
});

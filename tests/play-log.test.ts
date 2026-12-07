import assert from "node:assert/strict";
import test from "node:test";
import {
  applyPlay,
  blankInput,
  initialState,
  takeTimeout,
} from "../shared/game";
import { filterPlayLog, playLog } from "../shared/play-log";
import { describeCall } from "../shared/playbook";

test("offensive and defensive calls remain paired on their snap, with concept before tag", () => {
  const draft = {
    ...blankInput(),
    formation: "Trips",
    concept: "Mesh",
    tag: "X Out",
    alignment: "4–3",
    coverage: "Cover 2",
  };
  const play = applyPlay(initialState(), draft, "snap");
  assert.equal(describeCall(play, "offense"), "Trips · Mesh · X Out");
  assert.equal(describeCall(play, "defense"), "4–3 · Cover 2");
  assert.equal(
    describeCall(applyPlay(play.after, blankInput(), "next"), "defense"),
    "",
  );
});

test("timeouts appear in sequence between snaps, including consecutive timeouts at the same clock", () => {
  const first = applyPlay(initialState(), blankInput(), "first");
  const home = takeTimeout(first.after, "home");
  const away = takeTimeout(home, "away");
  const second = applyPlay(away, blankInput(), "second");
  const controls = [
    {
      before: first.after,
      after: home,
      timeoutTeam: "home" as const,
      playCount: 1,
      at: "now",
    },
    {
      before: home,
      after: away,
      timeoutTeam: "away" as const,
      playCount: 1,
      at: "now",
    },
  ];
  const entries = playLog([first, second], controls);
  assert.deepEqual(
    entries.map((r) => (r.type === "play" ? r.play.id : r.team)),
    ["second", "away", "home", "first"],
  );
  assert.deepEqual(
    filterPlayLog(entries, "away").map((r) => r.id),
    ["timeout-1"],
  );
  assert.equal(filterPlayLog(entries, "timeouts").length, 2);
  assert.equal(filterPlayLog(entries, "scoring").length, 0);
  assert.deepEqual(
    playLog(
      [first, second],
      controls.map(({ before, after, at }) => ({ before, after, at })),
    ),
    entries,
  );
  assert.equal(
    playLog([], [{ before: initialState(), after: home, at: "now" }]).length,
    0,
  );
});

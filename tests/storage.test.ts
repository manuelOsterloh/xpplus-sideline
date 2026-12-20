import test from "node:test";
import { DRAFT_KEY, draftAnchor } from "../shared/draft";
import { createDeviceStorage, recoveryCopies } from "../shared/device-storage";
import assert from "node:assert/strict";
import { makeDemo, initialState, blankInput } from "../shared/game";
import { defaultPlaybook } from "../shared/playbook";
import {
  parseSnapshot,
  replaceStoredSnapshot,
  STORAGE_KEY,
  RECOVERY_KEY,
  type GameSnapshot,
} from "../shared/storage";

function snapshot(): GameSnapshot {
  return {
    version: 1,
    isDemo: true,
    plays: makeDemo(),
    revisions: [],
    override: null,
    club: {
      name: "Home",
      short: "HOM",
      opponent: "Away",
      opponentShort: "AWY",
      primary: "#193c32",
      secondary: "#dbf479",
      accent: "#f4f2eb",
      logo: "",
    },
    roster: [{ number: "12", name: "Player", position: "QB", team: "home" }],
    settings: { night: false, quarterMinutes: 15, playClock: 25 },
    playbook: defaultPlaybook(),
    adjustments: [],
  };
}
class MemoryStore {
  values = new Map<string, string>();
  failKey = "";
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
  setItem(key: string, value: string) {
    if (this.failKey === key) throw new Error("QuotaExceededError");
    this.values.set(key, value);
  }
}
test("valid local snapshots round-trip and detach from input references", () => {
  const original = snapshot();
  const restored = parseSnapshot(JSON.stringify(original), snapshot());
  assert.deepEqual(restored, JSON.parse(JSON.stringify(original)));
  restored.club.name = "Changed";
  assert.equal(original.club.name, "Home");
});
test("old JSON exports restore their explicit current situation", () => {
  const s = snapshot();
  const { override, isDemo, ...old } = s;
  const current = { ...initialState(), quarter: 3, clock: 120, ball: 60 };
  const restored = parseSnapshot({ ...old, state: current }, s);
  assert.deepEqual(restored.override, current);
  assert.equal(restored.isDemo, true);
});
test("legacy demo provenance follows generated event IDs, never club names", () => {
  const original = snapshot();
  const { isDemo, ...legacy } = original;
  const real = {
    ...legacy,
    plays: legacy.plays.map((p, i) => ({ ...p, id: `event-${i}` })),
  };
  assert.equal(parseSnapshot(real, original).isDemo, false);
  assert.equal(parseSnapshot({ ...real, isDemo: true }, original).isDemo, true);
});
test("broken states, unsupported versions and malformed payloads reject before installation", () => {
  const s = snapshot();
  for (const value of [
    null,
    {},
    { version: 2, plays: [] },
    { ...s, plays: [{}] },
    { ...s, override: { ...initialState(), ball: 1000 } },
    { ...s, settings: { night: false, quarterMinutes: 0, playClock: 0 } },
  ]) {
    assert.throws(() => parseSnapshot(value, s), /Sicherung ungültig/);
  }
  assert.throws(() => parseSnapshot("{broken", s), /kein lesbares JSON/);
  assert.equal(s.plays.length, 30);
});
test("duplicate player or event identities cannot silently merge statistics", () => {
  const s = snapshot();
  assert.throws(
    () => parseSnapshot({ ...s, plays: [s.plays[0], s.plays[0]] }, s),
    /Spielzüge/,
  );
  assert.throws(
    () => parseSnapshot({ ...s, roster: [s.roster[0], s.roster[0]] }, s),
    /Trikotnummern/,
  );
});
test("restored media and theme values cannot request an external resource or inject styles", () => {
  const s = snapshot();
  for (const club of [
    { ...s.club, logo: "https://tracker.invalid/logo.png" },
    { ...s.club, logo: "data:image/svg+xml;base64,PHN2Zz4=" },
    { ...s.club, primary: "red; background:url(https://tracker.invalid)" },
  ])
    assert.throws(() => parseSnapshot({ ...s, club }, s));
});
test("invalid nested return, penalty and revision arrays reject", () => {
  const s = snapshot();
  assert.throws(() =>
    parseSnapshot(
      {
        ...s,
        plays: [
          { ...s.plays[0], returns: [{ team: "away", from: 10, to: "TD" }] },
        ],
      },
      s,
    ),
  );
  assert.throws(() =>
    parseSnapshot(
      { ...s, plays: [{ ...s.plays[0], penalties: [{ name: "Holding" }] }] },
      s,
    ),
  );
  assert.throws(() =>
    parseSnapshot(
      {
        ...s,
        revisions: [
          { id: "r1", reason: "x", at: "now", before: [{}], after: [] },
        ],
      },
      s,
    ),
  );
});
test("a replacement keeps the previous serialized game as a recoverable backup", () => {
  const store = new MemoryStore();
  const old = JSON.stringify(snapshot());
  store.setItem(STORAGE_KEY, old);
  const next = {
    ...snapshot(),
    plays: [],
    isDemo: false,
    override: initialState(),
  };
  replaceStoredSnapshot(store, next);
  assert.equal(store.getItem(RECOVERY_KEY), old);
  assert.deepEqual(JSON.parse(store.getItem(STORAGE_KEY)!), next);
});
test("quota failures preserve the active game during replacement", () => {
  for (const key of [RECOVERY_KEY, STORAGE_KEY]) {
    const store = new MemoryStore();
    const old = JSON.stringify(snapshot());
    store.setItem(STORAGE_KEY, old);
    store.failKey = key;
    assert.throws(() =>
      replaceStoredSnapshot(store, { ...snapshot(), plays: [] }),
    );
    assert.equal(store.getItem(STORAGE_KEY), old);
  }
});
test("unreadable source can be preserved verbatim before starting a new game", () => {
  const store = new MemoryStore();
  store.setItem(STORAGE_KEY, "{not valid JSON");
  replaceStoredSnapshot(store, { ...snapshot(), plays: [], isDemo: false });
  assert.equal(store.getItem(RECOVERY_KEY), "{not valid JSON");
});

test("replacement can preserve newer unsaved in-memory work as its backup", () => {
  const store = new MemoryStore();
  store.setItem(STORAGE_KEY, JSON.stringify(snapshot()));
  const current = { ...snapshot(), override: { ...initialState(), home: 21 } };
  const raw = JSON.stringify(current);
  replaceStoredSnapshot(store, { ...snapshot(), plays: [] }, raw);
  assert.equal(store.getItem(RECOVERY_KEY), raw);
});

// Nuxt auto-imports are supplied by a small lifecycle harness; the actual composable
// and Vue's real synchronous watchers are exercised, not a second implementation.
async function gameHarness(store = new MemoryStore()) {
  const { registerHooks } = await import("node:module");
  const { ref, computed, watch, effectScope } = await import("vue");
  const aliases = registerHooks({
    resolve(specifier, context, nextResolve) {
      return nextResolve(
        specifier.startsWith("#shared/")
          ? new URL(`../shared/${specifier.slice(8)}.ts`, import.meta.url).href
          : specifier,
        context,
      );
    },
  });
  const { useGame } = await import("../app/composables/useGame");
  aliases.deregister();
  const mounted: (() => void)[] = [];
  const refs = new Map<string, ReturnType<typeof ref>>();
  Object.assign(globalThis, {
    ref,
    computed,
    watch,
    localStorage: store,
    window: {},
    useState: (key: string, init: () => unknown) => {
      if (!refs.has(key)) refs.set(key, ref(init()));
      return refs.get(key);
    },
    onMounted: (cb: () => void) => mounted.push(cb),
    onBeforeUnmount: () => {},
  });
  const scope = effectScope();
  const game = scope.run(() => useGame())!;
  mounted.forEach((cb) => cb());
  return { game, store, stop: () => scope.stop() };
}
test("actual composable prevents premature Final and allows a completed Q4", async () => {
  const { game, stop } = await gameHarness();
  try {
    game.adjustSituation({ ...initialState(), home: 7, clock: 0 });
    assert.throws(() => game.endGame(), /nach Q4/);
    assert.notEqual(game.state.value.ended, true);
    game.adjustSituation({ ...initialState(), quarter: 4, home: 7, clock: 0 });
    game.endGame();
    assert.equal(game.state.value.ended, true);
  } finally {
    stop();
  }
});
test("actual composable emits only one durable state per play and clears old override", async () => {
  const { game, store, stop } = await gameHarness();
  try {
    game.adjustSituation({ ...initialState(), ball: 40 });
    const writes: string[] = [];
    const write = store.setItem.bind(store);
    store.setItem = (key, value) => {
      if (key === STORAGE_KEY) writes.push(value);
      write(key, value);
    };
    game.save({ ...blankInput(), yards: 5 });
    assert.equal(writes.length, 1);
    const saved = JSON.parse(writes[0]!);
    assert.equal(saved.override, null);
    assert.equal(saved.plays.at(-1).after.ball, 45);
  } finally {
    stop();
  }
});
test("actual composable preserves unreadable originals until explicit replacement", async () => {
  const store = new MemoryStore();
  store.setItem(STORAGE_KEY, "{broken");
  const { game, stop } = await gameHarness(store);
  try {
    assert.equal(game.recoveryData.value, "{broken");
    game.club.value.name = "Changed in memory";
    assert.equal(store.getItem(STORAGE_KEY), "{broken");
    assert.equal(game.retrySave(), false);
    game.reset();
    assert.equal(store.getItem(RECOVERY_KEY), "{broken");
    assert.equal(game.isDemo.value, false);
    assert.equal(game.storageError.value, "");
    assert.equal(game.plays.value.length, 0);
  } finally {
    stop();
  }
});
test("actual composable keeps edits exportable after storage failure and retries later", async () => {
  const { game, store, stop } = await gameHarness();
  try {
    store.failKey = STORAGE_KEY;
    game.club.value.name = "New club";
    assert.match(game.storageError.value, /nicht speichern/);
    assert.equal(JSON.parse(game.exportSnapshot()).club.name, "New club");
    store.failKey = "";
    assert.equal(game.retrySave(), true);
    assert.equal(game.storageError.value, "");
    assert.equal(JSON.parse(store.getItem(STORAGE_KEY)!).club.name, "New club");
  } finally {
    stop();
  }
});
test("restore quota failure leaves reactive game and persisted original intact", async () => {
  const { game, store, stop } = await gameHarness();
  try {
    game.retrySave();
    const before = game.exportSnapshot();
    const storedBefore = store.getItem(STORAGE_KEY);
    store.failKey = STORAGE_KEY;
    assert.throws(
      () =>
        game.restore(
          JSON.stringify({ ...snapshot(), plays: [], isDemo: false }),
        ),
      /fehlgeschlagen/,
    );
    assert.equal(game.exportSnapshot(), before);
    assert.equal(store.getItem(STORAGE_KEY), storedBefore);
  } finally {
    stop();
  }
});
test("reset and demo replacement clear revision history while preserving the prior game backup", async () => {
  const { game, stop } = await gameHarness();
  try {
    const last = game.plays.value.at(-1)!;
    game.correct(
      last.id,
      { ...last, yards: last.yards + 1 },
      "Measured correction",
    );
    assert.equal(game.revisions.value.length, 1);
    game.reset();
    assert.equal(game.revisions.value.length, 0);
    assert.equal(game.isDemo.value, false);
    assert.equal(JSON.parse(game.previousBackup.value!).revisions.length, 1);
    game.loadDemo();
    assert.equal(game.isDemo.value, true);
    assert.equal(game.plays.value.length, 30);
    assert.equal(JSON.parse(game.previousBackup.value!).isDemo, false);
  } finally {
    stop();
  }
});

test("saving a touchdown and optional conversion writes a single snapshot containing two replayable plays", async () => {
  const { game, store, stop } = await gameHarness();
  try {
    game.adjustSituation({ ...initialState(), ball: 87 });
    const writes: string[] = [];
    const write = store.setItem.bind(store);
    store.setItem = (key, value) => {
      if (key === STORAGE_KEY) writes.push(value);
      write(key, value);
    };
    game.save({ ...blankInput(), kind: "pass", yards: 13 }, { kind: "two", result: "good" });
    assert.equal(writes.length, 1);
    const [touchdown, tryPlay] = JSON.parse(writes[0]!).plays.slice(-2);
    assert.equal(touchdown.yards, 13);
    assert.equal(touchdown.after.home, 6);
    assert.equal(tryPlay.kind, "two");
    assert.deepEqual(touchdown.after, tryPlay.before);
    assert.equal(tryPlay.after.home, 8);
    assert.equal(game.undo()?.kind, "two");
    assert.equal(game.state.value.phase, "try");
  } finally {
    stop();
  }
});

test("team profiles and single-use player invitations survive restore and update the roster together", async () => {
  const { game, store, stop } = await gameHarness();
  try {
    await game.saveTeamProfile("away", "Berlin", "BER", { city: "Berlin", league: "GFL" });
    const invite = await game.invitePlayer("away");
    const exported = game.exportSnapshot();
    game.restore(exported);
    assert.equal(game.club.value.opponent, "Berlin");
    assert.equal(game.profiles.value.teams.away?.league, "GFL");
    const player = { number: "88", name: "Lee", position: "WR", bio: "Slot" };
    const writes: string[] = [];
    const write = store.setItem.bind(store);
    store.setItem = (key, value) => { if (key === STORAGE_KEY) writes.push(value); write(key, value); };
    await game.acceptProfile(invite.id, player);
    assert.equal(writes.length, 1);
    const accepted = game.previewRestore(writes[0]!);
    assert.deepEqual(accepted.roster.at(-1), { ...player, team: "away" });
    assert.equal(accepted.profiles?.invites.length, 0);
    await assert.rejects(() => game.acceptProfile(invite.id, player), /nicht offen/);
    game.restore(JSON.stringify(snapshot()));
    assert.deepEqual(game.profiles.value, { teams: {}, invites: [] });
    assert.equal(game.roster.value.some((p) => p.number === "88"), false);
  } finally { stop(); }
});

test("an acceptance can be retried after a failed write and a revoked invitation cannot be used from a stale tab", async () => {
  const { game, store, stop } = await gameHarness();
  try {
    const invite = await game.invitePlayer("home");
    const player = { number: "80", name: "A. Green", position: "WR", bio: "" };
    store.failKey = STORAGE_KEY;
    await assert.rejects(() => game.acceptProfile(invite.id, player), /nicht gespeichert/);
    assert.equal(game.profiles.value.invites.length, 1);
    assert.equal(game.roster.value.some((p) => p.number === "80"), false);
    store.failKey = "";
    await game.acceptProfile(invite.id, player);
    const second = await game.invitePlayer("home");
    const otherTab = JSON.parse(store.getItem(STORAGE_KEY)!);
    otherTab.profiles.invites = [];
    store.setItem(STORAGE_KEY, JSON.stringify(otherTab));
    await assert.rejects(() => game.acceptProfile(second.id, { ...player, number: "82" }), /nicht offen/);
  } finally { stop(); }
});

test("timeouts undo in order before earlier plays and each intermediate backup remains restorable", async () => {
  const { game, stop } = await gameHarness();
  try {
    game.adjustSituation(initialState());
    game.timeout("away");
    game.save({ ...blankInput(), yards: 4 });
    game.timeout("home");
    assert.throws(() => game.undo(), /Spielkontrolle/);
    game.undoControl();
    assert.equal(game.state.value.timeouts?.home, 3);
    assert.equal(game.undo()?.yards, 4);
    assert.equal(game.previewRestore(game.exportSnapshot()).override?.timeouts?.away, 2);
    game.undoControl();
    assert.equal(game.state.value.timeouts?.away, 3);
  } finally { stop(); }
});

test("review rebases timeout history, preserves explicit corrections and undoes back to the revised snap", async () => {
  const { playLog } = await import("../shared/play-log");
  const { game, store, stop } = await gameHarness();
  try {
    game.restore(JSON.stringify({ ...snapshot(), plays: [], override: initialState() }));
    const first = game.save({ ...blankInput(), yards: 2, elapsed: 6 });
    game.timeout("home");
    game.adjustSituation({ ...game.state.value, clock: 800, ball: 45, distance: 4 });
    game.timeout("away");
    game.save({ ...blankInput(), yards: 1, elapsed: 10 });
    game.timeout("home");
    const writes: string[] = [];
    const write = store.setItem.bind(store);
    store.setItem = (key, value) => { if (key === STORAGE_KEY) writes.push(value); write(key, value); };

    game.correct(first.id, { ...first, yards: 12, elapsed: 20 }, "Corrected first snap");
    assert.equal(writes.length, 1);
    const saved = game.previewRestore(writes[0]!);
    const events = playLog(saved.plays, saved.adjustments).filter((entry) => entry.type === "timeout");
    assert.deepEqual(events.map((e) => [e.team, e.before.clock, e.before.down, e.before.ball, e.remaining]), [
      ["home", 790, 2, 46, 1],
      ["away", 800, 1, 45, 2],
      ["home", 880, 1, 37, 2],
    ]);
    assert.deepEqual(saved.plays[1]?.before, saved.adjustments[2]?.after);
    assert.deepEqual(saved.override, saved.adjustments[3]?.after);
    game.restore(writes[0]!);
    game.undoControl();
    game.undo();
    game.undoControl();
    game.undoControl();
    assert.equal(game.state.value.clock, 880);
    assert.equal(game.state.value.ball, 37);
    assert.equal(game.state.value.timeouts?.home, 2);
    game.undoControl();
    assert.deepEqual(game.state.value, saved.plays[0]?.after);
  } finally { stop(); }
});

test("archive games round-trip in backups and reject malformed nested games", () => {
  const s = snapshot();
  const archive = [{ id: "game-1", season: "2026", archivedAt: "2026-12-10T12:00:00.000Z", game: { ...s, archive: [] } }];
  const restored = parseSnapshot({ ...s, season: "2026", archive }, s);
  assert.equal(restored.archive?.[0]?.game.plays.length, s.plays.length);
  assert.throws(() => parseSnapshot({ ...s, archive: [{ ...archive[0], game: { ...s, plays: [{}] } }] }, s), /Spielzüge/);
  assert.throws(() => parseSnapshot({ ...s, archive: [{ ...archive[0], game: { ...s, archive } }] }, s), /Archivspiel/);
});

test("starting a new game archives the previous game and restores its season and plays from backup", async () => {
  const { game, store, stop } = await gameHarness();
  try {
    game.reset();
    game.season.value = "2025";
    game.adjustSituation(initialState());
    game.save({ ...blankInput(), kind: "run", player: "12", yards: 6 });
    game.reset();
    assert.equal(game.archive.value.length, 1);
    assert.equal(game.archive.value[0]?.season, "2025");
    assert.equal(game.archive.value[0]?.game.plays[0]?.yards, 6);
    const saved = parseSnapshot(store.getItem(STORAGE_KEY)!, snapshot());
    assert.equal(saved.archive?.[0]?.game.plays[0]?.player, "12");
    game.restore(JSON.stringify(saved));
    assert.equal(game.archive.value[0]?.game.plays[0]?.yards, 6);
  } finally { stop(); }
});

test("starting another game requires resolving pending yardage", async () => {
  const { game, stop } = await gameHarness();
  try {
    game.reset();
    game.adjustSituation(initialState());
    game.save({ ...blankInput(), kind: "run", yards: 0, autoYardsPending: true });
    assert.throws(() => game.reset(), /Ballposition bestätigen/);
    assert.throws(() => game.loadDemo(), /Ballposition bestätigen/);
    assert.equal(game.plays.value.at(-1)?.autoYardsPending, true);
    assert.equal(game.archive.value.length, 0);
  } finally { stop(); }
});

test("editing a jersey number updates active play credits atomically", async () => {
  const { game, stop } = await gameHarness();
  try {
    const previous = game.plays.value.filter((p) => p.before.possession === "home" && p.player === "12").length;
    game.editRosterPlayer("home", "12", { number: "5", name: "Max Weber", position: "QB", team: "home" });
    assert.equal(game.plays.value.filter((p) => p.before.possession === "home" && p.player === "5").length, previous);
    assert.equal(game.roster.value.find((p) => p.team === "home" && p.number === "5")?.name, "Max Weber");
    assert.throws(() => game.editRosterPlayer("home", "5", { number: "22", name: "Max", position: "QB", team: "home" }), /bereits vergeben/);
  } finally { stop(); }
});

test("pending automatic yardage survives restore and atomically updates the play and statistics", async () => {
  const { inferYardage } = await import("../shared/auto-yardage");
  const store = new MemoryStore();
  const first = await gameHarness(store);
  try {
    first.game.reset();
    first.game.adjustSituation({ ...initialState(), phase: "scrimmage", ball: 40 });
    first.game.settings.value.showYardCounter = false;
    first.game.save({ ...blankInput(), kind: "run", player: "22", yards: 0, autoYardsPending: true });
    assert.throws(() => first.game.adjustSituation({ ...first.game.state.value, ball: 45 }), /Ballposition bestätigen/);
    assert.throws(() => first.game.save(blankInput()), /Ballposition bestätigen/);
  } finally { first.stop(); }
  const second = await gameHarness(store);
  try {
    assert.equal(second.game.settings.value.showYardCounter, false);
    const pending = second.game.plays.value.at(-1)!;
    assert.equal(pending.autoYardsPending, true);
    second.game.correct(pending.id, inferYardage(pending, 47), "Next spot");
    assert.equal(second.game.state.value.ball, 47);
    assert.equal(second.game.homeStats.value.rushYards, 7);
    const stored = JSON.parse(store.getItem(STORAGE_KEY)!);
    assert.equal(stored.plays.at(-1).yards, 7);
    assert.equal(stored.plays.at(-1).autoYardsPending, false);
  } finally { second.stop(); }
});

test("pending fourth down keeps the current offense and is counted only when finalized", async () => {
  const { game, store, stop } = await gameHarness();
  try {
    game.reset();
    const before = { ...initialState(), ball: 47, down: 4, distance: 3 };
    game.adjustSituation(before);
    const pending = game.save({
      ...blankInput(), kind: "pass", player: "12", target: "81", elapsed: 9,
      note: "Cross", autoYardsPending: true,
    });
    assert.equal(game.state.value.possession, "home");
    assert.equal(game.state.value.down, 4);
    assert.equal(game.homeStats.value.attempts, 0);
    assert.equal(game.homeStats.value.fourthAttempts, 0);
    assert.equal(game.homeStats.value.possession, 0);
    assert.throws(() => game.confirmYardage(100), /Ballposition/);
    assert.equal(game.pendingYardage.value?.id, pending.id);
    const writes: string[] = [];
    const setItem = store.setItem.bind(store);
    store.setItem = (key, value) => {
      if (key === STORAGE_KEY) writes.push(value);
      setItem(key, value);
    };
    const play = game.confirmYardage(52);
    assert.equal(writes.length, 1);
    assert.equal(play.id, pending.id);
    assert.equal(play.note, "Cross");
    assert.equal(play.yards, 5);
    assert.equal(game.homeStats.value.fourthMade, 1);
    assert.equal(game.homeStats.value.possession, 9);
    assert.equal(game.state.value.down, 1);
    assert.equal(game.state.value.possession, "home");
    assert.equal(game.previewRestore(writes[0]!).revisions.length, 0);
    assert.throws(() => game.confirmYardage(60), /offener Raumgewinn/);
    assert.equal(game.undo()?.id, play.id);
    assert.deepEqual(game.state.value, before);
  } finally { stop(); }
});

test("a full game of automatic yardage has linear storage and a restorable backup", async () => {
  const { game, stop } = await gameHarness();
  try {
    game.reset();
    game.adjustSituation({ ...initialState(), ball: 44 });
    let firstHalfBytes = 0;
    for (let i = 1; i <= 160; i++) {
      const snap = game.save({ ...blankInput(), autoYardsPending: true });
      game.confirmYardage(snap.before.ball + (i % 4 === 0 ? -1 : 1));
      if (i === 80) firstHalfBytes = game.exportSnapshot().length;
    }
    const full = game.exportSnapshot();
    assert.ok(full.length < firstHalfBytes * 2.1);
    assert.equal(game.previewRestore(full).plays.length, 160);
    assert.equal(game.revisions.value.length, 0);
    const last = game.plays.value.at(-1)!;
    game.correct(last.id, { ...last, note: "Reviewed" }, "Film");
    const [revision] = game.previewRestore(game.exportSnapshot()).revisions;
    assert.equal(revision!.before.length, 1);
    assert.equal(revision!.after[0]!.note, "Reviewed");
    game.reset();
    assert.equal(game.archive.value[0]!.game.plays.length, 160);
  } finally { stop(); }
});

test("automatic yardage cannot be applied to an earlier snap or a return", () => {
  const s = snapshot();
  const provisional = { ...s.plays[0]!, yards: 0, autoYardsPending: true };
  assert.throws(() => parseSnapshot({ ...s, plays: [provisional, s.plays[1]] }, s), /Ballposition/);
  assert.throws(() => parseSnapshot({
    ...s,
    plays: [{ ...provisional, result: "fumble" }],
  }, s), /Ballposition/);
});

test("new opponent, kickoff, season and rules never rewrite a game in the previous season", async () => {
  const { game, stop } = await gameHarness();
  try {
    game.reset();
    game.season.value = "2025";
    game.club.value.opponent = "Visitors";
    game.club.value.opponentShort = "VS";
    game.save({ ...blankInput(), kind: "kickoff", result: "touchback" });
    game.save({ ...blankInput(), yards: 6, player: "24" });
    const firstId = game.gameId.value;
    const home = await game.invitePlayer("home");
    await game.invitePlayer("away");
    game.reset({
      season: "2026", opponent: "Next team", opponentShort: "NT",
      quarterMinutes: 12, kicking: "away", keepAwayRoster: false,
    });
    const previous = game.archive.value[0]!;
    assert.equal(previous.game.gameId, firstId);
    assert.equal(previous.season, "2025");
    assert.equal(previous.game.club.opponent, "Visitors");
    assert.equal(previous.game.plays.length, 2);
    assert.equal(previous.game.settings.quarterMinutes, 15);
    assert.ok(previous.game.roster.some((p) => p.team === "away"));
    assert.notEqual(game.gameId.value, firstId);
    assert.equal(game.club.value.opponent, "Next team");
    assert.equal(game.state.value.possession, "away");
    assert.equal(game.season.value, "2026");
    assert.equal(game.state.value.clock, 720);
    assert.equal(game.state.value.phase, "kickoff");
    assert.equal(game.plays.value.length, 0);
    assert.ok(game.roster.value.every((p) => p.team === "home"));
    assert.deepEqual(game.profiles.value.invites, [home]);
  } finally { stop(); }
});

test("invalid setup leaves the game, archive and recovery backup untouched", async () => {
  const { game, store, stop } = await gameHarness();
  try {
    game.reset();
    const before = game.exportSnapshot();
    const recovery = store.getItem(RECOVERY_KEY);
    for (const diff of [{ opponentShort: "" }, { season: "26" }, { quarterMinutes: 17 }]) {
      assert.throws(() => game.reset({
        season: "2026", opponent: "Team", opponentShort: "TM",
        quarterMinutes: 12, kicking: "away", keepAwayRoster: true, ...diff,
      }));
    }
    assert.equal(game.exportSnapshot(), before);
    assert.equal(store.getItem(RECOVERY_KEY), recovery);
  } finally { stop(); }
});

test("a failed primary write rolls back both existing and previously empty recovery slots", () => {
  for (const backup of [null, JSON.stringify(snapshot())]) {
    const store = new MemoryStore();
    if (backup) store.setItem(RECOVERY_KEY, backup);
    store.setItem(STORAGE_KEY, "current");
    store.failKey = STORAGE_KEY;
    assert.throws(() => replaceStoredSnapshot(store, snapshot(), "new backup"));
    assert.equal(store.getItem(RECOVERY_KEY), backup);
    assert.equal(store.getItem(STORAGE_KEY), "current");
  }
});

test("compact season storage preserves logos, names and the original JSON format on export and recovery", async () => {
  const logo = "data:image/png;base64," + "QWJj".repeat(12_000);
  const original = snapshot();
  const season = {
    ...original, club: { ...original.club, name: "Köln 🏈", logo },
    archive: Array.from({ length: 16 }, (_, n) => ({
      id: String(n), season: "2026", archivedAt: "2026-09-10",
      game: { ...original, archive: [], club: { ...original.club, name: "München " + n, logo: n === 5 ? "" : logo } },
    })),
  };
  const raw = JSON.stringify(season);
  const codec = createDeviceStorage();
  const encoded = codec.encode(season);
  assert.ok(encoded.length < raw.length / 4);
  assert.equal(codec.decode(encoded), raw);
  assert.equal(codec.decode(raw), raw);
  const store = new MemoryStore();
  store.setItem(STORAGE_KEY, encoded);
  const { game, stop } = await gameHarness(store);
  try {
    assert.equal(game.archive.value.length, 16);
    assert.equal(game.club.value.name, "Köln 🏈");
    game.club.value.name = "Current club";
    assert.equal(game.previewRestore(game.exportSnapshot()).archive?.[9]?.game.club.logo, logo);
    game.reset();
    const previous = game.previewRestore(game.previousBackup.value!);
    assert.equal(previous.club.name, "Current club");
    assert.equal(previous.archive?.[5]?.game.club.logo, "");
    assert.equal(previous.archive?.[3]?.game.club.logo, logo);
  } finally { stop(); }
  const again = await gameHarness(store);
  try {
    assert.equal(again.game.previewRestore(again.game.previousBackup.value!).archive?.length, 16);
    assert.equal(again.game.archive.value[8]?.game.club.name, "München 8");
  } finally { again.stop(); }
});

test("a damaged compressed archive is rejected without replacing the original", async () => {
  const codec = createDeviceStorage();
  const value = snapshot();
  const raw = JSON.parse(codec.encode({ ...value, archive: [
    { id: "1", archivedAt: "today", season: "2026", game: { ...value,
      club: { ...value.club, logo: "data:image/jpeg;base64," + "QWJj".repeat(12000) },
    } },
  ] }));
  for (const diff of [{ size: -1 }, { size: 2 ** 32 }, { size: 42 }, { checksum: 1 }, { data: "broken!" }]) {
    const invalid = JSON.stringify({ ...raw, archive: { ...raw.archive, ...diff } });
    assert.throws(() => codec.decode(invalid));
  }
  raw.archive.checksum++;
  const invalid = JSON.stringify(raw);
  const store = new MemoryStore();
  store.setItem(STORAGE_KEY, invalid);
  const { game, stop } = await gameHarness(store);
  try {
    assert.equal(game.recoveryData.value, invalid);
    assert.equal(game.retrySave(), false);
    assert.equal(store.getItem(STORAGE_KEY), invalid);
  } finally { stop(); }
});

test("a stale tab never overwrites newer play data and keeps its edits exportable until reload", async () => {
  const { game, store, stop } = await gameHarness();
  try {
    game.reset();
    const other = JSON.parse(game.exportSnapshot());
    other.club.name = "Saved elsewhere";
    store.setItem(STORAGE_KEY, JSON.stringify(other));
    game.club.value.name = "My edits";
    assert.equal(game.storageConflict.value, true);
    assert.equal(game.retrySave(), false);
    assert.equal(JSON.parse(game.exportSnapshot()).club.name, "My edits");
    assert.throws(() => game.reset(), /anderer Tab/);
    assert.equal(store.getItem(STORAGE_KEY), JSON.stringify(other));
    assert.equal(game.reloadStored(), true);
    assert.equal(game.club.value.name, "Saved elsewhere");
    assert.equal(game.storageConflict.value, false);
    assert.equal(game.storageError.value, "");
    assert.equal(game.retrySave(), true);
  } finally { stop(); }
});

test("roster batch import validates every row and commits only once, including on quota errors", async () => {
  const { game, store, stop } = await gameHarness();
  try {
    const before = game.exportSnapshot();
    const players = ["50", "51"].map((number) => ({ number, team: "away" as const, name: "New " + number, position: "LB" }));
    const first = players[0]!;
    await assert.rejects(() => game.addRosterPlayers("away", [first, first]), /vergeben/);
    await assert.rejects(() => game.addRosterPlayers("home", players), /prüfen/);
    await assert.rejects(() => game.addRosterPlayers("away", [first, { ...first, number: "7" }]), /vergeben/);
    await assert.rejects(() => game.addRosterPlayers("away", [first, { ...first, position: "XYZ" }]), /prüfen/);
    store.failKey = STORAGE_KEY;
    await assert.rejects(() => game.addRosterPlayers("away", players), /gespeichert/);
    assert.equal(game.exportSnapshot(), before);
    store.failKey = "";
    let writes = 0;
    const set = store.setItem.bind(store);
    store.setItem = (key, value) => { if (key === STORAGE_KEY) writes++; set(key, value); };
    await game.addRosterPlayers("away", players);
    assert.equal(writes, 1);
    assert.deepEqual(game.previewRestore(game.exportSnapshot()).roster.slice(-2).map((p) => p.number), ["50", "51"]);
  } finally { stop(); }
});

test("starting after the demo keeps custom profiles and leaves untouched sample numbers available", async () => {
  const { game, stop } = await gameHarness();
  try {
    const keeper = { team: "home" as const, name: "Sophia Heine", position: "QB", number: "12" };
    game.editRosterPlayer("home", "12", keeper);
    await game.addRosterPlayers("away", [{ team: "away", number: "0", name: "Guest", position: "K" }]);
    game.reset({
      home: "Home Team", homeShort: "HT", season: "2026", opponent: "Guest Team", opponentShort: "GT",
      quarterMinutes: 12, kicking: "away", keepAwayRoster: true, keepSamples: false,
    });
    assert.equal(game.isDemo.value, false);
    assert.equal(game.club.value.name, "Home Team");
    const playerId = game.roster.value[0]!.playerId;
    assert.ok(playerId);
    assert.deepEqual(game.roster.value, [{ ...keeper, playerId }, { team: "away", number: "0", name: "Guest", position: "K", bio: "" }]);
    assert.equal(game.previewRestore(game.previousBackup.value!).roster.length, 13);
    assert.equal(game.archive.value.length, 0);
    await game.addRosterPlayers("home", [{ team: "home", number: "22", name: "Leon Fischer", position: "RB" }]);
    game.reset({
      season: "2026", opponent: "Next", opponentShort: "NX",
      quarterMinutes: 12, kicking: "away", keepAwayRoster: false, keepSamples: false,
    });
    assert.deepEqual(game.roster.value.map((p) => p.number), ["12", "22"]);
    assert.equal(game.roster.value[0]!.playerId, playerId);
  } finally { stop(); }
});

test("late registration links a number on plays and review history without affecting an opponent", async () => {
  const { game, stop } = await gameHarness();
  try {
    game.reset({
      season: "2026", opponent: "Visitors", opponentShort: "VIS",
      quarterMinutes: 12, kicking: "away", keepAwayRoster: false, keepSamples: false,
    });
    game.save({ ...blankInput(), player: "", target: "", kind: "kickoff", result: "touchback" });
    const pass = { ...blankInput(), kind: "pass" as const, player: "7", target: "6", tackler: "7", yards: 5 };
    const play = game.save(pass);
    game.correct(play.id, { ...pass, yards: 8 }, "Spot");
    const profile = { team: "home" as const, name: "Seven", position: "QB", number: "07", bio: "" };
    await game.addRosterPlayers("home", [profile]);
    const current = game.previewRestore(game.exportSnapshot());
    for (const p of [current.plays[1]!, current.revisions[0]!.before[0]!, current.revisions[0]!.after[0]!]) {
      assert.equal(p.player, "07");
      assert.equal(p.target, "6");
      assert.equal(p.tackler, "7");
    }
    assert.throws(() => game.editRosterPlayer("home", "07", { ...profile, number: "6" }), /bereits Spielzüge/);
    await assert.rejects(game.removeRosterPlayer({ ...profile, name: "Stale" }), /inzwischen geändert/);
    await game.removeRosterPlayer(profile);
    assert.deepEqual(game.roster.value, []);
    assert.deepEqual(game.previewRestore(game.exportSnapshot()).plays, current.plays);
  } finally { stop(); }
});

test("paused games trade places without duplicating history and each keeps its own draft", async () => {
  const { game, store, stop } = await gameHarness();
  try {
    game.reset();
    game.save({ ...blankInput(), kind: "kickoff", result: "touchback" });
    game.timeout("away");
    const aId = game.gameId.value;
    const a = game.previewRestore(game.exportSnapshot());
    const draft = (note: string) => JSON.stringify({
      ...draftAnchor(game.state.value, game.gameId.value, game.plays.value.at(-1)),
      input: { ...blankInput(), kind: "pass", player: "7", target: "18", note, yards: 7 },
      conversion: null, pendingSpot: game.state.value.ball,
    });
    const first = draft("Post");
    game.reset({
      season: "2027", opponent: "Next", opponentShort: "B", quarterMinutes: 12, kicking: "home", keepAwayRoster: false,
    }, first);
    game.save({ ...blankInput(), kind: "kickoff", result: "touchback" });
    const bId = game.gameId.value;
    const second = draft("Cross");
    const entry = game.archive.value[0]!;
    assert.equal(entry.game.draft?.input.note, "Post");
    assert.equal(game.previewRestore(game.exportSnapshot(first)).draft, undefined);
    assert.equal(game.previewRestore(game.exportSnapshot(second)).draft?.input.note, "Cross");
    game.resumeGame(entry, second);
    assert.equal(game.gameId.value, aId);
    assert.equal(game.archive.value.length, 1);
    assert.equal(game.archive.value[0]!.game.gameId, bId);
    assert.equal(game.archive.value[0]!.game.draft?.input.note, "Cross");
    assert.equal(game.previewRestore(game.previousBackup.value!).draft?.input.note, "Cross");
    const restored = game.previewRestore(game.exportSnapshot());
    assert.deepEqual(restored.plays, a.plays);
    assert.deepEqual(restored.adjustments, a.adjustments);
    assert.deepEqual(restored.club, a.club);
    assert.deepEqual(restored.roster, a.roster);
    assert.deepEqual(JSON.parse(store.getItem(DRAFT_KEY)!).input.note, "Post");
    assert.throws(() => game.resumeGame(entry, first), /nicht mehr verfügbar/);
    game.resumeGame(game.archive.value[0]!, first);
    assert.equal(game.gameId.value, bId);
    assert.equal(game.season.value, "2027");
    assert.equal(JSON.parse(store.getItem(DRAFT_KEY)!).input.note, "Cross");
    assert.equal(game.archive.value.length, 1);
    assert.equal(game.archive.value[0]!.game.gameId, aId);
  } finally { stop(); }
});

test("demos never assign generated playing stats to a real roster, even on repeated loads", async () => {
  const { game, stop } = await gameHarness();
  try {
    game.reset();
    game.editRosterPlayer("home", "12", { team: "home", name: "Real person", number: "12", position: "QB" });
    const original = game.exportSnapshot();
    game.loadDemo();
    game.loadDemo();
    assert.equal(game.isDemo.value, true);
    assert.equal(game.archive.value.length, 1);
    assert.equal(game.roster.value.find((p) => p.number === "12")!.name, "Max Weber");
    game.resumeGame(game.archive.value[0]!);
    assert.equal(game.exportSnapshot(), original);
    assert.equal(game.roster.value.find((p) => p.number === "12")!.name, "Real person");
    game.adjustSituation({ ...initialState(), home: 3, clock: 0, quarter: 4 });
    game.endGame();
    game.reset();
    assert.throws(() => game.resumeGame(game.archive.value[0]!), /unterbrochene Spiele/);
  } finally { stop(); }
});

test("failed replacement rolls back the prior draft, active game and recovery copy together", async () => {
  const original = snapshot();
  const play = original.plays.at(-1)!;
  const draft = {
    ...draftAnchor(play.after, original.gameId, play),
    input: { ...blankInput(), note: "Imported" }, conversion: null, pendingSpot: play.after.ball,
  };
  const upload = { ...original, draft };
  assert.equal(parseSnapshot(upload, original).draft?.input.note, "Imported");
  for (const change of [{ playId: "wrong" }, { gameId: "other" }, { input: { player: {} } }]) {
    assert.throws(() => parseSnapshot({ ...upload, draft: { ...draft, ...change } }, original), /Entwurf/);
  }
  for (const fail of [RECOVERY_KEY, DRAFT_KEY, STORAGE_KEY]) {
    const store = new MemoryStore();
    store.setItem(STORAGE_KEY, "old game");
    store.setItem(DRAFT_KEY, "old draft");
    store.setItem(RECOVERY_KEY, "previous game");
    store.failKey = fail;
    const before = new Map(store.values);
    assert.throws(() => replaceStoredSnapshot(store, original, "backup", draft), /Quota/);
    assert.deepEqual(store.values, before);
  }
});

test("halftime offers either team the kickoff and cannot prematurely terminate OT after a field goal", async () => {
  const { game, stop } = await gameHarness();
  try {
    game.reset();
    game.save({ ...blankInput(), kind: "kickoff", result: "touchback" });
    game.adjustSituation({ ...game.state.value, clock: 0, quarter: 2 });
    assert.equal(game.secondHalfKicker.value, "away");
    game.nextQuarter("home");
    assert.equal(game.state.value.possession, "home");
    game.undoControl();
    game.nextQuarter();
    assert.equal(game.state.value.possession, "away");
    game.adjustSituation({ ...game.state.value, clock: 0, quarter: 4 });
    game.overtime("away");
    game.save({ ...blankInput(), kind: "fieldgoal", result: "good", yards: 42 });
    assert.equal(game.state.value.overtime?.series, 2);
    assert.throws(() => game.endGame(), /nach Q4/);
  } finally { stop(); }
});

test("out-of-format snap data never invalidates a previously usable device backup", async () => {
  const { game, stop } = await gameHarness();
  try {
    game.adjustSituation(initialState());
    const first = game.save({ ...blankInput(), yards: 2 });
    const before = game.exportSnapshot();
    const bad = { ...blankInput(), laterals: [{ player: "7", yards: 200 }] };
    assert.throws(() => game.save(bad), /Spielsituation/);
    assert.throws(() => game.correct(first.id, bad, "Change yards"), /Spielsituation/);
    assert.throws(() => game.adjustSituation({ ...game.state.value, away: 10001 }), /Spielsituation/);
    assert.equal(game.exportSnapshot(), before);
    assert.doesNotThrow(() => game.previewRestore(before));
  } finally { stop(); }
});

test("legacy files do not borrow the device's roster, reviews, or timeout history", () => {
  const local = snapshot();
  local.revisions.push({ id: "local", before: [], after: [], reason: "Private", at: "today" });
  local.adjustments.push({ before: initialState(), after: initialState(), at: "today" });
  const result = parseSnapshot({ version: 1, plays: [] }, local);
  assert.deepEqual(result.revisions, []);
  assert.deepEqual(result.adjustments, []);
  assert.deepEqual(result.roster, []);
  const archive = [{ id: "old", season: "2025", archivedAt: "today", game: { version: 1, plays: [] } }];
  assert.throws(() => parseSnapshot({ ...local, archive }, local), /Archivspiel/);
});

test("data imported as JSON must have unambiguous types for states, colors and rulings", () => {
  const s = snapshot();
  for (const change of [{ phase: ["try"] }, { hash: ["right"] }, { timeouts: null },
    { quarter: 5, clock: 0, overtime: { round: 1, series: "1", first: "home" } }]) {
    assert.throws(() => parseSnapshot({ ...s, override: { ...initialState(), ...change } }, s), /Spielsituation/);
  }
  assert.throws(() => parseSnapshot({ ...s, club: { ...s.club, primary: ["#00ff00"] } }, s), /Clubfarben/);
  const penalty = { name: "Holding", team: "home", status: "accepted", timing: "live", spot: "previous",
    mode: "repeat", yards: 10, foulSpot: 25, halfDistance: false, keepStats: false, safety: false };
  for (const change of [{ carryOver: "false" }, { afterChange: 1 }, { status: ["accepted"] }]) {
    assert.throws(() => parseSnapshot({ ...s, plays: [{ ...s.plays[0], penalties: [{ ...penalty, ...change }] }] }, s), /Spielzüge/);
  }
});


test("coach's challenge counts stay with the team across reviews, backups, undo and overtime", async () => {
  const { challengeCount } = await import("../shared/challenges");
  const { filterPlayLog, playLog } = await import("../shared/play-log");
  const { describeEntries } = await import("../shared/play-report");
  const { game, stop } = await gameHarness();
  try {
    game.restore(JSON.stringify({ ...snapshot(), plays: [], override: initialState(), season: "2026" }));
    assert.equal(game.challenges.value, undefined);
    const first = game.save({ ...blankInput(), yards: 2, elapsed: 3 });
    assert.deepEqual(game.challenges.value, { home: 2, away: 2 });
    assert.throws(() => game.recordChallenge("stale", "home", "won"), /Challenge/);
    game.recordChallenge(first.id, "home", "won");
    assert.equal(game.challenges.value, undefined);
    assert.throws(() => game.recordChallenge(first.id, "away", "lost"), /Challenge/);
    game.correct(first.id, { ...first, yards: 11 }, "Replay");
    assert.equal(game.state.value.down, 1);
    assert.equal(game.state.value.timeouts?.home, 3);
    const second = game.save({ ...blankInput(), yards: 2 });
    assert.deepEqual(game.challenges.value, { home: 2, away: 2 });
    game.recordChallenge(second.id, "home", "lost");
    assert.equal(game.state.value.timeouts?.home, 2);
    const saved = game.exportSnapshot();
    game.restore(saved);
    const events = playLog(game.plays.value, game.adjustments.value);
    assert.equal(events.length, 4);
    assert.equal(filterPlayLog(events, "timeouts").length, 1);
    assert.equal(filterPlayLog(events, "challenges").length, 2);
    const english = describeEntries(events, game.club.value, game.roster.value, "en");
    assert.equal(english[0]!.outcome, "Lost");
    assert.equal(english[2]!.facts, "Timeout retained");
    assert.equal(english[0]!.team, "HOM");
    game.undoControl();
    assert.equal(game.state.value.timeouts?.home, 3);
    game.recordChallenge(second.id, "home", "lost");
    game.adjustSituation({ ...game.state.value, quarter: 4, clock: 0 });
    game.overtime("home");
    assert.equal(game.challenges.value, undefined);
    const third = game.save({ ...blankInput(), yards: 1 });
    assert.deepEqual(game.challenges.value, { home: 1, away: 2 });
    game.recordChallenge(third.id, "home", "lost");
    assert.equal(game.state.value.timeouts?.home, 0);
    assert.deepEqual(challengeCount(game.adjustments.value, "home"), { used: 3, won: 1, limit: 3, remaining: 0 });
    assert.equal(game.previewRestore(game.exportSnapshot()).adjustments.at(-1)?.challenge?.outcome, "lost");
    const next = game.save({ ...blankInput(), yards: 1 });
    assert.throws(() => game.recordChallenge(next.id, "home", "won"), /Challenge/);
    game.timeout("away");
    assert.throws(() => game.recordChallenge(next.id, "away", "won"), /Timeout/);
  } finally { stop(); }
});

test("non-reviewable requests cost only a timeout, two losses exhaust the allowance", async () => {
  const { game, stop } = await gameHarness();
  try {
    game.restore(JSON.stringify({ ...snapshot(), plays: [], override: initialState(), season: "2025" }));
    const first = game.save({ ...blankInput(), yards: 2 });
    const challenges = () => game.challenges.value;
    assert.equal(challenges(), undefined);
    game.season.value = "2026";
    game.recordChallenge(first.id, "away", "not-reviewable");
    assert.equal(game.state.value.timeouts?.away, 2);
    for (const remaining of [2, 1]) {
      const play = game.save({ ...blankInput(), yards: 1 });
      assert.equal(challenges()?.away, remaining);
      game.recordChallenge(play.id, "away", "lost");
    }
    const saved = game.previewRestore(game.exportSnapshot());
    for (const invalid of [{ team: "home", outcome: "lost" }, { team: "away", outcome: "won" }, null, { team: "away", outcome: "other" }]) {
      const adjustments = [{ ...saved.adjustments[0], challenge: invalid }];
      assert.throws(() => parseSnapshot({ ...saved, adjustments }, snapshot()), /Spielkorrekturen/);
    }
    const next = game.save({ ...blankInput(), yards: 1 });
    assert.equal(challenges()?.away, 0);
    assert.throws(() => game.recordChallenge(next.id, "away", "won"), /Challenge/);
  } finally { stop(); }
});


test("observer tabs reuse byte-identical verified archives but always validate the live game", () => {
  const codec = createDeviceStorage();
  const game = snapshot();
  const archive = [1, 2].map((n) => ({
    id: String(n), season: "2026", archivedAt: "today", game: { ...snapshot(), archive: [] },
  }));
  const raw = codec.encode({ ...game, archive });
  const reader = createDeviceStorage();
  const first = reader.read(raw, snapshot());
  const updated = JSON.parse(raw);
  assert.equal(updated.archive.format, "midfield-deflate-1");
  updated.plays.pop();
  const next = reader.read(JSON.stringify(updated), first);
  assert.equal(next.archive, first.archive);
  assert.equal(next.plays.length, first.plays.length - 1);
  assert.notEqual(next.plays, first.plays);
  assert.throws(() => reader.read(JSON.stringify({ ...updated, override: { ...initialState(), home: -9 } }), first));
  for (const change of [{ size: 1 }, { checksum: 123 }, { data: "invalid" }, { format: 0 }]) {
    const invalid = { ...updated, archive: { ...updated.archive, ...change } };
    assert.throws(() => reader.read(JSON.stringify(invalid), first));
  }
  const different = codec.encode({ ...game, archive: archive.slice(1) });
  const replaced = reader.read(different, first);
  assert.notEqual(replaced.archive, first.archive);
  assert.deepEqual(replaced.archive?.map((e) => e.id), ["2"]);
  assert.deepEqual(first.archive?.map((e) => e.id), ["1", "2"]);
});

test("a stale CSV editor cannot write a roster to another game", async () => {
  const { game, store, stop } = await gameHarness();
  try {
    game.reset();
    const update = JSON.parse(game.exportSnapshot());
    update.gameId = "different";
    const raw = JSON.stringify(update);
    store.setItem(STORAGE_KEY, raw);
    await assert.rejects(() => game.addRosterPlayers("away", [
      { team: "away", number: "80", name: "Alex Green", position: "WR" },
    ]), /anderer Tab/);
    assert.equal(game.storageConflict.value, true);
    assert.equal(store.getItem(STORAGE_KEY), raw);
    assert.notEqual(game.gameId.value, update.gameId);
  } finally { stop(); }
});


test("single game files keep the paused draft and never include other matches or invitation links", async () => {
  const { game, stop } = await gameHarness();
  try {
    assert.throws(() => game.exportMatch(), /Beispielspiele/);
    game.reset();
    await game.invitePlayer("away");
    game.save({ ...blankInput(), kind: "kickoff", result: "touchback" });
    const text = JSON.stringify({
      ...draftAnchor(game.state.value, game.gameId.value, game.plays.value.at(-1)),
      input: { ...blankInput(), note: "resume here" }, conversion: null,
    });
    const file = parseSnapshot(game.exportMatch(text), snapshot());
    assert.equal(file.draft?.input.note, "resume here");
    assert.deepEqual(file.profiles?.invites, []);
    assert.equal(game.profiles.value.invites.length, 1);
    game.reset(undefined, text);
    const archived = game.archive.value[0]!;
    assert.deepEqual(parseSnapshot(game.exportMatch(undefined, archived), snapshot()), file);
    const second = parseSnapshot(game.exportMatch(), snapshot());
    assert.deepEqual(second.archive, []);
    assert.notEqual(second.gameId, file.gameId);
    assert.deepEqual(second.profiles?.invites, []);
  } finally { stop(); }
});

test("adding selected backup games preserves live play, draft and recovery, including on storage failure", async () => {
  const { game, store, stop } = await gameHarness();
  try {
    game.reset();
    game.save({ ...blankInput(), kind: "kickoff", result: "touchback" });
    store.setItem(DRAFT_KEY, "new work");
    const before = new Map(store.values);
    const currentId = game.gameId.value;
    const source = {
      ...snapshot(), gameId: "other", isDemo: false, season: "2025",
      profiles: { teams: {}, invites: [{ team: "home", id: "1".repeat(32) }] },
    };
    const match = {
      id: "spring", season: "2024", archivedAt: "2024-05-01",
      game: { ...source, gameId: "first", plays: [], override: initialState() },
    };
    const raw = JSON.stringify({ ...source, archive: [match] });
    const choices = game.inspectArchive(raw);
    assert.deepEqual(choices.map(c => [c.key, c.season, c.duplicate]), [
      ["live", "2025", false], ["archive/spring", "2024", false],
    ]);
    assert.deepEqual(store.values, before);
    for (const invalid of [[], ["bad"], ["live", "live"], ["live", "bad"]]) {
      assert.throws(() => game.importMatches(raw, invalid), /Auswahl/);
    }
    store.failKey = STORAGE_KEY;
    assert.throws(() => game.importMatches(raw, ["live"]), /Speicherplatz/);
    assert.deepEqual(store.values, before);
    assert.equal(game.archive.value.length, 0);
    store.failKey = "";
    game.importMatches(raw, ["archive/spring"]);
    assert.equal(game.archive.value.length, 1);
    assert.equal(game.gameId.value, currentId);
    assert.equal(game.archive.value[0]?.game.season, "2024");
    assert.equal(game.archive.value[0]?.game.profiles?.invites.length, 0);
    assert.deepEqual(game.inspectArchive(raw).map(c => c.duplicate), [false, true]);
    assert.throws(() => game.importMatches(raw, ["live", "archive/spring"]), /bereits vorhanden/);
    assert.equal(game.archive.value.length, 1);
    game.importMatches(raw, ["live"]);
    assert.equal(game.archive.value.length, 2);
    assert.equal(game.archive.value[1]?.game.gameId, "other");
    assert.equal(game.archive.value[1]?.game.archive?.length, 0);
    assert.equal(store.getItem(DRAFT_KEY), "new work");
    assert.equal(store.getItem(RECOVERY_KEY), before.get(RECOVERY_KEY));
    assert.deepEqual(game.inspectArchive(raw).map(c => c.duplicate), [true, true]);
    assert.ok(game.inspectArchive(game.exportMatch())[0]?.duplicate);
    const saved = createDeviceStorage().read(store.getItem(STORAGE_KEY)!, snapshot());
    assert.equal(saved.archive?.length, 2);
    assert.deepEqual(saved.plays, JSON.parse(before.get(STORAGE_KEY)!).plays);
  } finally { stop(); }
});

test("legacy games can be recognized by their original snap across duplicate backup files", async () => {
  const { game, store, stop } = await gameHarness();
  try {
    const source = { ...snapshot(), isDemo: false, playedOn: "2023-02-14" };
    const raw = JSON.stringify(source);
    assert.deepEqual(game.inspectArchive(JSON.stringify(snapshot())), []);
    assert.equal(game.inspectArchive(raw)[0]?.season, "2023");
    game.importMatches(raw, ["live"]);
    const serialized = store.getItem(STORAGE_KEY);
    assert.throws(() => game.importMatches(raw, ["live"]), /bereits vorhanden/);
    assert.equal(store.getItem(STORAGE_KEY), serialized);
    const second = JSON.stringify({ ...source, isDemo: true, archive: [
      { id: "copy", season: "2023", archivedAt: "then", game: source },
    ] });
    assert.ok(game.inspectArchive(second)[0]?.duplicate);
  } finally { stop(); }
});

test("undo and redo restore plays, control order, clock and original IDs without retaining history in exports", async () => {
  const { game, stop } = await gameHarness();
  try {
    game.reset();
    game.save({ ...blankInput(), kind: "kickoff", result: "touchback" });
    game.timeout("away");
    const start = game.exportSnapshot();
    const play = game.save({ ...blankInput(), yards: 12, note: "Original", elapsed: 9 });
    const withPlay = game.exportSnapshot();
    game.timeout("home");
    const withTimeout = game.exportSnapshot();
    game.undoControl("after-timeout");
    assert.equal(game.canUndoControl.value, false);
    assert.ok(game.canRedo.value);
    assert.equal(game.undo("after-play")?.id, play.id);
    assert.equal(game.exportSnapshot(), start);
    assert.equal(game.canUndoControl.value, true);
    assert.deepEqual(game.redo(), { draft: "after-play", play: true });
    assert.equal(game.exportSnapshot(), withPlay);
    assert.deepEqual(game.redo(), { draft: "after-timeout", play: false });
    assert.equal(game.exportSnapshot(), withTimeout);
    assert.equal(game.canRedo.value, false);
    assert.equal(game.canUndoControl.value, true);
    assert.equal(game.redo(), undefined);
  } finally { stop(); }
});

test("redo expires on a changed timeline or after restoring another game", async () => {
  const { game, stop } = await gameHarness();
  try {
    game.reset();
    game.save({ ...blankInput(), kind: "kickoff", result: "touchback" });
    const kickoff = game.exportSnapshot();
    game.save({ ...blankInput(), yards: 3 });
    game.undo();
    game.save({ ...blankInput(), yards: 8 });
    assert.equal(game.canRedo.value, false);
    assert.equal(game.redo(), undefined);
    assert.equal(game.plays.value.at(-1)?.yards, 8);
    game.undo();
    game.timeout("home");
    assert.equal(game.canRedo.value, false);
    game.undoControl();
    assert.equal(game.canRedo.value, true);
    game.restore(kickoff);
    assert.equal(game.canRedo.value, false);
    assert.equal(game.exportSnapshot(), kickoff);
  } finally { stop(); }
});

test("replaying an unconfirmed spot restores the same pending play until the end spot is committed", async () => {
  const { game, stop } = await gameHarness();
  try {
    game.reset();
    game.save({ ...blankInput(), kind: "kickoff", result: "touchback" });
    const pending = game.save({ ...blankInput(), autoYardsPending: true });
    game.undo();
    const incomplete = () => game.pendingYardage.value;
    assert.equal(incomplete(), null);
    game.redo();
    assert.equal(incomplete()?.id, pending.id);
    game.confirmYardage(33);
    assert.equal(game.plays.value.at(-1)?.id, pending.id);
    assert.equal(game.plays.value.at(-1)?.yards, 8);
    assert.equal(game.canRedo.value, false);
  } finally { stop(); }
});

test("draft-only edits are protected before a suspended tab receives notices, even in a fresh demo", async () => {
  const { game, store, stop } = await gameHarness();
  try {
    assert.equal(game.loadStoredDraft(), null);
    const draft = (note: string) => JSON.stringify({
      ...game.currentAnchor(), input: { ...blankInput(), note }, pendingSpot: 25,
    });
    const first = draft("From active tab");
    const mine = draft("From previously hidden tab");
    store.setItem(DRAFT_KEY, first);
    assert.equal(game.saveStoredDraft(mine), false);
    assert.equal(game.storageConflict.value, true);
    assert.equal(store.getItem(DRAFT_KEY), first);
    assert.equal(JSON.parse(game.exportSnapshot(mine)).draft.input.note, "From previously hidden tab");
    assert.equal(game.reloadStored(), true);
    assert.equal(game.loadStoredDraft()?.input.note, "From active tab");
    assert.equal(game.storageConflict.value, false);
    assert.equal(game.saveStoredDraft(mine), true);
    assert.equal(store.getItem(DRAFT_KEY), mine);
  } finally { stop(); }
});

test("committing a play from a stale draft cannot replace a different draft at the same spot", async () => {
  const { game, store, stop } = await gameHarness();
  try {
    game.retrySave();
    const before = store.getItem(STORAGE_KEY);
    game.loadStoredDraft();
    const other = JSON.stringify({ ...game.currentAnchor(), input: { ...blankInput(), note: "Newest" } });
    store.setItem(DRAFT_KEY, other);
    game.save({ ...blankInput(), note: "My saved play", yards: 2 });
    assert.equal(game.storageConflict.value, true);
    assert.equal(store.getItem(STORAGE_KEY), before);
    assert.equal(store.getItem(DRAFT_KEY), other);
    assert.equal(JSON.parse(game.exportSnapshot()).plays.at(-1).note, "My saved play");
    assert.throws(() => game.reset(), /anderer Tab/);
    assert.equal(game.reloadStored(), true);
    assert.equal(game.loadStoredDraft()?.input.note, "Newest");
    assert.notEqual(game.plays.value.at(-1)?.note, "My saved play");
  } finally { stop(); }
});

test("offloading only removes selected archive entries after the file can be reimported", async () => {
  const { game, store, stop } = await gameHarness();
  try {
    game.reset();
    for (const note of ["archive proof", "second match"]) {
      await game.invitePlayer("away");
      game.save({ ...blankInput(), kind: "kickoff", result: "touchback", note });
      const draft = JSON.stringify({
        ...game.currentAnchor(), input: { ...blankInput(), note: note + " draft" }, conversion: null,
      });
      game.reset(undefined, draft);
    }
    const ids = game.archive.value.map((item) => item.id);
    const currentId = game.gameId.value;
    const draft = JSON.stringify({ ...game.currentAnchor(), input: { ...blankInput(), kind: "kickoff", note: "live work" } });
    assert.ok(game.saveStoredDraft(draft));
    const previous = store.getItem(RECOVERY_KEY);
    const raw = game.exportArchive([ids[0]!]);
    assert.match(raw, /archive proof draft/);
    assert.doesNotMatch(raw, /live work|second match/);
    assert.deepEqual(JSON.parse(raw).archive[0].game.profiles.invites, []);
    assert.throws(() => game.restore(raw), /Saison/);
    assert.throws(() => game.exportArchive([]), /Archivspiel/);
    const before = new Map(store.values);
    assert.throws(() => game.offloadArchive(ids, raw), /passt nicht/);
    assert.throws(() => game.offloadArchive([ids[0]!], raw.replace("proof", "wrong")), /passt nicht/);
    assert.throws(() => game.offloadArchive([ids[0]!, ids[0]!], raw), /Archivspiel/);
    store.failKey = STORAGE_KEY;
    assert.throws(() => game.offloadArchive([ids[0]!], raw), /Speicherplatz/);
    assert.deepEqual(store.values, before);
    assert.equal(game.archive.value.length, 2);
    store.failKey = "";
    game.offloadArchive([ids[0]!], raw);
    assert.equal(game.archive.value.length, 1);
    assert.equal(game.archive.value[0]?.id, ids[1]);
    assert.equal(game.gameId.value, currentId);
    assert.equal(store.getItem(DRAFT_KEY), draft);
    assert.equal(store.getItem(RECOVERY_KEY), previous);
    assert.throws(() => game.offloadArchive([ids[0]!], raw), /Archivspiel/);
    const choices = game.inspectArchive(raw);
    assert.deepEqual(choices.map((choice) => choice.duplicate), [false]);
    game.importMatches(raw, [choices[0]!.key]);
    assert.equal(game.archive.value.length, 2);
    assert.equal(game.archive.value[1]?.game.draft?.input.note, "archive proof draft");
    assert.equal(game.archive.value[1]?.id, ids[0]);
    assert.equal(game.inspectArchive(raw)[0]?.duplicate, true);
    assert.equal(store.getItem(RECOVERY_KEY), previous);
    assert.equal(store.getItem(DRAFT_KEY), draft);
  } finally { stop(); }
});

test("archive-only files use transfer validation and cannot be mistaken for an active game", async () => {
  const { game, stop } = await gameHarness();
  try {
    const raw = JSON.stringify({ version: 1, format: "midfield-archive", archive: [{ id: "x", game: null }] });
    assert.throws(() => game.inspectArchive(raw), /Archivspiel/);
    assert.throws(() => game.previewRestore(raw), /Saison/);
    assert.throws(() => game.inspectArchive(JSON.stringify({ version: 1, format: "midfield-archive" })), /Spielarchiv/);
    assert.equal(game.archive.value.length, 0);
  } finally { stop(); }
});

test("roster identities survive a legacy handoff, number change and restore but never transfer to a replacement", async () => {
  const { game, stop } = await gameHarness();
  try {
    const original = { ...snapshot(), isDemo: false, override: { ...initialState(), home: 17, ended: true } };
    game.restore(JSON.stringify(original));
    assert.equal(game.roster.value[0]?.playerId, undefined);
    game.reset();
    const id = game.roster.value[0]!.playerId;
    assert.ok(id);
    assert.equal(game.archive.value[0]?.game.roster[0]?.playerId, id);
    assert.equal(game.previewRestore(game.previousBackup.value!).roster[0]?.playerId, undefined);
    const edited = { ...game.roster.value[0]!, number: "9", playerId: crypto.randomUUID() };
    game.editRosterPlayer("home", "12", edited);
    assert.equal(game.roster.value[0]?.playerId, id);
    const saved = game.exportSnapshot();
    game.restore(saved);
    assert.equal(game.roster.value[0]?.playerId, id);
    assert.equal(game.archive.value[0]?.game.roster[0]?.number, "12");
    await game.removeRosterPlayer(game.roster.value[0]!);
    await game.addRosterPlayers("home", [{ ...edited, playerId: id }]);
    assert.ok(game.roster.value[0]?.playerId);
    assert.notEqual(game.roster.value[0]?.playerId, id);
    assert.equal(game.archive.value[0]?.game.roster[0]?.playerId, id);
  } finally { stop(); }
});

test("a snapshot rejects malformed and duplicate player IDs within a single roster", () => {
  const data = snapshot();
  const player = data.roster[0]!;
  assert.throws(() => parseSnapshot({ ...data, roster: [{ ...player, playerId: "7" }] }, data), /Kader/);
  const playerId = crypto.randomUUID();
  assert.throws(() => parseSnapshot({ ...data, roster: [
    { ...player, playerId }, { ...player, playerId, number: "9" },
  ] }, data), /doppelte Spielerkennung/);
});

test("a pristine opener is skipped but an unsaved first kick survives starting a new game", async () => {
  const { game, store, stop } = await gameHarness();
  try {
    const opener = (player = "") => JSON.stringify({
      ...draftAnchor(game.state.value, game.gameId.value),
      input: { ...blankInput(), kind: "kickoff", penaltyTeam: game.state.value.possession, player },
    });
    game.reset();
    game.reset(undefined, opener());
    assert.equal(game.archive.value.length, 0);
    const id = game.gameId.value;
    game.reset(undefined, opener("00"));
    const old = game.archive.value[0]!;
    assert.equal(old.game.gameId, id);
    assert.deepEqual(old.game.plays, []);
    assert.equal(old.game.draft?.input.player, "00");
    game.resumeGame(old);
    assert.equal(game.gameId.value, id);
    assert.equal(JSON.parse(store.getItem(DRAFT_KEY)!).input.player, "00");
  } finally { stop(); }
});

test("playbook templates survive game handoff and backups but are never inherited by unrelated legacy files", async () => {
  const { makeTemplate } = await import("../shared/call-templates");
  const { game, stop } = await gameHarness();
  try {
    const item = makeTemplate([], "defense", "Fox", { alignment: "Bear", coverage: "Cover 1", coverageType: "Man" });
    game.templates.value = [item];
    game.reset();
    game.save({ ...blankInput(), kind: "kickoff", result: "touchback" });
    game.reset();
    assert.deepEqual(game.archive.value[0]?.game.templates, [item]);
    assert.deepEqual(game.templates.value, [item]);
    const raw = game.exportSnapshot();
    assert.deepEqual(game.previewRestore(raw).templates, [item]);
    const bad = JSON.parse(raw);
    bad.archive[0].game.templates[0].tags.note = "Corrupt";
    assert.throws(() => game.restore(JSON.stringify(bad)), /Playbook-Vorlagen/);
    assert.deepEqual(game.templates.value, [item]);
    game.restore(JSON.stringify(snapshot()));
    assert.deepEqual(game.templates.value, []);
  } finally { stop(); }
});

function recoveryMatch(id: string) {
  return { ...snapshot(), gameId: id, isDemo: false, plays: [], override: initialState() };
}
function recoveryEntry(id: string) {
  return { id, season: "2026", archivedAt: "2026-12-10", game: recoveryMatch(id) };
}

test("a failed archive checksum cannot leak games into a verified active copy or discard its next draft", async () => {
  const match = recoveryMatch("current");
  const entry = recoveryEntry("archived");
  entry.game.club.logo = "data:image/jpeg;base64," + "QWJj".repeat(12000);
  const packed = JSON.parse(createDeviceStorage().encode({ ...match, archive: [entry] }));
  packed.archive.checksum++;
  const raw = JSON.stringify(packed);
  const draft = JSON.stringify({
    ...draftAnchor(match.override, match.gameId),
    input: { ...blankInput(), note: "Keep my exact draft" },
  });
  const store = new MemoryStore();
  store.setItem(STORAGE_KEY, raw);
  store.setItem(DRAFT_KEY, draft);
  const { game, stop } = await gameHarness(store);
  try {
    game.loadStoredDraft();
    const files = game.recoveryCopies();
    assert.ok(files?.backup);
    assert.equal(files.archive, undefined);
    const copy = game.previewRestore(files.backup);
    assert.equal(copy.gameId, match.gameId);
    assert.equal(copy.draft?.input.note, "Keep my exact draft");
    assert.deepEqual(copy.archive, []);
    assert.equal(store.getItem(STORAGE_KEY), raw);
    assert.equal(store.getItem(DRAFT_KEY), draft);
    game.restore(files.backup);
    assert.equal(game.gameId.value, match.gameId);
    assert.equal(game.storageError.value, "");
    assert.equal(game.loadStoredDraft()?.input.note, "Keep my exact draft");
    assert.equal(store.getItem(RECOVERY_KEY), raw);
    assert.equal(game.recoveryCopies(), undefined);
  } finally { stop(); }
});

test("recovery keeps whole standalone games only, excluding ambiguous IDs and foreign drafts", () => {
  const one = recoveryEntry("one");
  const two = recoveryEntry("two");
  const current = recoveryMatch("current");
  const raw = JSON.stringify({ ...current, archive: [one, null, two, { ...two, season: "2025" }] });
  const draft = JSON.stringify({
    ...draftAnchor(current.override, "another-game"),
    input: { ...blankInput(), note: "Foreign" },
  });
  const files = recoveryCopies(raw, snapshot(), draft);
  assert.equal(files.archiveCount, 1);
  assert.ok(files.backup);
  const copy = parseSnapshot(files.backup, snapshot());
  assert.equal(copy.draft, undefined);
  assert.deepEqual(copy.archive?.map(entry => entry.id), ["one"]);
  for (const damaged of ["{", "null", JSON.stringify({ ...current, version: 2 }),
    JSON.stringify({ ...current, roster: undefined }), JSON.stringify({ version: 1, plays: [] }),
    JSON.stringify({ ...current, plays: [{}] }), JSON.stringify(snapshot())]) {
    assert.deepEqual(recoveryCopies(damaged, snapshot()), { archiveCount: 0 });
  }
});

test("an invalid live match still permits a separate verified archive transfer from a packed stream", () => {
  const entry = recoveryEntry("kept");
  entry.game.club.logo = "data:image/jpeg;base64," + "QWJj".repeat(12000);
  const active = recoveryMatch("broken");
  const data = JSON.parse(createDeviceStorage().encode({ ...active, archive: [entry] }));
  data.plays = [{}];
  const files = recoveryCopies(JSON.stringify(data), snapshot());
  assert.equal(files.backup, undefined);
  assert.equal(files.archiveCount, 1);
  assert.ok(files.archive);
  assert.throws(() => parseSnapshot(files.archive, snapshot()), /Übertragen/);
  const copy = parseSnapshot(files.archive, snapshot(), "transfer");
  assert.equal(copy.archive?.[0]?.game.gameId, "kept");
  assert.equal(copy.archive?.[0]?.game.club.logo, entry.game.club.logo);
});

test("denied startup storage is retried explicitly and never replaces an unseen match", async () => {
  for (const occupied of [null, STORAGE_KEY, DRAFT_KEY]) {
    const store = new MemoryStore();
    const read = store.getItem.bind(store);
    store.getItem = () => { throw new Error("blocked"); };
    const { game, stop } = await gameHarness(store);
    try {
      game.loadStoredDraft();
      assert.match(game.storageError.value, /Zugriff/);
      assert.equal(game.retrySave(), false);
      store.getItem = read;
      if (occupied) store.setItem(occupied, "private data");
      game.club.value.name = "Session edits";
      assert.equal(store.getItem(STORAGE_KEY), occupied === STORAGE_KEY ? "private data" : null);
      assert.equal(game.retrySave(), !occupied);
      if (occupied) {
        assert.equal(store.getItem(occupied), "private data");
        assert.equal(game.storageConflict.value, true);
      } else {
        assert.equal(JSON.parse(store.getItem(STORAGE_KEY)!).club.name, "Session edits");
        assert.equal(game.storageError.value, "");
      }
    } finally { stop(); }
  }
});

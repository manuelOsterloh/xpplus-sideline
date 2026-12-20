import test from "node:test";
import assert from "node:assert/strict";
import {
  applyPlay,
  blankInput,
  initialState,
  startOvertime,
  markReturnTouchdown,
  clearReturnDetails,
  editableInput,
  takeTimeout,
  nextPeriod,
  teamStats,
  filterHalf,
  redZonePlays,
  individualYards,
  defensiveCredits,
  type Penalty,
  type PlayInput,
  type State,
  type Team,
} from "../shared/game";
const input = (x: Partial<PlayInput> = {}) => ({ ...blankInput(), ...x });
const foul = (x: Partial<Penalty> = {}): Penalty => ({
  name: "Holding",
  team: "home",
  status: "accepted",
  timing: "live",
  spot: "previous",
  foulSpot: 25,
  yards: 10,
  halfDistance: false,
  mode: "repeat",
  keepStats: false,
  safety: false,
  ...x,
});
const ot = () =>
  startOvertime({ ...initialState(), quarter: 4, clock: 0 }, "home");
const fieldgoal = (s: State, result: PlayInput["result"] = "missed") =>
  applyPlay(s, input({ kind: "fieldgoal", yards: 42, result }));
test("OT requires a completed tied regulation and preserves the toss choice", () => {
  assert.throws(() => startOvertime(initialState(), "home"));
  assert.throws(() =>
    startOvertime({ ...initialState(), quarter: 4, clock: 0, home: 3 }, "home"),
  );
  assert.throws(() =>
    startOvertime(
      { ...initialState(), quarter: 4, clock: 0, phase: "try" },
      "home",
    ),
  );
  const s = ot();
  assert.equal(s.ball, 75);
  assert.equal(s.clock, 0);
  assert.equal(s.overtime?.series, 1);
});
test("OT first FG starts second possession and second failure ends game", () => {
  const a = fieldgoal(ot(), "good");
  assert.equal(a.after.home, 3);
  assert.equal(a.after.possession, "away");
  assert.equal(a.after.ball, 75);
  const b = fieldgoal(a.after);
  assert.equal(b.after.ended, true);
});
test("OT ties alternate first possession; OT2 prohibits PAT", () => {
  let s = fieldgoal(fieldgoal(ot()).after).after;
  assert.equal(s.overtime?.round, 2);
  assert.equal(s.possession, "away");
  s = applyPlay(s, input({ yards: 25 })).after;
  assert.equal(s.phase, "try");
  assert.throws(() => applyPlay(s, input({ kind: "pat", result: "good" })));
  s = applyPlay(s, input({ kind: "two", result: "good" })).after;
  assert.equal(s.away, 8);
  assert.equal(s.possession, "home");
});
test("OT3 starts at the 3, counts no normal offensive yards, and can continue to OT4", () => {
  let s = ot();
  for (let i = 0; i < 4; i++) s = fieldgoal(s).after;
  assert.equal(s.overtime?.round, 3);
  assert.equal(s.ball, 97);
  assert.equal(s.phase, "try");
  const a = applyPlay(s, input({ kind: "two", result: "good" }));
  const b = applyPlay(a.after, input({ kind: "two", result: "good" }));
  assert.equal(b.after.overtime?.round, 4);
  assert.equal(teamStats([a, b], "home").plays, 0);
  assert.equal(filterHalf([a, b], "second").length, 0);
  assert.equal(filterHalf([a, b], "ot").length, 2);
});
test("OT3 timeout is shared across subsequent periods", () => {
  let s = ot();
  for (let i = 0; i < 4; i++) s = fieldgoal(s).after;
  s = takeTimeout(s, "home");
  s = applyPlay(s, input({ kind: "two", result: "missed" })).after;
  s = applyPlay(s, input({ kind: "two", result: "missed" })).after;
  assert.equal(s.timeouts?.home, 0);
  assert.throws(() => takeTimeout(s, "home"));
});
test("OT walk-off TD omits needless try", () => {
  const s = fieldgoal(ot()).after;
  const p = applyPlay(s, input({ yards: 25 }));
  assert.equal(p.after.ended, true);
  assert.equal(p.after.away, 6);
});
test("OT interception return for TD ends first series immediately", () => {
  const p = applyPlay(
    ot(),
    input({
      kind: "pass",
      result: "interception",
      returns: [
        {
          team: "away",
          player: "44",
          type: "interception",
          from: 5,
          to: 100,
          fumbled: false,
        },
      ],
    }),
  );
  assert.equal(p.after.ended, true);
  assert.equal(p.after.away, 6);
  assert.equal(p.after.home, 0);
});
test("OT accepted loss of down on fourth down ends series", () => {
  const p = applyPlay(
    { ...ot(), down: 4 },
    input({ kind: "penalty", penalties: [foul({ mode: "loss" })] }),
  );
  assert.equal(p.after.possession, "away");
  assert.equal(p.after.overtime?.series, 2);
});
test("offsetting penalties erase TD and all offense stats", () => {
  const p = applyPlay(
    { ...initialState(), ball: 90 },
    input({ yards: 10, penalties: [foul({ status: "offsetting" })] }),
  );
  assert.equal(p.after.home, 0);
  assert.equal(p.after.ball, 90);
  assert.equal(p.after.down, 1);
  assert.equal(teamStats([p], "home").plays, 0);
  assert.equal(teamStats([p], "home").penaltyCount, 0);
});
test("declined foul retains TD and no penalty yardage", () => {
  const p = applyPlay(
    { ...initialState(), ball: 90 },
    input({ yards: 10, penalties: [foul({ status: "declined" })] }),
  );
  assert.equal(p.after.home, 6);
  assert.equal(teamStats([p], "home").yards, 10);
  assert.equal(teamStats([p], "home").penaltyCount, 0);
});
test("previous spot accepted holding nullifies pass attempt", () => {
  const p = applyPlay(
    initialState(),
    input({ kind: "pass", yards: 17, penalties: [foul()] }),
  );
  assert.equal(p.after.ball, 15);
  assert.equal(p.after.down, 1);
  assert.equal(p.after.distance, 20);
  assert.equal(teamStats([p], "home").attempts, 0);
});
test("roughing after completed first down credits pass and penalty first downs", () => {
  const p = applyPlay(
    { ...initialState(), ball: 55, down: 2, distance: 8 },
    input({
      kind: "pass",
      yards: 15,
      penalties: [
        foul({
          team: "away",
          spot: "end",
          mode: "first",
          keepStats: true,
          yards: 15,
        }),
      ],
    }),
  );
  assert.equal(p.after.ball, 85);
  assert.equal(teamStats([p], "home").passYards, 15);
  assert.equal(teamStats([p], "home").firstDowns, 2);
});
test("live foul at spot retains legal progress and repeats down", () => {
  const p = applyPlay(
    { ...initialState(), ball: 40 },
    input({
      yards: 17,
      penalties: [
        foul({ spot: "foul", foulSpot: 57, keepStats: true, yards: 15 }),
      ],
    }),
  );
  assert.equal(p.after.ball, 42);
  assert.equal(p.after.down, 1);
  assert.equal(teamStats([p], "home").rushYards, 17);
  assert.equal(p.firstDown, false);
});
test("dead-ball foul after first down keeps new series", () => {
  const p = applyPlay(
    initialState(),
    input({
      yards: 12,
      penalties: [
        foul({ timing: "dead", spot: "end", mode: "next", yards: 15 }),
      ],
    }),
  );
  assert.equal(p.after.ball, 22);
  assert.equal(p.after.down, 1);
  assert.equal(p.after.distance, 25);
  assert.equal(teamStats([p], "home").yards, 12);
});
test("half distance uses actual enforcement yards", () => {
  const p = applyPlay(
    { ...initialState(), ball: 90 },
    input({
      kind: "penalty",
      penalties: [
        foul({ team: "away", halfDistance: true, mode: "first", yards: 15 }),
      ],
    }),
  );
  assert.equal(p.after.ball, 95);
  assert.equal(teamStats([p], "away").penaltyYards, 5);
});
test("untimed down explicitly extends expired quarter", () => {
  const p = applyPlay(
    { ...initialState(), clock: 1 },
    input({ elapsed: 1, penalties: [foul()], untimedAfter: true }),
  );
  assert.equal(p.after.untimed, true);
  const next = applyPlay(p.after, input({ yards: 2 }));
  assert.equal(next.after.untimed, false);
  assert.throws(() => applyPlay(next.after, input()));
});
test("conversion penalty retries without offensive stats", () => {
  const p = applyPlay(
    { ...initialState(), phase: "try", ball: 97 },
    input({ kind: "penalty", penalties: [foul({ yards: 5 })] }),
  );
  assert.equal(p.after.phase, "try");
  assert.equal(p.after.ball, 92);
  assert.equal(teamStats([p], "home").plays, 0);
});
test("conversion returns and one-point safeties affect score only", () => {
  const s = { ...initialState(), phase: "try" as const, ball: 97 };
  assert.equal(
    applyPlay(s, input({ kind: "two", result: "defensive-two" })).after.away,
    2,
  );
  assert.equal(
    applyPlay(s, input({ kind: "pat", result: "safety-one" })).after.away,
    1,
  );
  assert.equal(
    applyPlay(s, input({ kind: "two", result: "offensive-safety-one" })).after
      .home,
    1,
  );
});
test("grounding is a team rush, loss of down, no pass or sack", () => {
  const p = applyPlay(initialState(), input({ kind: "grounding", yards: -7 }));
  const stats = teamStats([p], "home");
  assert.equal(p.after.down, 2);
  assert.equal(p.after.distance, 17);
  assert.equal(stats.rushYards, -7);
  assert.equal(stats.attempts, 0);
  assert.equal(stats.sacks, 0);
  assert.equal(stats.penaltyYards, 0);
  assert.equal(p.player, "");
});
test("bad snap is a team rush and fumble without sack", () => {
  const p = applyPlay(initialState(), input({ kind: "wildsnap", yards: -8 }));
  assert.equal(teamStats([p], "home").fumbles, 1);
  assert.equal(teamStats([p], "home").sacks, 0);
});
test("fair catch on kickoff inside 25 starts at 25, punt stays at catch", () => {
  assert.equal(
    applyPlay(
      { ...initialState(), phase: "kickoff" },
      input({ kind: "kickoff", result: "faircatch", fairCatchSpot: 8 }),
    ).after.ball,
    25,
  );
  assert.equal(
    applyPlay(
      initialState(),
      input({
        kind: "punt",
        yards: 60,
        result: "faircatch",
        fairCatchSpot: 15,
      }),
    ).after.ball,
    15,
  );
});
test("free kick touchback after safety starts at 20", () => {
  const s = applyPlay(
    { ...initialState(), ball: 5 },
    input({ yards: -5 }),
  ).after;
  assert.equal(
    applyPlay(s, input({ kind: "kickoff", result: "touchback" })).after.ball,
    20,
  );
});
test("onside kicking recovery keeps ball with a new series", () => {
  const p = applyPlay(
    { ...initialState(), phase: "kickoff" },
    input({
      kind: "kickoff",
      result: "onside",
      recoveryTeam: "home",
      returnSpot: 48,
    }),
  );
  assert.equal(p.after.possession, "home");
  assert.equal(p.after.ball, 48);
  assert.equal(p.after.down, 1);
});
test("return TD uses returning team and no passing TD", () => {
  const p = applyPlay(
    initialState(),
    input({
      kind: "pass",
      yards: 12,
      result: "fumble",
      returns: [
        {
          team: "away",
          player: "44",
          type: "fumble",
          from: 63,
          to: 100,
          fumbled: false,
        },
      ],
    }),
  );
  assert.equal(p.after.away, 6);
  assert.equal(p.after.possession, "away");
  assert.equal(teamStats([p], "home").rating, "200.8");
  assert.equal(teamStats([p], "away").fumbleReturnYards, 37);
});
test("return fumble and second recovery use separate team coordinates", () => {
  const p = applyPlay(
    initialState(),
    input({
      kind: "pass",
      result: "interception",
      returns: [
        {
          team: "away",
          player: "44",
          type: "interception",
          from: 20,
          to: 40,
          fumbled: true,
        },
        {
          team: "home",
          player: "81",
          type: "fumble",
          from: 60,
          to: 65,
          fumbled: false,
        },
      ],
    }),
  );
  assert.equal(p.after.possession, "home");
  assert.equal(p.after.ball, 65);
  assert.equal(p.after.down, 1);
  assert.equal(teamStats([p], "away").intReturnYards, 20);
  assert.equal(teamStats([p], "home").fumbleReturnYards, 5);
});
test("discontinuous or unfinished return chains are rejected", () => {
  assert.throws(() =>
    applyPlay(
      initialState(),
      input({
        kind: "pass",
        result: "interception",
        returns: [
          {
            team: "away",
            player: "44",
            type: "interception",
            from: 20,
            to: 40,
            fumbled: true,
          },
        ],
      }),
    ),
  );
});
test("lateral splits receiving yards but does not add a reception", () => {
  const p = applyPlay(
    initialState(),
    input({
      kind: "pass",
      yards: 15,
      target: "81",
      laterals: [{ player: "11", yards: 9 }],
    }),
  );
  assert.equal(individualYards(p, "81"), 6);
  assert.equal(individualYards(p, "11"), 9);
  assert.equal(teamStats([p], "home").completions, 1);
});
test("punt net deducts returns and touchback adjustment", () => {
  const a = applyPlay(
    { ...initialState(), ball: 40 },
    input({
      kind: "punt",
      yards: 45,
      returns: [
        {
          team: "away",
          type: "punt",
          player: "10",
          from: 15,
          to: 25,
          fumbled: false,
        },
      ],
    }),
  );
  const b = applyPlay(
    { ...initialState(), ball: 40 },
    input({ kind: "punt", yards: 60, result: "touchback" }),
  );
  assert.equal(teamStats([a, b], "home").puntNet, "37.5");
  assert.equal(teamStats([a, b], "away").puntReturnYards, 10);
});
test("blocked punt is team entry and blocker receives credit", () => {
  const p = applyPlay(
    initialState(),
    input({ kind: "punt", result: "blocked", yards: 0, blockedBy: "44" }),
  );
  assert.equal(p.puntTeam, true);
  assert.equal(defensiveCredits([p], "away", "44").blocks, 1);
});
test("fumble through opponents end zone awards touchback, not TD", () => {
  const p = applyPlay(
    { ...initialState(), ball: 90 },
    input({ yards: 10, result: "fumble-touchback" }),
  );
  assert.equal(p.after.away, 0);
  assert.equal(p.after.home, 0);
  assert.equal(p.after.ball, 20);
  assert.equal(p.turnover, true);
});
test("half-time resets timeouts and unfinished conversion blocks quarter advance", () => {
  const s = nextPeriod(
    { ...initialState(), quarter: 2, clock: 0, timeouts: { home: 0, away: 1 } },
    12,
  );
  assert.equal(s.clock, 720);
  assert.equal(s.timeouts?.home, 3);
  assert.throws(() =>
    nextPeriod({ ...initialState(), clock: 0, phase: "try" }, 15),
  );
});

test("a return fumble lost is charged to the returning team", () => {
  const p = applyPlay(
    initialState(),
    input({
      kind: "pass",
      result: "interception",
      returns: [
        {
          team: "away",
          player: "44",
          type: "interception",
          from: 20,
          to: 40,
          fumbled: true,
        },
        {
          team: "home",
          player: "81",
          type: "fumble",
          from: 60,
          to: 65,
          fumbled: false,
        },
      ],
    }),
  );
  assert.equal(teamStats([p], "away").turnovers, 1);
  assert.equal(teamStats([p], "away").fumbles, 1);
});
test("OT try with accepted live-ball penalty must be retried, not end possession", () => {
  let s = ot();
  for (let i = 0; i < 4; i++) s = fieldgoal(s).after;
  const p = applyPlay(
    s,
    input({ kind: "two", result: "good", penalties: [foul({ yards: 5 })] }),
  );
  assert.equal(p.after.home, 0);
  assert.equal(p.after.overtime?.series, 1);
  assert.equal(p.after.ball, 92);
  assert.equal(p.after.phase, "try");
});
test("third down interception return TD is not an offensive conversion", () => {
  const p = applyPlay(
    { ...initialState(), down: 3 },
    input({
      kind: "pass",
      result: "interception",
      returns: [
        {
          team: "away",
          player: "44",
          type: "interception",
          from: 30,
          to: 100,
          fumbled: false,
        },
      ],
    }),
  );
  assert.equal(teamStats([p], "home").thirdMade, 0);
});
test("result combinations are validated before scoring", () => {
  assert.throws(() =>
    applyPlay(initialState(), input({ kind: "run", result: "good" })),
  );
});
test("next overtime first offense can follow the captains choice", () => {
  let s = ot();
  s = { ...s, overtime: { ...s.overtime!, nextFirst: "home" } };
  s = fieldgoal(s).after;
  s = fieldgoal(s).after;
  assert.equal(s.overtime?.round, 2);
  assert.equal(s.possession, "home");
  assert.equal(s.overtime?.nextFirst, undefined);
});
test("defensive scoring on the first OT try does not remove the other try", () => {
  let s = ot();
  for (let i = 0; i < 4; i++) s = fieldgoal(s).after;
  const a = applyPlay(s, input({ kind: "two", result: "defensive-two" }));
  assert.equal(a.after.ended, undefined);
  assert.equal(a.after.overtime?.series, 2);
  assert.equal(a.after.away, 2);
  const b = applyPlay(a.after, input({ kind: "two", result: "defensive-two" }));
  assert.equal(b.after.overtime?.round, 4);
  assert.equal(b.after.home, 2);
});
test("missed field goal without return uses previous spot or own twenty", () => {
  const a = applyPlay(
    { ...initialState(), ball: 65 },
    input({ kind: "fieldgoal", yards: 52, result: "missed" }),
  );
  assert.equal(a.after.ball, 35);
  const b = applyPlay(
    { ...initialState(), ball: 90 },
    input({ kind: "fieldgoal", yards: 27, result: "missed" }),
  );
  assert.equal(b.after.ball, 20);
});
test("OT blocked kick recovery behind neutral zone advances only when line to gain reached", () => {
  const s = { ...ot(), down: 2 };
  const a = applyPlay(
    s,
    input({
      kind: "fieldgoal",
      result: "blocked",
      yards: 0,
      recoveryTeam: "home",
      returnSpot: 80,
    }),
  );
  assert.equal(a.after.down, 3);
  assert.equal(a.after.distance, 5);
  assert.equal(a.after.overtime?.series, 1);
  const b = applyPlay(
    s,
    input({
      kind: "fieldgoal",
      result: "blocked",
      yards: 0,
      recoveryTeam: "home",
      returnSpot: 90,
    }),
  );
  assert.equal(b.after.down, 1);
  assert.equal(b.after.ball, 90);
  const c = applyPlay(
    s,
    input({
      kind: "fieldgoal",
      result: "blocked",
      yards: 0,
      recoveryTeam: "home",
      returnSpot: 100,
    }),
  );
  assert.equal(c.after.home, 6);
  assert.equal(c.after.phase, "try");
  assert.equal(c.after.overtime?.series, 1);
});
test("OT kick muff beyond neutral zone recovered by kicker gives new series", () => {
  const p = applyPlay(
    ot(),
    input({
      kind: "fieldgoal",
      result: "muff",
      yards: 42,
      recoveryTeam: "home",
      returnSpot: 97,
    }),
  );
  assert.equal(p.after.possession, "home");
  assert.equal(p.after.ball, 97);
  assert.equal(p.after.down, 1);
  assert.equal(p.after.overtime?.series, 1);
});
const intTD = (penalties: Penalty[]): PlayInput =>
  input({
    kind: "pass",
    result: "interception",
    penalties,
    returns: [
      {
        team: "away",
        type: "interception",
        player: "44",
        from: 20,
        to: 100,
        fumbled: false,
      },
    ],
  });
test("OT return foul cancels TD without replaying down", () => {
  const p = applyPlay(ot(), intTD([foul({ team: "away", afterChange: true })]));
  assert.equal(p.after.away, 0);
  assert.equal(p.after.ended, undefined);
  assert.equal(p.after.overtime?.series, 2);
  assert.equal(p.after.ball, 75);
  assert.equal(p.penalties?.[0]?.status, "declined");
  assert.equal(p.touchdown, false);
});
test("OT flagrant return foul carries to succeeding series", () => {
  const p = applyPlay(
    ot(),
    intTD([
      foul({ team: "away", afterChange: true, carryOver: true, yards: 15 }),
    ]),
  );
  assert.equal(p.after.away, 0);
  assert.equal(p.after.ball, 60);
  assert.equal(p.after.distance, 10);
});
test("OT both foul after defensive possession: no replay; carry exception", () => {
  const p = applyPlay(
    ot(),
    intTD([
      foul({ status: "offsetting" }),
      foul({
        team: "away",
        status: "offsetting",
        afterChange: true,
        carryOver: true,
        yards: 15,
      }),
    ]),
  );
  assert.equal(p.after.overtime?.series, 2);
  assert.equal(p.after.away, 0);
  assert.equal(p.after.ball, 60);
});
test("OT dead-ball foul following failed FG moves next series start", () => {
  const p = applyPlay(
    ot(),
    input({
      kind: "fieldgoal",
      result: "missed",
      yards: 42,
      penalties: [foul({ team: "away", timing: "dead", yards: 15 })],
    }),
  );
  assert.equal(p.after.overtime?.series, 2);
  assert.equal(p.after.ball, 60);
  assert.equal(p.after.distance, 10);
});
test("OT dead-ball penalty within a series preserves the next down", () => {
  const p = applyPlay(
    ot(),
    input({
      kind: "run",
      yards: 2,
      penalties: [
        foul({ team: "home", timing: "dead", spot: "end", yards: 5 }),
      ],
    }),
  );
  assert.equal(p.after.down, 2);
  assert.equal(p.after.ball, 72);
  assert.equal(p.after.distance, 13);
});
test("loss of down on OT try ends the attempt without score", () => {
  let s = ot();
  for (let i = 0; i < 4; i++) s = fieldgoal(s).after;
  const p = applyPlay(
    s,
    input({
      kind: "two",
      result: "good",
      penalties: [foul({ team: s.possession, mode: "loss" })],
    }),
  );
  assert.equal(p.after.home, 0);
  assert.equal(p.after.away, 0);
  assert.equal(p.after.overtime?.series, 2);
});

test("an accepted pre-snap foul keeps the down and clock and cancels an apparent touchdown", () => {
  const before = { ...initialState(), ball: 87, distance: 7 };
  const play = applyPlay(before, input({
    kind: "pass", yards: 13, elapsed: 9,
    penalties: [foul({ name: "False Start", team: "home", timing: "before", yards: 5 })],
  }));
  assert.equal(play.touchdown, false);
  assert.equal(play.after.home, 0);
  assert.equal(play.after.phase, "scrimmage");
  assert.equal(play.after.clock, before.clock);
  assert.equal(play.after.down, before.down);
  assert.equal(play.after.ball, 82);
  assert.equal(play.after.distance, 12);
  assert.equal(teamStats([play], "home").attempts, 0);
});

test("an explicitly spotted interception, punt, kickoff or lost-fumble return scores for the return team", () => {
  for (const [kind, result, type] of [
    ["pass", "interception", "interception"], ["run", "fumble", "fumble"],
    ["punt", "normal", "punt"], ["kickoff", "normal", "kickoff"],
  ] as const) {
    const before = { ...initialState(), phase: kind === "kickoff" ? "kickoff" as const : "scrimmage" as const };
    const draft = input({ kind, result, yards: kind === "punt" ? 40 : 0, interceptor: "31", recoveredBy: "40" });
    assert.equal(markReturnTouchdown(draft, before), false);
    assert.deepEqual(draft.returns, []);
    assert.equal(markReturnTouchdown(draft, before, 9), true);
    const play = applyPlay(before, draft);
    assert.equal(play.kind, kind);
    assert.equal(play.result, result);
    assert.equal(play.scoringTeam, "away");
    assert.equal(play.after.home, 0);
    assert.equal(play.after.away, 6);
    assert.equal(play.after.possession, "away");
    assert.equal(play.returns?.[0]?.type, type);
    assert.equal(play.returns?.[0]?.to, 100);
    assert.equal(play.returns?.[0]?.from, 9);
    assert.equal(applyPlay(play.before, editableInput(play), play.id).after.away, 6);
    const conversion = applyPlay(play.after, input({ kind: "pat", result: "good" }));
    assert.equal(conversion.after.away, 7);
    assert.equal(conversion.after.phase, "kickoff");
  }
});
test("marking a touchdown extends just the final return leg and retains its player", () => {
  const before = initialState();
  const draft = input({ kind: "pass", result: "interception", returns: [
    { type: "interception", team: "away", player: "7", from: 30, to: 46, fumbled: false },
    { type: "lateral", team: "away", player: "8", from: 46, to: 68, fumbled: false },
  ] });
  assert.equal(markReturnTouchdown(draft, before), true);
  assert.deepEqual(draft.returns?.map(leg => [leg.player, leg.from, leg.to]), [["7",30,46],["8",46,100]]);
  assert.equal(applyPlay(before, draft).after.away, 6);
});
test("a previous kick spot and blocked-punt fields do not leak into a later missed field goal", () => {
  const before = { ...initialState(), ball: 63 };
  const draft = input({ kind: "punt", result: "blocked", kickSpotOverride: true, returnSpot: 34 });
  const kick = applyPlay(before, draft);
  assert.equal(kick.puntTeam, true);
  assert.equal(kick.after.ball, 34);
  const restored = editableInput(kick);
  assert.equal("id" in restored, false);
  assert.equal("after" in restored, false);
  for (const clean of [restored, Object.assign(editableInput(kick), blankInput())]) {
    if (clean === restored) clearReturnDetails(clean);
    const miss = applyPlay(before, { ...clean, kind: "fieldgoal", result: "missed", yards: 54 });
    assert.equal(miss.puntTeam, false);
    assert.equal(miss.kickSpotOverride, false);
    assert.equal(miss.after.ball, 37);
  }
});

test("possession includes the kickoff for the receiving team, but not a subsequent opposing punt return", () => {
  const kickoff = applyPlay({ ...initialState(), phase: "kickoff" }, input({
    kind: "kickoff", elapsed: 7, timeEstimated: true, returnSpot: 32,
  }));
  const punt = applyPlay(kickoff.after, input({
    kind: "punt", elapsed: 10, yards: 40,
    returns: [{ type: "punt", team: "home", from: 28, to: 42, fumbled: false, player: "6" }],
  }));
  const unknown = applyPlay(punt.after, input({ yards: 1 }));
  const zero = applyPlay(unknown.after, input({ elapsedRecorded: true, elapsed: 0 }));
  const plays = [kickoff, punt, unknown, zero];
  const home = teamStats(plays, "home");
  const away = teamStats(plays, "away");
  assert.equal(away.possession, 17);
  assert.equal(home.possession, 0);
  assert.equal(away.timeEstimated, 1);
  assert.equal(away.timeRecorded, 2);
  assert.equal(home.timeRecorded, 1);
  assert.equal(home.timePlays, 2);
  assert.equal(teamStats([applyPlay(ot(), input())], "home").timePlays, 0);
});

test("a counted third-down run stopped short stays unsuccessful when a subsequent penalty awards the first down", () => {
  const before = { ...initialState(), ball: 50, down: 3, distance: 15 };
  const play = applyPlay(before, input({
    yards: 6, penalties: [foul({ team: "away", yards: 15, spot: "end", mode: "first", keepStats: true })],
  }));
  assert.equal(play.after.ball, 71);
  assert.equal(teamStats([play], "home").thirdAttempts, 1);
  assert.equal(teamStats([play], "home").thirdMade, 0);
  assert.equal(teamStats([play], "home").firstDowns, 1);
  const repeated = applyPlay(before, input({
    yards: 7, penalties: [foul({ spot: "foul", foulSpot: 57, keepStats: true })],
  }));
  assert.equal(repeated.after.down, 3);
  assert.equal(teamStats([repeated], "home").thirdAttempts, 0);
});

test("automatic first downs after a kick return or interception belong to the receiving team", () => {
  for (const kind of ["kickoff", "punt", "pass"] as const) {
    const play = applyPlay({
      ...initialState(), phase: kind === "kickoff" ? "kickoff" : "scrimmage",
    }, input({
      kind, result: kind === "pass" ? "interception" : "normal", returnSpot: 30,
      penalties: [foul({ team: "home", timing: "dead", spot: "end", mode: "first", yards: 15 })],
    }));
    assert.equal(play.after.ball, 45);
    assert.equal(play.after.distance, 10);
    assert.equal(play.after.possession, "away");
    assert.equal(play.returnPenaltyFirstDowns, 1);
    assert.equal(teamStats([play], "home").firstDowns, 0);
    assert.equal(teamStats([play], "home").penaltyYards, 15);
    assert.equal(teamStats([play], "away").firstDowns, 1);
    assert.equal(teamStats([play], "away").penaltyFirstDowns, 1);
    const removed = applyPlay(play.before, { ...play, penalties: [] });
    assert.equal(removed.returnPenaltyFirstDowns, undefined);
  }
});

test("a dead-ball foul before the return team's first snap sets a new line to gain", () => {
  const play = applyPlay(initialState(), input({
    kind: "punt", returnSpot: 25, penalties: [
      foul({ team: "away", timing: "dead", spot: "end", mode: "next", yards: 10 }),
    ],
  }));
  assert.equal(play.after.ball, 15);
  assert.equal(play.after.distance, 10);
  assert.equal(play.after.down, 1);
  assert.equal(teamStats([play], "home").firstDowns, 0);
  assert.equal(teamStats([play], "away").firstDowns, 0);
});

test("on fourth down apply a live foul before handing over possession", () => {
  const state = { ...initialState(), down: 4, ball: 40, distance: 8 };
  const play = applyPlay(state, input({
    yards: 3, penalties: [foul({ name: "Facemask", team: "away", spot: "end", mode: "first", keepStats: true, yards: 15 })],
  }));
  assert.equal(play.after.possession, "home");
  assert.equal(play.after.drive, state.drive);
  assert.equal(play.after.ball, 58);
  assert.equal(play.after.down, 1);
  const stats = teamStats([play], "home");
  assert.equal(stats.fourthAttempts, 1);
  assert.equal(stats.fourthMade, 0);
  assert.equal(stats.penaltyFirstDowns, 1);
  assert.equal(stats.rushingFirstDowns, 0);
  assert.equal(stats.firstDowns, 1);
});

test("a touchdown followed by try enforcement cannot earn a phantom penalty first down", () => {
  const play = applyPlay({ ...initialState(), ball: 90 }, input({
    yards: 10, penalties: [foul({ team: "away", timing: "dead", spot: "end", mode: "first", halfDistance: true })],
  }));
  assert.equal(play.after.phase, "try");
  assert.equal(play.after.ball, 99);
  assert.equal(teamStats([play], "away").penaltyYards, 2);
  assert.equal(play.firstDown, true);
  assert.equal(teamStats([play], "home").rushingFirstDowns, 1);
  assert.equal(teamStats([play], "home").penaltyFirstDowns, 0);
});

test("half distance uses NCAA statistical yard lines without awarding a first down when inches short", () => {
  const penalized = (ball: number, distance: number, team: Team, mode: Penalty["mode"] = "repeat") =>
    applyPlay({ ...initialState(), ball, distance }, input({ kind: "penalty", penalties: [
      foul({ team, halfDistance: true, mode, yards: 15 }),
    ] }));
  const back = penalized(3, 10, "home");
  assert.equal(back.after.ball, 2);
  assert.equal(teamStats([back], "home").penaltyYards, 1);
  const short = penalized(95, 3, "away");
  assert.equal(short.after.ball, 97);
  assert.equal(short.after.distance, 1);
  assert.equal(short.penaltyFirstDowns, 0);
  const first = penalized(95, 3, "away", "first");
  assert.equal(first.after.ball, 98);
  assert.equal(first.penaltyFirstDowns, 1);
  assert.equal(penalized(79, 10, "away", "first").after.ball, 89);
  const one = penalized(99, 1, "away");
  assert.equal(one.after.ball, 99);
  assert.equal(one.after.distance, 1);
  assert.equal(one.penalties?.[0]?.yards, 0);
});

test("offside on a failed PAT from the three costs two statistical yards and repeats at the one", () => {
  const play = applyPlay({ ...initialState(), ball: 97, phase: "try" }, input({
    kind: "pat", result: "missed", player: "3",
    penalties: [foul({ team: "away", halfDistance: true, mode: "repeat", yards: 5 })],
  }));
  assert.equal(play.after.phase, "try");
  assert.equal(play.after.ball, 99);
  assert.equal(play.countsStats, false);
  assert.equal(teamStats([play], "away").penaltyYards, 2);
});

test("red zone retains a drive that begins with a false start inside the 20, including the later field goal", () => {
  const start = { ...initialState(), ball: 81 };
  const foulPlay = applyPlay(start, input({
    kind: "penalty", penalties: [foul({ team: "home", timing: "before", mode: "repeat", yards: 5 })],
  }));
  assert.equal(foulPlay.after.ball, 76);
  assert.equal(foulPlay.countsStats, false);
  const fieldGoal = applyPlay(foulPlay.after, input({ kind: "fieldgoal", result: "good", yards: 41 }));
  const kick = applyPlay(fieldGoal.after, input({ kind: "kickoff", result: "touchback" }));
  const all = [foulPlay, fieldGoal, kick];
  assert.deepEqual(redZonePlays(all, "home").map((p) => p.id), [foulPlay.id, fieldGoal.id]);
  assert.equal(teamStats(all, "home").redzone, 1);
  assert.equal(teamStats(all, "home").redzoneScored, 1);
  assert.equal(teamStats(all, "away").redzone, 0);
});

test("enforcement can reach the red zone before a snap, but unconfirmed spots and tries cannot", () => {
  const snap = applyPlay({ ...initialState(), ball: 75 }, input({
    kind: "penalty", penalties: [foul({ team: "away", yards: 5, mode: "repeat" })],
  }));
  assert.equal(teamStats([snap], "home").redzone, 1);
  const pending = applyPlay({ ...initialState(), ball: 85 }, input({ autoYardsPending: true }));
  assert.equal(teamStats([pending], "home").redzone, 0);
  const conversion = applyPlay({ ...initialState(), phase: "try", ball: 97 },
    input({ kind: "two", result: "good" }));
  assert.equal(teamStats([conversion], "home").redzone, 0);
});

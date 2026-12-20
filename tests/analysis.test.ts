import { csvRow } from "./csv-row";
import test from "node:test";
import assert from "node:assert/strict";
import { applyPlay, blankInput, initialState, makeDemo, teamStats, type Play } from "../shared/game";
import type { StoredPlayer } from "../shared/storage";
import {
  callBreakdown, comparisonPlays, defenseBox, kickingBox, offenseBox, offensePlays, passingDetails,
  periodEvents, rate, returnBox, sumYards,
} from "../shared/analysis";
import { buildPlayerCsv } from "../shared/export-csv";

const roster: StoredPlayer[] = [
  { team: "home", number: "12", name: "J. Lee", position: "QB" },
  { team: "home", number: "13", name: "Rec", position: "WR" },
  { team: "home", number: "14", name: "Slot", position: "WR" },
  { team: "away", number: "12", name: "=Name", position: "LB" },
];
const first = applyPlay(initialState(), {
  ...blankInput(), kind: "pass", player: "12", target: "13", yards: 18,
  airYards: 7, tackler: "12", formation: "Trips", laterals: [{ player: "14", yards: 5 }],
});
const sack = applyPlay(first.after, {
  ...blankInput(), kind: "sack", player: "12", yards: -4,
  tackler: "12", assist: "40", formation: "Trips",
});
const pending = { ...sack, id: "pending", autoYardsPending: true };
const ignored = { ...sack, id: "ignored", countsStats: false };
const plays = [first, sack, ignored, pending];

test("a call drilldown agrees with the scoreboard and excludes no plays and unsettled spots", () => {
  const overview = teamStats(plays, "home");
  const calls = callBreakdown(plays, "home", "formation", 0, "all");
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.name, "Trips");
  assert.equal(calls[0]?.group.length, overview.plays);
  assert.equal(calls[0]?.ypp, 7);
  assert.equal(calls[0]?.passYpp, 18);
  assert.equal(calls[0]?.runYpp, -4);
  assert.equal(calls[0]?.run, 50);
  assert.equal(calls[0]?.success, 1);
  assert.equal(callBreakdown(plays, "home", "formation", 2, "long").length, 0);
  assert.equal(callBreakdown(plays, "away", "formation", 0, "all").length, 0);
  assert.equal(callBreakdown(plays, "home", "tag", 1, "long")[0]?.name, "Nicht erfasst");
  assert.equal(rate(0, 0), null);
  assert.equal(rate(0, 2), 0);
  assert.equal(rate(2, 3), 67);
});

test("periods isolate quarters, halves and OT and never invent air yards for a missing tag", () => {
  const events = [1, 2, 3, 4, 5].map((quarter) => ({
    ...first, before: { ...first.before, quarter,
      overtime: quarter > 4 ? { round: 1 } : undefined },
    airYards: quarter === 1 ? 0 : null,
  })) as Play[];
  assert.equal(periodEvents(events, "Q4").length, 1);
  assert.equal(periodEvents(events, "first").length, 2);
  assert.equal(periodEvents(events, "second").length, 2);
  assert.equal(periodEvents(events, "ot").length, 1);
  const air = passingDetails(events);
  assert.equal(air.completions, 5);
  assert.equal(air.recorded.length, 1);
  assert.equal(air.air, 0);
  assert.equal(air.yac, 18);
});

test("box scores keep team jerseys separate, share sack credit and represent lateral yards", () => {
  const offense = offenseBox(plays, roster, "home");
  const qb = offense.find((p) => p.number === "12")!;
  assert.equal(qb.passYards, 18);
  assert.equal(qb.rushYards, -4);
  assert.equal(qb.rushAtt, 1);
  assert.equal(qb.group.length, 2);
  assert.equal(offense.find((p) => p.number === "13")?.recYards, 13);
  assert.equal(offense.find((p) => p.number === "14")?.recYards, 5);
  assert.equal(offense.find((p) => p.number === "14")?.receptions, 0);
  assert.equal(offenseBox(plays, roster, "away")[0]!.group.length, 0);
  const defense = defenseBox(plays, roster, "away");
  assert.equal(defense.find((p) => p.number === "12")?.solo, 1);
  assert.equal(defense.find((p) => p.number === "12")?.sacks, 0.5);
  assert.equal(defense.find((p) => p.number === "40")?.assists, 1);
  assert.equal(defense.find((p) => p.number === "40")?.sacks, 0.5);
  assert.equal(defenseBox(plays, roster, "home").every((p) => !p.group.length), true);
});

test("player export matches the period, protects names and includes missing roster credits", () => {
  const csv = buildPlayerCsv(plays, roster, { short: "ABC", opponentShort: "XYZ" }, "de");
  assert.match(csv, /"Nummer","Name","Position"/);
  assert.match(csv, /"ABC","12","J. Lee","QB","1","1","18","1","-4"/);
  assert.ok(csv.includes('"XYZ","12","\'=Name"'));
  assert.ok(csv.includes('"XYZ","40","",""'));
  assert.equal(csv.split("\n").length, 6);
  assert.equal(buildPlayerCsv([], roster, { short: "ABC", opponentShort: "XYZ" }, "en").split("\n").length, 1);
});

test("the built-in drilldowns account for every counted yard and include real role data", () => {
  const demo = makeDemo();
  for (const team of ["home", "away"] as const) {
    const snaps = offensePlays(demo, team);
    const totals = teamStats(demo, team);
    assert.equal(snaps.length, totals.plays);
    assert.equal(sumYards(snaps), totals.yards);
    assert.ok(callBreakdown(demo, team, "formation", 0, "all").length > 1);
    assert.ok(passingDetails(snaps).recorded.length > 0);
    assert.ok(defenseBox(demo, [], team).some((p) => p.solo > 0));
    const box = offenseBox(demo, [], team);
    assert.equal(box.reduce((n, p) => n + p.passYards + p.rushYards, 0), totals.yards);
  }
});

test("return rows count a lateral separately from the return attempt", () => {
  const punt: Play = { ...sack, kind: "punt", touchdown: true, scoringTeam: "away", returns: [
    { type: "punt", team: "away", player: "5", from: 50, to: 70, fumbled: false },
    { type: "lateral", team: "away", player: "8", from: 70, to: 100, fumbled: false },
  ] };
  const rows = returnBox([punt, { ...punt, countsStats: false }]);
  assert.deepEqual(rows.map((r) => [r.number, r.kind, r.attempts, r.yards, r.td]), [
    ["5", "punt", 1, 20, 0], ["8", "punt", 0, 30, 1],
  ]);
});

test("touchdown credits follow a scoring lateral and targets include incomplete passes", () => {
  const score = applyPlay({ ...initialState(), ball: 82 }, {
    ...blankInput(), kind: "pass", player: "12", target: "13", yards: 18, laterals: [{ player: "14", yards: 5 }],
  });
  const missed = applyPlay(initialState(), {
    ...blankInput(), kind: "pass", player: "12", target: "16", result: "incomplete",
  });
  const intercepted = applyPlay(initialState(), {
    ...blankInput(), kind: "pass", player: "12", target: "16", result: "interception",
  });
  const td = applyPlay(initialState(), { ...blankInput(), player: "17", yards: 75 });
  const box = offenseBox([score, missed, intercepted, td], roster, "home");
  const player = (n: string) => box.find((p) => p.number === n)!;
  assert.equal(player("12").passTD, 1);
  assert.equal(player("12").intercepted, 1);
  assert.equal(player("13").receptions, 1);
  assert.equal(player("13").recTD, 0);
  assert.equal(player("14").recTD, 1);
  assert.equal(player("14").recYards, 5);
  assert.equal(player("17").rushTD, 1);
  assert.equal(player("16").targets, 2);
  assert.equal(player("16").receptions, 0);
});

test("kicking reports include FG, PAT, punts and kickoffs but omit team punts and nullified plays", () => {
  const before = initialState();
  const base = { ...blankInput(), player: "7" };
  const made = applyPlay(before, { ...base, kind: "fieldgoal", result: "good", yards: 42 });
  const miss = applyPlay(before, { ...base, kind: "fieldgoal", result: "missed", yards: 47 });
  const kickoff = applyPlay(made.after, { ...base, kind: "kickoff", result: "touchback" });
  const pat = applyPlay({ ...before, phase: "try" }, { ...base, kind: "pat", result: "good" });
  const punt = applyPlay(before, { ...base, kind: "punt", result: "faircatch", measurePunt: true, fairCatchSpot: 18 });
  const block = applyPlay(before, { ...base, kind: "punt", result: "blocked" });
  const game = [made, miss, kickoff, pat, punt, block, { ...miss, countsStats: false }];
  const [player] = kickingBox(game, "home");
  assert.equal(player?.fg, 1);
  assert.equal(player?.fgAtt, 2);
  assert.equal(player?.longest, 42);
  assert.equal(player?.pat, 1);
  assert.equal(player?.inside20, 1);
  assert.equal(player?.puntYards, 57);
  assert.equal(player?.touchbacks, 1);
  assert.equal(player?.group.length, 5);
  assert.equal(kickingBox(game, "away").length, 0);
  const csv = buildPlayerCsv(game, [], { short: "ABC", opponentShort: "XYZ" }, "en");
  assert.match(csv, /"FG made","FG attempts","Longest FG"/);
  const row = csvRow(csv);
  assert.deepEqual(["FG made", "FG attempts", "Longest FG", "PAT made", "PAT attempts", "Punts", "Punt yards",
    "Inside 20", "Kickoffs", "Kickoff touchbacks", "Muffs", "Lost muffs", "Kick recoveries"].map((key) => row[key]),
    ["1", "2", "42", "1", "1", "1", "57", "1", "1", "1", "0", "0", "0"]);
});

test("comparison drilldowns retain penalty first downs and split a play credited twice", () => {
  const first = applyPlay(initialState(), { ...blankInput(), kind: "pass", yards: 15, penalties: [{
    name: "Roughing", timing: "live", spot: "end", status: "accepted", mode: "first", team: "away",
    keepStats: true, halfDistance: false, safety: false, yards: 15, foulSpot: 25,
  }] });
  const next = applyPlay(first.after, {
    ...blankInput(), kind: "penalty", penaltyMode: "first", penaltyTeam: "away", yards: 10,
  });
  const groups = comparisonPlays([first, next, pending], "home");
  assert.deepEqual(groups.firstDowns, [first, next]);
  assert.deepEqual(groups.passingFirstDowns, [first]);
  assert.deepEqual(groups.rushingFirstDowns, []);
  assert.deepEqual(groups.penaltyFirstDowns, [first, next]);
  assert.deepEqual(groups.yards, [first]);
  assert.equal(teamStats([first, next], "home").firstDowns, 3);
});

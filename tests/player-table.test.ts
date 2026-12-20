import test from "node:test";
import assert from "node:assert/strict";
import { applyPlay, blankInput, makeDemo, initialState } from "../shared/game";
import { defenseBox, offenseBox } from "../shared/analysis";
import { defenseTable, nextSort, offenseTable } from "../shared/player-table";
import { sampleRoster } from "../shared/sample-roster";

test("player columns sort in three states without reordering inputs or treating no attempt as zero", () => {
  const box = offenseBox(makeDemo(), sampleRoster(), "home");
  const original = box.map((p) => p.number);
  const descending = nextSort(null, "Rush Yds");
  const ascending = nextSort(descending, "Rush Yds");
  const reset = nextSort(ascending, "Rush Yds");
  assert.equal(ascending?.direction, "ascending");
  assert.equal(reset, null);
  const ranked = offenseTable(box, descending, "de");
  assert.equal(ranked.rows[0]?.player.number, "22");
  assert.equal(ranked.rows[1]?.player.number, "12");
  assert.equal(offenseTable(box, ascending, "en").rows[0]?.player.number, "12");
  assert.deepEqual(offenseTable(box, reset, "de").rows.map(r => r.player.number), original);
  assert.deepEqual(box.map(p => p.number), original);
  assert.ok(!ranked.columns.some((col) => /sack/i.test(col.label)));
  assert.equal(nextSort(ascending, "Spieler")?.direction, "ascending");
});

test("defense table combines assists, split yardage and defended passes with local number formats", () => {
  const plays = [
    applyPlay(initialState(), { ...blankInput(), kind: "sack", yards: -9, tackler: "44", assist: "9" }),
    applyPlay(initialState(), { ...blankInput(), kind: "pass", result: "interception", interceptor: "9", breakup: "44" }),
    applyPlay(initialState(), { ...blankInput(), kind: "pass", result: "incomplete", breakup: "44" }),
  ];
  const box = defenseBox(plays, [], "away");
  const de = defenseTable(box, nextSort(null, "PD"), "de");
  const en = defenseTable(box, nextSort(null, "PD"), "en");
  assert.equal(de.rows[0]?.player.number, "44");
  const value = (data: typeof de, id: string) => data.rows[0]?.cells[data.columns.findIndex((c) => c.label === id) - 1];
  assert.equal(value(de, "Tot"), "1");
  assert.equal(value(de, "PD"), "2");
  assert.equal(value(de, "Sack/Yds"), "0,5 / 5");
  assert.equal(value(en, "TFL/Yds"), "0.5 / 5");
});

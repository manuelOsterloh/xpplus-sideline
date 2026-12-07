import assert from "node:assert/strict";
import test from "node:test";
import { preferredLanguage, translate } from "../shared/i18n";
import { buildGameCsv } from "../shared/export-csv";
import { makeDemo } from "../shared/game";

test("a saved language overrides browser preferences, regional locales and unsupported languages", () => {
  assert.equal(preferredLanguage("en", ["de-CH"]), "en");
  assert.equal(preferredLanguage(null, ["fr-CA", "EN-GB", "de"]), "en");
  assert.equal(preferredLanguage("unsupported", ["de-AT", "en-US"]), "de");
  assert.equal(preferredLanguage(null, ["fr"]), "de");
});

test("a lateral receiver and a kick receiving team have distinct labels", () => {
  assert.equal(translate("en", "Empfänger"), "Receiver");
  assert.equal(translate("en", "Empfangendes Team"), "Receiving team");
});

test("switching languages keeps interpolation values literal", () => {
  const params = { player: "#8 $& {player}" };
  for (const locale of ["de", "en"] as const) {
    assert.equal(translate(locale, "{player}", params), params.player);
    assert.equal(translate(locale, "{missing}", {}), "{missing}");
  }
});

test("CSV changes language without changing notes, play tags or signed yardage", () => {
  const play = {
    ...makeDemo()[0]!,
    yards: -3,
    formation: "Rechts",
    direction: "Rechts",
    note: '=My "call"',
  };
  const club = { short: "DUS", opponentShort: "CGN" };
  const en = buildGameCsv([play], club, "en");
  const de = buildGameCsv([play], club, "de");
  assert.match(en, /^Quarter,Clock,Team,/);
  assert.match(de, /^Quarter,Uhr,Team,/);
  assert.ok(en.includes('"Rechts","Right"'));
  assert.ok(de.includes('"Rechts","Rechts"'));
  for (const csv of [en, de]) {
    assert.ok(csv.includes('"-3"'));
    assert.ok(csv.includes(`"'=My ""call"""`));
  }
  assert.equal(play.direction, "Rechts");
});

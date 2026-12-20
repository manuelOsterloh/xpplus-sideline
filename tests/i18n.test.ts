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

test("unplayed season entries localize the draft label independently of import errors", () => {
  assert.equal(translate("en", "Entwurf"), "Draft");
  assert.equal(translate("de", "Entwurf"), "Entwurf");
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

test("unset legacy formation is blank in bilingual CSV while a coach's own label is unchanged", () => {
  const prior = { ...makeDemo()[0]!, formation: "Nicht erfasst", concept: "Rechts" };
  const en = buildGameCsv([prior], { short: "ABC", opponentShort: "DEF" }, "en");
  assert.doesNotMatch(en, /Nicht erfasst/);
  assert.match(en, /"Rechts"/);
});

test("English catalogues have unique keys and both locales preserve interpolation names", async () => {
  const { appMessages } = await import("../shared/messages-app");
  const { componentMessages } = await import("../shared/messages-components");
  const { domainMessages } = await import("../shared/messages-domain");
  const { profileMessages } = await import("../shared/messages-profiles");
  const { deOverrides } = await import("../shared/messages-de");
  const tokens = (phrase: string) => [...phrase.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
  const seen = new Set<string>();
  for (const catalogue of [appMessages, componentMessages, domainMessages, profileMessages, deOverrides]) {
    const locale = catalogue === deOverrides ? "de" : "en";
    for (const [source, translated] of Object.entries(catalogue)) {
      if (locale === "en") {
        assert.ok(!seen.has(source), "Duplicate English key: " + source);
        seen.add(source);
      }
      assert.ok(translated.trim(), source);
      assert.deepEqual(tokens(source), tokens(translated), source);
      assert.equal(translate(locale, source), translated);
    }
  }
});

test("nested review errors use the entire catalogue, preserving the original play number", () => {
  const message = "Ein Sack erfordert Yardverlust. An der Line einen Lauf erfassen.";
  const review = "Review bei Play 4: " + message;
  assert.equal(translate("de", review), review);
  assert.equal(translate("en", review), "Review at play 4: A sack requires lost yards. At the line, record a run.");
  assert.equal(translate("en", "Review bei Play 5: constructor"), "Review at play 5: constructor");
});

test("every fixed validation error in components, game logic and storage has English copy", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  const { join } = await import("node:path");
  const missing: string[] = [];
  for (const base of ["shared", "app"]) {
    for (const file of readdirSync(base, { recursive: true, encoding: "utf8" })) {
      if (!/\.(ts|vue)$/.test(file)) continue;
      const source = readFileSync(join(base, file), "utf8");
      for (const match of source.matchAll(/\bnew Error\(\s*(["'])([^"'\n]+)\1\s*,?\s*\)/g)) {
        const message = match[2]!;
        if (translate("en", message) === message) missing.push(file + " · " + message);
      }
    }
  }
  assert.deepEqual(missing, []);
});

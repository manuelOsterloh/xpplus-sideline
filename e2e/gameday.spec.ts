import { setTimeout as pause } from "node:timers/promises";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { teamStats } from "../shared/game";
import type { GameSnapshot } from "../shared/storage";
import { button, expect, navigate, openGame, stored, test } from "./fixtures";

// Runs the same four-quarter script with either four or ten snaps per drive.
// All game input is through the tablet controls, including time and kick spots.
// Optional endurance run. Let the browser and worker idle between real inputs
// and close the only game tab for the entire intermission. Never mock time here.
const endurance = process.env.MIDFIELD_GAME_SOAK === "1";
const extended = endurance || process.env.MIDFIELD_LONG_GAME === "1";
const minutes = extended ? 12 : 8;
const secondsPerPlay = extended ? 18 : 30;
const gains = extended ? [4, 7, 2, 8, 4, 0, 9, 5, 4] : [4, 7, 2];
const snapsPerQuarter = (gains.length + 1) * 4;

async function start(page: Page) {
  await navigate(page, "Spiel");
  await page.locator(".launch-new").tap();
  for (const [i, field] of ["Test United", "TST", "2026"].entries())
    await page.locator(".new-fields input").nth(i).fill(field);
  await page.locator(".new-fields select").selectOption({ label: minutes + " min" });
  await page.locator(".new-game-form fieldset button").last().tap();
  await page.locator(".match-actions button").last().tap();
  await expect(page.locator(".capture-panel")).toBeVisible();
}

async function elapsed(page: Page, seconds = secondsPerPlay) {
  await page.locator(".credits-button").tap();
  await page.locator(".play-details input").first().fill(String(seconds));
  await page.locator(".finish-details").tap();
}

async function save(page: Page) {
  const button = page.locator(".save-play-action");
  await expect(button).toBeEnabled();
  await button.tap();
  await expect(page.locator(".storage-alert")).toHaveCount(0);
  if (endurance) await pause(52_000);
}

async function kickoff(page: Page) {
  await button(page, "Touchback").tap();
  await elapsed(page, 0);
  await save(page);
}

async function touchdown(page: Page, overtime = false) {
  await button(page, "Touchdown").tap();
  await page.locator(".try-results button").first().tap();
  if (!overtime) await elapsed(page);
  await save(page);
}

async function drive(page: Page, score: boolean) {
  for (const [i, yards] of gains.entries()) {
    if (i % 2) await page.locator(".play-type-grid button").nth(1).tap();
    if (yards === 0) await button(page, "Unvollständig").tap();
    else await page.locator(".yard-controls input").fill(String(yards));
    await elapsed(page);
    await save(page);
  }
  if (score) {
    await touchdown(page);
    await kickoff(page);
  } else {
    await page.locator(".more-kinds").tap();
    await page.locator(".play-type-grid").getByRole("button", { name: /Punt/ }).tap();
    await button(page, "Touchback").tap();
    await elapsed(page);
    await save(page);
  }
}

async function download(page: Page) {
  const download = page.waitForEvent("download");
  await button(page, "JSON sichern").tap();
  return JSON.parse(await readFile(await (await download).path(), "utf8")) as GameSnapshot;
}

test("a full offline game runs through Q1–Q4, halftime reload, three OTs, export and final standings", async ({
  page, preview, context,
}) => {
  test.setTimeout(endurance ? 4 * 60 * 60_000 : extended ? 600_000 : 300_000);
  page.setDefaultTimeout(10_000);
  await openGame(page);
  await expect(page.locator(".app-shell")).toHaveAttribute("data-offline-phase", "Vollständig");
  await start(page);
  await preview.stop();
  let active = page;
  for (let quarter = 1; quarter <= 4; quarter++) {
    await test.step("Q" + quarter, async () => {
      if (extended) console.log(new Date().toISOString(), "Starting Q" + quarter);
      if (quarter > 1) await button(active, "Q" + quarter + " starten").tap();
      if (quarter === 1 || quarter === 3) {
        const ready = await stored(active);
        expect(ready.override).toMatchObject({
          quarter, clock: minutes * 60, phase: "kickoff", possession: quarter === 1 ? "away" : "home",
        });
        await kickoff(active);
      }
      for (let i = 0; i < 4; i++) await drive(active, i < 2);
      await expect(active.locator(".game-break")).toBeVisible();
      const saved = await stored(active);
      const events = saved.plays.filter((p) => p.before.quarter === quarter);
      const periods = events.filter((p) => p.before.phase === "scrimmage");
      expect(periods).toHaveLength(snapsPerQuarter);
      expect(periods.reduce((sum, p) => sum + p.elapsed, 0)).toBe(minutes * 60);
      expect(periods.at(-1)?.after).toMatchObject({ quarter, clock: 0, home: 7 * quarter, away: 7 * quarter });
      expect(events.filter((p) => p.kind === "punt")).toHaveLength(2);
      if (endurance) console.log(new Date().toISOString(), "Q" + quarter, "confirmed", saved.plays.length, "events");
      if (quarter === 2) {
        const copy = await download(active);
        expect(copy.plays).toEqual(saved.plays);
        await active.close();
        if (endurance) await pause(15 * 60_000);
        active = await context.newPage();
        active.setDefaultTimeout(10_000);
        await active.goto("/#live");
        await expect(active.locator(".game-break")).toBeVisible();
        expect((await stored(active)).plays).toEqual(copy.plays);
      }
    });
  }
  const regulation = (await stored(active)).plays;
  for (const team of ["home", "away"] as const) {
    const stats = teamStats(regulation, team);
    expect(stats.possession).toBe(2 * minutes * 60);
    expect(stats.timeRecorded).toBe(stats.timePlays);
    expect(stats.punts).toBe(4);
  }
  if (extended) console.log("Regulation complete with " + regulation.length + " events");
  await button(active, "OT starten").tap();
  for (const [round, points] of [[1, 35], [2, 43]] as const) {
    await touchdown(active, true);
    await touchdown(active, true);
    const played = (await stored(active)).plays;
    expect(played.at(-1)).toMatchObject({
      kind: round === 1 ? "pat" : "two", result: "good",
      after: { clock: 0, home: points, away: points, overtime: { round: round + 1, series: 1 } },
    });
  }
  const results = active.locator(".result-options button");
  await results.first().tap();
  await save(active);
  await results.nth(1).tap();
  await save(active);
  await expect(active.locator(".game-break h2")).toHaveText("Spiel beendet");
  const final = await download(active);
  expect(final.plays.length).toBe(regulation.length + 10);
  expect(final.plays.at(-1)?.after).toMatchObject({ ended: true, home: 45, away: 43, quarter: 7 });
  expect(new Set(final.plays.map((p) => p.id)).size).toBe(final.plays.length);
  for (const team of ["home", "away"] as const)
    expect(teamStats(final.plays, team).possession).toBe(2 * minutes * 60);
  await button(active, "Spielbericht").tap();
  await expect(active.locator(".report-preview .score-table tbody td:last-child")).toHaveText(["45", "43"]);
  await active.keyboard.press("Escape");
  await navigate(active, "Saison");
  await expect(active.locator(".season-summary strong")).toHaveText(["1", "1", "1 – 0", "45 : 43"]);
  await active.reload();
  await expect(active.locator(".current-game")).toContainText("Test United");
  expect((await stored(active)).plays).toEqual(final.plays);
});

import { STORAGE_KEY } from "../shared/storage";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { button, expect, navigate, noHorizontalScroll, openGame, startGame, stored, test } from "./fixtures";

test.beforeEach(async ({ page }) => openGame(page));

test("run and pass need no scroll on a 1024 × 768 tablet", async ({ page }) => {
  for (const language of ["de", "en"]) {
    await page.locator(".language-switch").selectOption(language);
    for (const kind of [0, 1]) {
      await page.locator(".play-type-grid button").nth(kind).tap();
      await page.locator(".direction button").first().tap();
      await page.locator(".quick-yards button").nth(1).tap();
      await expect(page.locator(".result-options button").first()).toBeInViewport({ ratio: 1 });
      const results = (await page.locator(".result-options").boundingBox())!;
      const bar = (await page.locator(".play-action-bar").boundingBox())!;
      expect(results.y + results.height).toBeLessThanOrEqual(bar.y);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      await expect(page.locator(".save-play-action")).toBeEnabled();
      await expect(page.locator(".call-picker").first()).toBeVisible();
    }
  }
});

test("landscape browser bars, portrait and split views keep outcomes above the save bar", async ({ page }) => {
  for (const language of ["de", "en"]) {
    await page.locator(".language-switch").selectOption(language);
    for (const [width, height] of [[960, 600], [1024, 590], [860, 720], [768, 1024], [600, 900]] as const) {
      await page.setViewportSize({ width, height });
      const situation = page.locator(".fieldline-context-row");
      await expect(situation.locator(".fieldline-drive")).toBeVisible();
      expect((await situation.boundingBox())!.height).toBeLessThan(56);
      for (const kind of [0, 1]) {
        await page.locator(".play-type-grid button").nth(kind).tap();
        await noHorizontalScroll(page);
        const metrics = await page.evaluate(() => {
          const bar = document.querySelector(".play-action-bar")!.getBoundingClientRect();
          const outcomes = document.querySelector(".result-options")!.getBoundingClientRect();
          const unreachable = [...document.querySelectorAll(
            ".topbar .language-switch, .result-options button, .fieldline-entry button, .capture-heading button, .fieldline-context-row button",
          )].filter((el) => {
            const rect = el.getBoundingClientRect();
            if (!rect.width) return false;
            const target = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
            return rect.width < 43.9 || rect.height < 43.9 || !el.contains(target);
          });
          return { scroll: scrollY, overlaps: bar.top < outcomes.bottom, unreachable: unreachable.map(el => el.textContent) };
        });
        expect(metrics, [language, width, height, kind].join(" · ")).toEqual({ scroll: 0, overlaps: false, unreachable: [] });
      }
    }
  }
});

test("filtering never moves the jersey keypad under the operator's finger", async ({ page }) => {
  for (const [width, height] of [[768, 1024], [390, 844], [320, 730]] as const) {
    await page.setViewportSize({ width, height });
    await page.locator(".player-more").first().tap();
    const pad = page.locator(".jersey-pad");
    const digit = pad.getByRole("button", { name: "9", exact: true });
    const before = await digit.boundingBox();
    await digit.tap();
    await expect(digit).toBeVisible();
    expect(await digit.boundingBox()).toEqual(before);
    await digit.tap();
    await expect(pad.locator(".use-number")).toContainText("#99");
    expect(await digit.boundingBox()).toEqual(before);
    await page.keyboard.press("Escape");
    await expect(pad).toHaveCount(0);
    await noHorizontalScroll(page);
  }
});

test("defense, air yards and time remain editable after reloading the draft", async ({ page }) => {
  await page.locator(".fl-possession").tap();
  await page.locator("#inline-situation .choice-row").last().getByRole("button", { name: "CGN" }).tap();
  await page.locator("#inline-situation .dismiss").tap();
  await page.locator(".play-type-grid button").nth(1).tap();
  await page.locator(".direction button").nth(2).tap();
  await page.locator(".quick-yards button").nth(1).tap();
  await page.locator(".call-picker .call-category button").first().tap();
  await page.locator(".opponent-defense > button").tap();
  await page.locator(".opponent-defense dialog .call-category button").nth(1).tap();
  await page.keyboard.press("Escape");
  await page.locator(".credits-button").tap();
  const details = page.locator(".play-details");
  await details.locator("input").first().fill("12");
  await details.locator("input").nth(1).fill("3");
  for (const [index, player] of ["54", "12", "22"].entries()) {
    await details.locator("select").nth(index).selectOption(player);
  }
  await page.locator(".finish-details").tap();
  await page.locator(".bar-note input").fill("Coverage");
  await page.reload();
  await expect(page.locator(".bar-note input")).toHaveValue("Coverage");
  await page.locator(".save-play-action").tap();
  const play = (await stored(page)).plays.at(-1)!;
  expect(play).toMatchObject({
    before: { possession: "away" }, airYards: 3, yards: 5, direction: "Rechts",
    tackler: "54", assist: "12", hurry: "22", elapsed: 12,
  });
  expect(play.personnel).toBeTruthy();
  expect(play.alignment).toBeTruthy();
  await navigate(page, "Analyse");
  await page.locator(".report-side").getByRole("button", { name: "Defense" }).tap();
  await page.locator(".report-tabs").getByRole("button", { name: "Spieler" }).tap();
  await page.locator(".defense-credits button").filter({ hasText: "#54 " }).tap();
  await page.locator("dialog .review-play").first().tap();
  await page.locator(".review-details summary").tap();
  await page.locator(".review-details .play-details input").last().fill("Korrigiert");
  await page.locator(".review-details .play-details select").first().selectOption("12");
  await page.locator(".review-dialog > label input").fill("Nummer");
  await page.locator(".review-actions button").last().tap();
  await expect(page.locator(".review-dialog")).toHaveCount(0);
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    id: play.id, note: "Korrigiert", tackler: "12", assist: "", airYards: 3,
  });
});

test("play calls drill down to matching plays and the player CSV covers both teams", async ({ page }) => {
  await navigate(page, "Analyse");
  await button(page, "Playcalls").tap();
  await page.locator(".report-filters select").nth(1).selectOption("Shotgun");
  const count = Number(await page.locator(".report-table tbody td").first().innerText());
  expect(count).toBeGreaterThan(0);
  await page.locator(".report-table tbody button").first().tap();
  await expect(page.locator("dialog .log-list li")).toHaveCount(count);
  await page.keyboard.press("Escape");
  await page.locator(".report-tabs").getByRole("button", { name: "Spieler" }).tap();
  await expect(page.locator(".player-box")).not.toContainText(/Sacks/i);
  const event = page.waitForEvent("download");
  await button(page, "Spielerstatistik als CSV").tap();
  const csv = await readFile(await (await event).path(), "utf8");
  expect(csv).toContain("Max Weber");
  expect(csv).toContain("Noah Hartmann");
  await page.locator(".language-switch").selectOption("en");
  await expect(button(page, "Players")).toHaveAttribute("aria-pressed", "true");
  for (const [width, height] of [[768, 1024], [320, 730]] as const) {
    await page.setViewportSize({ width, height });
    for (const tab of await page.locator(".report-tabs button").all()) {
      await tab.tap();
      await noHorizontalScroll(page);
    }
  }
});

test("a completed overtime match is archived with its own scores, events and CSV", async ({ page }) => {
  await startGame(page, "Team One", "ONE", "2025");
  expect((await stored(page)).override).toMatchObject({ clock: 720, possession: "away" });
  const result = page.locator(".result-options");
  const save = page.locator(".save-play-action");
  await result.getByRole("button", { name: "Touchback" }).tap();
  await save.tap();
  await expect(page.locator(".fieldline-drive")).toContainText("Drive 1");
  await page.locator(".game-controls").tap();
  await page.locator(".controls .choice-row button").first().tap();
  await page.locator("#inline-situation .dismiss").tap();
  await page.locator(".quick-yards button").nth(1).tap();
  await page.locator(".bar-note input").fill("Archive proof");
  await save.tap();
  await page.locator(".fl-clock").tap();
  for (const [name, value] of [["Quarter", "4"], ["Spieluhr", "00:00"]] as const) {
    const input = page.locator("#inline-situation").getByLabel(name, { exact: true });
    await input.fill(value);
    await input.press("Enter");
  }
  await page.locator("#inline-situation .dismiss").tap();
  await button(page, "OT starten").tap();
  for (const pick of [0, 1]) {
    await result.getByRole("button", { name: "Touchdown" }).tap();
    await page.locator(".try-results button").nth(pick).tap();
    await save.tap();
  }
  expect((await stored(page)).plays.at(-1)?.after).toMatchObject({ ended: true, home: 7, away: 6 });
  await button(page, "Spielbericht").tap();
  const report = page.locator(".report-preview .match-sheet");
  await expect(report.locator(".score-table tbody td:last-child")).toHaveText(["7", "6"]);
  await expect(report).toContainText("Endstand");
  await expect(report).not.toContainText("Archive proof");
  await page.keyboard.press("Escape");
  await navigate(page, "Saison");
  await expect(page.locator(".season-summary strong")).toHaveText(["1", "1", "1 – 0", "7 : 6"]);
  await expect(page.locator(".current-game")).toContainText("Team One");
  await button(page, "Teamvergleich").tap();
  await expect(page.locator(".season-comparison tbody tr").first().locator("td")).toHaveText(["7,0", "6,0"]);
  const seasonDownload = page.waitForEvent("download");
  await button(page, "Saison als CSV").tap();
  const seasonFile = await seasonDownload;
  expect(seasonFile.suggestedFilename()).toBe("midfield-2025-season.csv");
  const seasonCsv = await readFile(await seasonFile.path(), "utf8");
  expect(seasonCsv.split("\r\n")).toHaveLength(3);
  expect(seasonCsv).toContain('"Team One","7","6","1"');
  await startGame(page, "New opponent", "DIFF", "2026");
  const next = await stored(page);
  expect(next.plays).toHaveLength(0);
  expect(next.archive).toHaveLength(1);
  expect(next.archive![0]!.game.club.opponentShort).toBe("ONE");
  await navigate(page, "Saison");
  await expect(page.locator(".season-summary strong")).toHaveText(["1", "0", "—", "—"]);
  await page.locator(".season-controls select").selectOption("2025");
  await expect(page.locator(".season-summary strong")).toHaveText(["1", "1", "1 – 0", "7 : 6"]);
  await page.locator(".season-game").tap();
  await expect(page.locator(".log-list li")).toHaveCount(7);
  await expect(page.locator(".log-list")).toContainText("OT1");
  await expect(page.locator(".review-play")).toHaveCount(0);
  await button(page, "Spielbericht").tap();
  await expect(report).toContainText("Team One");
  await expect(report).not.toContainText("DIFF");
  await expect(report.locator(".score-table tbody td:last-child")).toHaveText(["7", "6"]);
  await page.keyboard.press("Escape");
  await page.locator(".log-search input").fill("Archive proof");
  await expect(page.locator(".log-list li")).toHaveCount(1);
  const event = page.waitForEvent("download");
  await page.locator(".archive-actions").getByRole("button", { name: "Spiel als CSV", exact: true }).tap();
  const file = await event;
  const csv = await readFile(await file.path(), "utf8");
  expect(file.suggestedFilename()).toContain("2025-dus-one-");
  expect(csv).toContain("Archive proof");
  expect(csv).not.toContain("DIFF");
  expect((await stored(page)).club.opponentShort).toBe("DIFF");
});


test("play timer supports tap, hold and save while running, then respects manual clock entry", async ({ page }) => {
  const timer = page.locator(".time-play");
  const save = page.locator(".save-play-action");
  await page.clock.install();
  await timer.tap();
  await expect(timer).toHaveAttribute("aria-pressed", "true");
  await page.clock.fastForward(2_000);
  await timer.tap();
  await expect(timer).toHaveAttribute("aria-pressed", "false");
  await save.tap();
  const first = (await stored(page)).plays.at(-1)!;
  expect(first.elapsed).toBeGreaterThanOrEqual(2);
  expect(first.timeEstimated).toBe(true);
  expect(first.after.clock).toBe(first.before.clock - first.elapsed);

  const box = (await timer.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.clock.fastForward(3_000);
  await page.mouse.up();
  await expect(timer).toHaveAttribute("aria-pressed", "false");
  await expect(timer).not.toContainText("0 s");
  await timer.tap();
  await page.clock.fastForward(4_000);
  await save.tap();
  const second = (await stored(page)).plays.at(-1)!;
  expect(second.elapsed).toBeGreaterThanOrEqual(4);
  expect(second.timeEstimated).toBe(true);

  await page.locator(".fl-clock").tap();
  const clock = page.locator("#inline-situation input[aria-label=Spieluhr]");
  await clock.fill("412");
  await clock.press("Enter");
  await expect(clock).toHaveValue("04:12");
  await page.locator("#inline-situation form input").fill("402");
  await button(page, "Zeit setzen").tap();
  await expect(timer).toContainText("10 s");
  await save.tap();
  const third = (await stored(page)).plays.at(-1)!;
  expect(third).toMatchObject({ elapsed: 10, timeEstimated: false, after: { clock: 242 } });
});

test("the top field and manual spot controls agree before confirming a pending play", async ({ page }) => {
  await page.locator(".yard-mode button").last().tap();
  await page.locator(".save-play-action").tap();
  await expect(page.locator(".confirm-yardage")).toBeVisible();
  const original = (await stored(page)).plays.at(-1)!;
  const field = page.locator(".field-position-slider");
  const slider = page.locator(".confirm-yardage .spot-slider input");
  await field.fill(String(original.before.ball + 1));
  await expect(page.locator(".projection strong")).toContainText("+1");
  await expect(slider).toHaveValue(String(original.before.ball + 1));
  await slider.fill(String(original.before.ball - 3));
  await expect(field).toHaveValue(String(original.before.ball - 3));
  expect((await stored(page)).plays.at(-1)).toEqual(original);
  await page.locator(".confirm-spot").tap();
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    id: original.id, yards: -3, autoYardsPending: false,
  });
});

test("reopening a paused season game restores its own call, note, yards and next down", async ({ page }) => {
  await startGame(page, "First guest", "ONE", "2026");
  const save = page.locator(".save-play-action");
  await page.locator(".result-options").getByRole("button", { name: "Touchback" }).tap();
  await save.tap();
  await page.locator(".play-type-grid button").nth(1).tap();
  await page.locator(".quick-yards button").nth(1).tap();
  await page.locator(".call-picker .call-category button").first().tap();
  await page.locator(".bar-note input").fill("First pass");
  const original = await stored(page);
  await startGame(page, "Second guest", "TWO", "2026");
  await expect(page.locator(".bar-note input")).toHaveValue("");
  await page.locator(".bar-note input").fill("Next kickoff");
  const next = await stored(page);
  await navigate(page, "Saison");
  await page.locator(".season-game").filter({ hasText: "First guest" }).tap();
  await page.locator(".resume-archive").tap();
  const confirm = page.locator(".resume-actions .primary");
  await expect(page.locator(".resume-summary")).toContainText("First guest");
  await page.keyboard.press("Escape");
  expect(await stored(page)).toEqual(next);
  await page.locator(".resume-archive").tap();
  await confirm.tap();
  await expect(page.locator(".bar-note input")).toHaveValue("First pass");
  await page.reload();
  await expect(page.locator(".bar-note input")).toHaveValue("First pass");
  await expect(page.locator(".yard-controls input")).toHaveValue("5");
  await expect(page.locator(".play-type-grid button").nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".call-picker .call-category button").first()).toHaveAttribute("aria-pressed", "true");
  const restored = await stored(page);
  expect(restored.gameId).toBe(original.gameId);
  expect(restored.plays).toEqual(original.plays);
  expect(restored.archive).toHaveLength(1);
  expect(restored.archive![0]!.game.draft?.input.note).toBe("Next kickoff");
  await save.tap();
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    note: "First pass", yards: 5, after: { possession: "home", down: 2, distance: 5 },
  });
});

test("demo training pauses a real game and the game tab resumes it after a cold start", async ({ page }) => {
  await startGame(page, "Away team", "AWY", "2026");
  const original = await stored(page);
  await page.locator(".bar-note input").fill("Before the kick");
  await page.locator(".settings-access").tap();
  await page.locator(".preference-tabs button").nth(1).tap();
  await button(page, "Demo laden").tap();
  await button(page, "Demo starten").tap();
  await expect(page.locator(".demo-pill")).toBeVisible();
  expect((await stored(page)).roster.length).toBeGreaterThan(0);
  await page.reload();
  await navigate(page, "Spiel");
  await page.locator(".resume-last").tap();
  await page.locator(".resume-actions .primary").tap();
  await expect(page.locator(".bar-note input")).toHaveValue("Before the kick");
  await expect(page.locator(".demo-pill")).toHaveCount(0);
  expect(await stored(page)).toEqual(original);
});

async function expireOnNextPlay(page: Page, quarter: number) {
  await page.locator(".fl-clock").tap();
  const clock = page.locator("#inline-situation");
  for (const [label, value] of [["Quarter", String(quarter)], ["Spieluhr", "00:04"]] as const) {
    const input = clock.getByLabel(label, { exact: true });
    await input.fill(value);
    await input.press("Enter");
  }
  await clock.locator("form input").fill("00:00");
  await clock.locator("form button").tap();
}

test("a fair catch on the last play of the half offers an optional untimed kick and a choice of Q3 kicker", async ({ page }) => {
  await startGame(page, "West", "WST", "2026");
  await button(page, "Touchback").tap();
  await page.locator(".save-play-action").tap();
  await expireOnNextPlay(page, 2);
  await page.locator(".more-kinds").tap();
  await page.locator(".play-type-grid").getByRole("button", { name: /Punt/ }).tap();
  await button(page, "Fair Catch").tap();
  const catchSpot = page.locator(".return-input input").first();
  await catchSpot.fill("50");
  await catchSpot.press("Enter");
  await page.locator(".save-play-action").tap();
  const halftime = page.locator(".game-break");
  const kick = halftime.getByRole("button", { name: /Fair Catch Kick · 60 Yds/ });
  await expect(kick).toBeVisible();
  expect((await stored(page)).plays.at(-1)?.after).toMatchObject({ quarter: 2, clock: 0, fairCatchLine: 50 });
  await kick.tap();
  await expect(page.locator(".play-type-grid button")).toHaveCount(1);
  await page.reload();
  await expect(page.locator(".fair-catch-kick")).toHaveAttribute("aria-pressed", "true");
  await page.locator(".fair-catch-kick").tap();
  await kick.tap();
  await page.locator(".save-play-action").tap();
  await expect(kick).toHaveCount(0);
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    fairCatchKick: true, yards: 60, result: "good", after: { home: 0, away: 3, clock: 0 },
  });
  const kickers = halftime.locator(".first-possession button");
  await expect(kickers.first()).toHaveAttribute("aria-pressed", "true");
  await kickers.last().tap();
  await button(page, "Q3 starten").tap();
  expect((await stored(page)).override).toMatchObject({ phase: "kickoff", quarter: 3, clock: 720, possession: "away" });
  await navigate(page, "Verlauf");
  await expect(page.locator("main")).toContainText("Fair Catch Kick");
});

test("a decisive TD at the end of regulation ends the match without a phantom PAT", async ({ page }) => {
  await startGame(page, "West", "WST", "2026");
  await button(page, "Touchback").tap();
  await page.locator(".save-play-action").tap();
  await expireOnNextPlay(page, 4);
  await button(page, "Touchdown").tap();
  await expect(page.locator(".conversion-dialog")).toHaveCount(0);
  await page.locator(".save-play-action").tap();
  await expect(page.locator(".game-break h2")).toHaveText("Spiel beendet");
  const played = (await stored(page)).plays;
  expect(played).toHaveLength(2);
  expect(played[1]?.after).toMatchObject({ quarter: 4, home: 6, away: 0, clock: 0, ended: true });
  await page.locator(".game-break").getByRole("button", { name: "Rückgängig" }).tap();
  await expect(page.locator(".capture-panel")).toBeVisible();
  expect((await stored(page)).plays).toHaveLength(1);
});

test("the call button reveals tags hidden behind the save bar, then restores the field", async ({ page }) => {
  const calls = page.locator("#own-call");
  const button = page.locator(".call-summary");
  await expect(calls).toBeAttached();
  await button.tap();
  const first = calls.locator(".call-category button").first();
  await expect(first).toBeInViewport({ ratio: 1 });
  const firstRect = await first.boundingBox();
  const barRect = await page.locator(".play-action-bar").boundingBox();
  expect(firstRect!.y + firstRect!.height).toBeLessThan(barRect!.y);
  await first.tap();
  const selection = await first.innerText();
  await calls.getByRole("button", { name: "Fertig", exact: true }).tap();
  await expect(calls).toHaveCount(0);
  await expect(button).toContainText(selection);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await button.tap();
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await expect(first).toBeInViewport({ ratio: 1 });
});

test("replay challenges preserve a timeout on a win and charge exactly one on a loss", async ({ page }) => {
  await startGame(page, "West", "WST", "2026");
  await button(page, "Touchback").tap();
  const save = page.locator(".save-play-action");
  await save.tap();
  const controls = page.locator(".game-controls");
  const challenges = page.locator(".challenge-teams button");
  await controls.tap();
  await challenges.first().tap();
  await expect(page.getByRole("dialog")).toContainText("Kickoff");
  await page.locator(".challenge-options button").first().tap();
  const review = page.locator(".review-dialog");
  await expect(review).toBeVisible();
  await review.locator(".review-details summary").tap();
  await review.locator(".review-details input[type=number]").first().fill("0");
  await review.locator("input[maxlength='200']").last().fill("Replay");
  await review.locator(".review-actions .primary").tap();
  await expect(review).toHaveCount(0);
  expect((await stored(page)).override?.timeouts).toMatchObject({ home: 3, away: 3 });
  await save.tap();
  await controls.tap();
  await expect(challenges.first()).toContainText("· 2");
  await challenges.first().tap();
  await page.locator(".challenge-options button").nth(1).tap();
  await page.reload();
  await expect(controls).toContainText("2 · 3");
  await navigate(page, "Verlauf");
  await button(page, "Challenges").tap();
  const rows = page.locator(".log-list li");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Verloren");
  await expect(rows.last()).toContainText("Gewonnen");
  await page.locator(".language-switch").selectOption("en");
  await expect(rows.first()).toContainText("Timeout charged");
  await button(page, "Timeouts").tap();
  await expect(rows).toHaveCount(1);
  await page.setViewportSize({ width: 320, height: 720 });
  await noHorizontalScroll(page);
});

test("incomplete possession time leads to the right snap and accepts a measured zero", async ({ page }) => {
  await startGame(page, "West", "WST", "2026");
  await button(page, "Touchback").tap();
  await page.locator(".save-play-action").tap();
  await navigate(page, "Analyse");
  const coverage = page.locator(".time-coverage");
  await expect(coverage).toContainText("0/1");
  await button(page, "Zeiten prüfen").tap();
  await expect(page.locator("dialog .log-list li")).toHaveCount(1);
  await page.locator("dialog .review-play").tap();
  const review = page.locator(".review-dialog");
  await review.locator(".review-details summary").tap();
  await review.locator(".review-details input[type=number]").first().fill("0");
  await review.locator("input[maxlength='200']").last().fill("No time elapsed");
  await review.locator(".review-actions .primary").tap();
  await expect(coverage).toContainText("1/1");
  await expect(button(page, "Zeiten prüfen")).toHaveCount(0);
  expect((await stored(page)).plays[0]).toMatchObject({ kind: "kickoff", elapsed: 0, elapsedRecorded: true });
});

test("onside recovery preserves the entered position for the receiving team and mirrors only a change of side", async ({ page }) => {
  await startGame(page, "West", "WST", "2026");
  await button(page, "Onside").tap();
  const panel = page.locator(".kick-panel");
  const point = panel.getByRole("spinbutton");
  await point.fill("46");
  await point.press("Enter");
  const halves = panel.locator(".ball-side button");
  await halves.last().tap();
  await panel.locator(".recover button").first().tap();
  await expect(point).toHaveValue("46");
  await expect(halves.last()).toHaveAttribute("aria-pressed", "true");
  await panel.locator(".recover button").last().tap();
  await expect(point).toHaveValue("46");
  await expect(halves.first()).toHaveAttribute("aria-pressed", "true");
  await page.locator(".save-play-action").tap();
  expect((await stored(page)).plays[0]).toMatchObject({ result: "onside", recoveryTeam: "away", after: { ball: 46 } });
});

test("live drive, quarter scoring and filtered drive detail share the same plays", async ({ page }) => {
  await page.locator(".fieldline-drive").tap();
  await expect(page.locator(".drive-total")).toContainText("17 Yards");
  await button(page, "Alle Drives").tap();
  const rows = page.locator(".drive-row");
  await expect(rows).toHaveCount(5);
  await expect(rows.first()).toContainText("17 Yds");
  await expect(rows.first()).toContainText("Läuft");
  await expect(rows.nth(1)).toContainText("3 Yds");
  await page.locator(".score-periods button").first().tap();
  const detail = page.getByRole("dialog");
  await expect(detail.locator(".log-list li")).toHaveCount(6);
  await page.keyboard.press("Escape");
  await page.locator(".team-filter button").last().tap();
  await expect(rows).toHaveCount(2);
  await rows.first().tap();
  await expect(detail.locator(".log-list li")).toHaveCount(4);
  await expect(detail.locator(".log-list li").first()).toContainText("Punt");
  await page.keyboard.press("Escape");
  await page.locator(".language-switch").selectOption("en");
  await page.locator(".team-filter button").first().tap();
  await expect(rows.first()).toContainText("In progress");
  for (const [width, height] of [[1024, 600], [768, 1024], [600, 900], [390, 844], [320, 690]] as const) {
    await page.setViewportSize({ width, height });
    await noHorizontalScroll(page);
    const periods = page.locator(".score-periods");
    await expect.poll(() => periods.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    const widthCheck = await page.locator(".drive-report button, .score-column").evaluateAll((buttons) =>
      buttons.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent));
    expect(widthCheck).toEqual([]);
  }
  await page.locator(".period-control select").selectOption("Q2");
  await expect(page.locator(".report-empty")).toBeVisible();
  await button(page, "Full game").tap();
  await expect(rows).toHaveCount(5);
});

test("review previews the impact of a spot change and rejects a conflicting possession before saving", async ({ page }) => {
  await navigate(page, "Verlauf");
  // The unedited demo need not have been written yet.
  const snapshot = () => page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);
  const original = await snapshot();
  await page.locator(".review-play").nth(1).tap();
  const review = page.locator("dialog.review-dialog");
  const save = review.locator(".review-actions .primary");
  await review.locator(":scope > label input").fill("Spot corrected");
  await expect(save).toBeDisabled();
  await review.getByRole("combobox", { name: "Ergebnis", exact: true }).selectOption("interception");
  await expect(review.locator(".review-actions [role=alert]")).toContainText("Ballbesitz vor Play 30");
  await expect(save).toBeDisabled();
  expect(await snapshot()).toBe(original);
  await review.getByRole("combobox", { name: "Ergebnis", exact: true }).selectOption("normal");
  await review.locator(".ruling-grid input[type=number]").first().fill("15");
  const impact = review.locator(".review-impact");
  await expect(impact).toContainText("Neu berechnet · 1 Spielzug");
  await expect(impact).toContainText("OPP 45");
  await expect(save).toBeEnabled();
  expect(await snapshot()).toBe(original);
  await save.tap();
  await expect(review).toHaveCount(0);
  const updated = await stored(page);
  expect(updated.revisions.at(-1)?.after).toHaveLength(2);
  expect(updated.plays.at(-1)?.after.ball).toBe(55);
});

test("native pickers respect touch height and leave space for the analysis icon", async ({ page }) => {
  for (const [width, height] of [[1024, 768], [768, 1024], [320, 640]] as const) {
    await page.setViewportSize({ width, height });
    for (const view of ["dashboard", "season"]) {
      await page.goto("/#" + view);
      const menu = page.locator(view === "dashboard" ? ".period-control" : ".season-controls");
      await expect(menu.locator("select")).toBeVisible();
      const bounds = await menu.locator("select").evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const styles = getComputedStyle(el);
        const icon = el.parentElement?.querySelector("svg")?.getBoundingClientRect();
        return {
          height: rect.height, padding: parseFloat(styles.paddingRight),
          room: icon ? rect.left + parseFloat(styles.paddingLeft) - icon.right : 100,
        };
      });
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.padding).toBeGreaterThanOrEqual(28);
      expect(bounds.room).toBeGreaterThan(2);
      await noHorizontalScroll(page);
    }
    const picker = page.locator(".language-switch");
    expect((await picker.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await picker.selectOption("en");
    await expect(picker).toHaveAccessibleName("Language");
    await picker.selectOption("de");
  }
});

test("two offline tablets transfer one paused game without replacing the receiving draft or archive", async ({
  page, browser, preview,
}) => {
  const device = await browser.newContext({
    hasTouch: true, locale: "de-DE", baseURL: preview.url, viewport: { width: 1024, height: 768 },
  });
  const receiver = await device.newPage();
  const errors: Error[] = [];
  receiver.on("pageerror", e => errors.push(e));
  try {
    await openGame(receiver);
    await startGame(receiver, "Current side", "CUR", "2026");
    await receiver.locator(".result-options").getByRole("button", { name: "Touchback" }).tap();
    await receiver.locator(".save-play-action").tap();
    await receiver.locator(".bar-note input").fill("Keep my draft");
    const target = await stored(receiver);
    await startGame(page, "Visiting Bears", "BEA", "2025");
    await page.locator(".result-options").getByRole("button", { name: "Touchback" }).tap();
    await page.locator(".save-play-action").tap();
    await page.locator(".bar-note input").fill("Visiting team's next play");
    const original = await stored(page);
    await startGame(page, "Other opponent", "OTR", "2026");
    for (const tablet of [page, receiver]) {
      await expect(tablet.locator(".app-shell")).toHaveAttribute("data-offline-phase", "Vollständig");
      await navigate(tablet, "Saison");
    }
    await preview.stop();
    await page.locator(".season-controls select").selectOption("2025");
    await page.locator(".season-game").first().tap();
    await button(page, "Übertragen").tap();
    const download = page.waitForEvent("download");
    await button(page, "Spiel-JSON").tap();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^midfield-game-/);
    const buffer = await readFile(await file.path());
    const data = JSON.parse(buffer.toString());
    expect(data.gameId).toBe(original.gameId);
    expect(data.archive).toEqual([]);
    expect(data.draft.input.note).toBe("Visiting team's next play");
    expect(data.profiles.invites).toEqual([]);
    await button(receiver, "Übertragen").tap();
    const panel = receiver.locator(".game-transfer");
    const upload = panel.locator("input[type=file]");
    await upload.setInputFiles({ name: file.suggestedFilename(), mimeType: "application/json", buffer });
    const match = panel.locator(".match-choices button");
    await expect(match).toContainText("Visiting Bears");
    expect(await stored(receiver)).toEqual(target);
    await match.tap();
    await expect(match).toHaveAttribute("aria-pressed", "true");
    await button(receiver, "1 hinzufügen").tap();
    await expect(receiver.locator(".archive-match")).toContainText("Visiting Bears");
    const merged = await stored(receiver);
    expect({ ...merged, archive: [] }).toEqual(target);
    expect(merged.archive?.[0]?.game.draft?.input.note).toBe("Visiting team's next play");
    await receiver.locator(".language-switch").selectOption("en");
    await button(receiver, "Transfer").tap();
    await upload.setInputFiles({ name: file.suggestedFilename(), mimeType: "application/json", buffer });
    await expect(match).toBeDisabled();
    await expect(panel).toContainText("All games are already on this tablet.");
    await receiver.setViewportSize({ width: 320, height: 640 });
    await noHorizontalScroll(receiver);
    await expect(match).toBeInViewport();
    await receiver.keyboard.press("Escape");
    await receiver.setViewportSize({ width: 1024, height: 768 });
    await receiver.reload();
    await navigate(receiver, "Log play");
    await expect(receiver.locator(".bar-note input")).toHaveValue("Keep my draft");
    expect(await stored(receiver)).toEqual(merged);
    expect(errors).toEqual([]);
  } finally {
    await device.close();
  }
});

test("rapid undo is one action and redo recovers the very next draft and its original event", async ({ page }) => {
  const note = page.locator(".bar-note input");
  await note.fill("Run 5");
  await page.locator(".quick-yards button").nth(1).tap();
  await page.locator(".save-play-action").tap();
  const original = await stored(page);
  await page.locator(".play-type-grid button").nth(1).tap();
  await note.fill("Next passing play");
  await button(page, "Rückgängig").evaluate((el) => {
    for (let i = 0; i < 3; i++) (el as HTMLButtonElement).click();
  });
  await expect(note).toHaveValue("Run 5");
  expect((await stored(page)).plays).toHaveLength(original.plays.length - 1);
  await expect(button(page, "Wiederholen")).toBeEnabled();
  for (const [width, height] of [[320, 640], [800, 600], [1024, 768]] as const) {
    await page.setViewportSize({ width, height });
    await noHorizontalScroll(page);
    const redo = button(page, "Wiederholen");
    await expect(redo).toBeInViewport({ ratio: 1 });
    expect((await redo.boundingBox())!.width).toBeGreaterThanOrEqual(44);
  }
  await button(page, "Wiederholen").tap();
  await expect(note).toHaveValue("Next passing play");
  await expect(page.locator(".play-type-grid button").nth(1)).toHaveAttribute("aria-pressed", "true");
  expect(await stored(page)).toEqual(original);
  await page.reload();
  await expect(note).toHaveValue("Next passing play");
  await expect(button(page, "Wiederholen")).toHaveCount(0);
});

test("redo cannot overwrite edits to the recovered play without confirmation", async ({ page }) => {
  const note = page.locator(".bar-note input");
  await note.fill("Before undo");
  await button(page, "Rückgängig").tap();
  const afterUndo = await stored(page);
  await note.fill("My correction");
  await button(page, "Wiederholen").tap();
  const dialog = page.getByRole("dialog", { name: "Eingabe ersetzen?" });
  await dialog.getByRole("button", { name: "Abbrechen" }).tap();
  await expect(note).toHaveValue("My correction");
  expect(await stored(page)).toEqual(afterUndo);
  await page.locator(".language-switch").selectOption("en");
  await navigate(page, "Play log");
  await button(page, "Redo").tap();
  await page.getByRole("dialog", { name: "Replace your draft?" }).getByRole("button", { name: "Redo" }).tap();
  await navigate(page, "Log play");
  await expect(note).toHaveValue("Before undo");
  await button(page, "Undo").tap();
  await page.locator(".save-play-action").tap();
  await expect(button(page, "Redo")).toHaveCount(0);
});

test("save feedback stays on the scoreboard and leaves the next controls in place", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 });
  const result = page.locator(".result-options button").first();
  const top = (await result.boundingBox())!.y;
  await page.locator(".quick-yards button").nth(1).tap();
  await page.locator(".save-play-action").tap();
  const notice = page.locator(".fl-confirm");
  await expect(notice).toContainText("Lauf #22 · +5 Yds");
  await expect(page.locator(".toast-message")).toHaveCount(0);
  expect((await result.boundingBox())!.y).toBe(top);
  await button(page, "Rückgängig").tap();
  await expect(notice).toContainText("Spielzug zurückgenommen");
  await expect(page.locator(".toast-message")).toHaveCount(0);
  await page.locator(".language-switch").selectOption("en");
  await expect(notice).toBeEmpty();
  await expect(page.locator(".fl-matchup")).toContainText("Düsseldorf Panther");
});

test("live tendencies show the sample and drill into earlier downs without changing the open play", async ({ page }) => {
  const note = page.locator(".bar-note input");
  await note.fill("Next call");
  await page.locator(".fieldline-drive").tap();
  const panel = page.locator(".live-tendency");
  await expect(panel.getByRole("status")).toHaveText("2 Spielzüge");
  await expect(panel.locator(".trend-formation")).toHaveCount(0);
  const groups = panel.locator(".trend-split button");
  await expect(groups.first()).toBeDisabled();
  await expect(groups.last()).toContainText("100 %");
  await groups.last().tap();
  await expect(page.locator("dialog .log-list li")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await panel.getByRole("button", { name: "2. Down", exact: true }).tap();
  await expect(panel.getByRole("status")).toHaveText("5 Spielzüge");
  await expect(groups.first()).toContainText("20 %");
  await expect(panel).toContainText("1 Sack");
  await page.setViewportSize({ width: 320, height: 640 });
  await panel.getByRole("button", { name: "Alle Downs" }).tap();
  await expect(panel.getByRole("status")).toHaveText("16 Spielzüge");
  await noHorizontalScroll(page);
  await page.keyboard.press("Escape");
  await expect(note).toHaveValue("Next call");
  await page.setViewportSize({ width: 1024, height: 768 });
  await navigate(page, "Analyse");
  await button(page, "Playcalls").tap();
  await page.locator(".report-filters select").nth(1).selectOption("Pistol");
  const row = page.locator(".report-table tbody tr").first();
  await expect(row.locator("td").nth(2)).toContainText("67");
  await button(page, "Nach Spielzug").tap();
  await expect(row.locator("td").nth(2)).toContainText("33");
  await page.locator(".language-switch").selectOption("en");
  await expect(page.locator(".call-counting")).toContainText("passing plays");
  await button(page, "Official stats").tap();
  await expect(row.locator("td").nth(2)).toContainText("67");
});

test("a shared sack splits nine yards and can be reclassified as pressured grounding in review", async ({ page }) => {
  await page.locator(".more-kinds").tap();
  await page.locator(".play-type-grid").getByRole("button", { name: /Sack/ }).tap();
  const yards = page.locator("main input[type=number]:visible").first();
  await yards.fill("-9");
  await page.locator(".credits-button").tap();
  const details = page.locator(".play-details");
  await details.locator("select").nth(0).selectOption("44");
  await details.locator("select").nth(1).selectOption("24");
  await expect(details.locator(".loss-credit")).toContainText("#44 · 5 Yds");
  await details.locator(".loss-credit input").check();
  await expect(details.locator(".loss-credit")).toContainText("#24 · 5 Yds");
  await page.locator(".finish-details").tap();
  await page.reload();
  await page.locator(".save-play-action").tap();
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    kind: "sack", yards: -9, tackler: "44", assist: "24", lossExtraToAssist: true,
  });
  await navigate(page, "Verlauf");
  await page.locator(".review-play").first().tap();
  const review = page.locator(".review-dialog");
  await review.locator(".review-details summary").tap();
  await expect(details.locator(".loss-credit")).toContainText("#24 · 5 Yds");
  await details.getByRole("checkbox", { name: /Grounding/ }).check();
  await expect(details.locator(".loss-credit")).toHaveCount(0);
  await expect(details.locator(".jersey-select")).toHaveCount(1);
  await review.locator(":scope > label input").fill("Grounding");
  await review.locator(".review-actions .primary").tap();
  const latest = (await stored(page)).plays.at(-1)!;
  expect(latest).toMatchObject({
    kind: "sack", pressureGrounding: true, yards: -9, assist: "", tackler: "44",
    penalties: [{ name: "Intentional Grounding", yards: 0 }],
  });
  await page.reload();
  await expect(page.locator(".log-list")).toContainText("Intentional Grounding");
});

test("a tipped interception keeps the tip and catch separate, including after a reload", async ({ page }) => {
  await page.locator(".play-type-grid button").nth(1).tap();
  await page.getByRole("button", { name: /Interception/ }).tap();
  await page.locator(".credits-button").tap();
  const details = page.locator(".play-details");
  const selects = details.locator("select");
  await selects.nth(0).selectOption("44");
  await expect(selects.nth(1).locator('option[value="44"]')).toHaveCount(0);
  await selects.nth(1).selectOption("24");
  await selects.nth(2).selectOption("10");
  await expect(selects.nth(2).locator('option[value="24"]')).toHaveCount(0);
  await page.locator(".finish-details").tap();
  await page.reload();
  await page.locator(".save-play-action").tap();
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    kind: "pass", result: "interception", interceptor: "44", breakup: "24", secondBreakup: "10",
  });
});

test("player tables sort recorded values, explain labels and keep the two teams separate", async ({ page }) => {
  await navigate(page, "Analyse");
  await button(page, "Spieler").tap();
  const off = page.locator(".player-box");
  const def = page.locator(".defense-credits");
  await expect(off.locator("h2")).toContainText("DUS · Offense");
  await expect(def.locator("h2")).toContainText("CGN · Defense");
  const names = off.locator("tbody th");
  const first = await names.allTextContents();
  const yards = off.getByRole("button", { name: /Rush Yds/ });
  await yards.tap();
  await expect(off.locator("th[aria-sort]")).toHaveAttribute("aria-sort", "descending");
  await expect(names.first()).toContainText("Fischer");
  await yards.tap();
  await expect(names.first()).toContainText("Weber");
  await expect(off.locator("th[aria-sort]")).toHaveAttribute("aria-sort", "ascending");
  await yards.tap();
  await expect(off.locator("th[aria-sort]")).toHaveCount(0);
  expect(await names.allTextContents()).toEqual(first);
  await def.getByRole("button", { name: /^PD / }).tap();
  await def.locator("tbody th button").first().tap();
  await expect(page.getByRole("dialog").locator("h2").first()).toContainText("CGN · Defense");
  await page.keyboard.press("Escape");
  await page.locator(".language-switch").selectOption("en");
  await page.setViewportSize({ width: 320, height: 640 });
  await def.getByRole("button", { name: "Key" }).tap();
  await expect(page.getByRole("dialog")).toContainText("Passes defended including interceptions");
  await noHorizontalScroll(page);
  await page.keyboard.press("Escape");
  await page.locator(".side-controls").getByRole("button", { name: "Defense" }).tap();
  await expect(page.locator(".player-stats h2").first()).toHaveText("DUS · Defense");
  await expect(off.locator("h2")).toHaveText("CGN · Offense");
  await noHorizontalScroll(page);
});

test("stadium clock keypad validates the time, cancels and saves a measured zero", async ({ page }) => {
  await page.locator(".offline-state").tap();
  await button(page, "Endzeit").tap();
  await page.keyboard.press("Escape");
  await page.reload();
  const entry = page.locator(".clock-entry");
  const dialog = page.locator("dialog.clock-pad");
  const save = button(page, "Play speichern");
  const summary = dialog.locator(".clock-readout");
  await page.locator(".quick-yards button").nth(1).tap();
  await entry.tap();
  await expect(save).toBeDisabled();
  await expect(summary).toContainText("04:12");
  await page.keyboard.type("469");
  await expect(summary).toContainText("Sekunden müssen");
  await expect(save).toBeDisabled();
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("13");
  await expect(summary).toContainText("Endzeit muss");
  await expect(save).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(entry).not.toContainText("04:13");
  await entry.tap();
  for (const n of ["4", "0", "2"]) await button(page, n).tap();
  await expect(summary).toContainText("10 s Spielzeit");
  await button(page, "Zeit setzen").tap();
  await expect(entry).toContainText("04:02");
  await entry.tap();
  await save.tap();
  await expect(dialog).toHaveCount(0);
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    elapsedRecorded: true, elapsed: 10, timeEstimated: false, yards: 5, after: { clock: 242 },
  });
  await page.locator(".language-switch").selectOption("en");
  await page.setViewportSize({ width: 320, height: 600 });
  await noHorizontalScroll(page);
  await entry.tap();
  await button(page, "No time elapsed").tap();
  await expect(summary).toContainText("0 s elapsed");
  await expect(button(page, "Save play")).toBeInViewport({ ratio: 1 });
  await button(page, "Save play").tap();
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    elapsedRecorded: true, elapsed: 0, timeEstimated: false, after: { clock: 242 },
  });
  await page.setViewportSize({ width: 1024, height: 768 });
  await entry.tap();
  await page.keyboard.type("359");
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(entry).toContainText("03:59");
  await page.locator(".offline-state").tap();
  await page.locator("#tablet-preferences .tablet-toggle input").first().uncheck();
  await page.keyboard.press("Escape");
  await expect(entry).toHaveCount(0);
  await page.locator(".save-play-action").tap();
  expect((await stored(page)).plays.at(-1)).toMatchObject({ elapsed: 3, after: { clock: 239 } });
});


test("archive offload requires the actual unchanged file and keeps the live draft when restored offline", async ({ page, preview }) => {
  await startGame(page, "West End", "WST", "2026");
  await button(page, "Touchback").tap();
  await page.locator(".save-play-action").tap();
  await page.locator(".bar-note input").fill("Paused here");
  await startGame(page, "East", "EAS", "2026");
  await page.locator(".bar-note input").fill("Still here");
  const live = await stored(page);
  await navigate(page, "Saison");
  await expect(page.locator(".app-shell")).toHaveAttribute("data-offline-phase", "Vollständig");
  await preview.stop();
  await button(page, "Auslagern").tap();
  const dialog = page.locator(".offload-dialog");
  await expect(dialog.locator(".offload-list button")).toHaveCount(1);
  await expect(dialog).toContainText("West End");
  await expect(dialog).not.toContainText("East");
  await expect(button(page, "Archiv-JSON")).toBeDisabled();
  await button(page, "Alle auswählen").tap();
  const downloading = page.waitForEvent("download");
  await button(page, "Archiv-JSON").tap();
  const download = await downloading;
  const buffer = await readFile(await download.path());
  const name = download.suggestedFilename();
  expect(name).toMatch(/^midfield-archive-2026-/);
  expect(buffer.toString()).toContain("Paused here");
  expect(buffer.toString()).not.toContain("Still here");
  const input = dialog.locator("input[type=file]");
  const mimeType = "application/json";
  await input.setInputFiles({ name, mimeType, buffer: Buffer.from(buffer.toString().replace("West End", "Last End")) });
  await expect(dialog.getByRole("alert")).toContainText("Archiv unverändert");
  expect(await stored(page)).toEqual(live);
  await input.setInputFiles({ name, mimeType, buffer });
  await expect(dialog).toContainText("Datei stimmt");
  await page.setViewportSize({ width: 320, height: 640 });
  await noHorizontalScroll(page);
  expect(await stored(page)).toEqual(live);
  await button(page, "1 auslagern").tap();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".season-summary strong").first()).toHaveText("1");
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.reload();
  await expect(button(page, "Auslagern")).toHaveCount(0);
  await button(page, "Übertragen").tap();
  await page.locator(".game-transfer input[type=file]").setInputFiles({ name, mimeType, buffer });
  await page.locator(".match-choices button").tap();
  await button(page, "1 hinzufügen").tap();
  await expect(page.locator(".archive-match")).toContainText("West End");
  await navigate(page, "Erfassen");
  await expect(page.locator(".bar-note input")).toHaveValue("Still here");
  const restored = await stored(page);
  expect(restored.gameId).toBe(live.gameId);
  expect(restored.archive?.[0]?.game.draft?.input.note).toBe("Paused here");
});


test("offline season players follow a jersey change through two finals, the CSV and the original snaps", async ({ page, preview }) => {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await preview.stop();
  const result = page.locator(".result-options");
  const save = page.locator(".save-play-action");
  for (const [index, guest] of ["East Tigers", "West Lions"].entries()) {
    await startGame(page, guest, index ? "WST" : "EST", "2026");
    if (index) {
      await navigate(page, "Kader");
      await page.locator(".squad-player").filter({ hasText: "Sam Winters" }).tap();
      await page.locator(".player-editor input[name=number]").fill("32");
      await button(page, "Speichern").tap();
      await navigate(page, "Erfassen");
    }
    await result.getByRole("button", { name: "Touchback" }).tap();
    await save.tap();
    if (index) {
      await page.locator(".player-tile").filter({ hasText: "#32" }).tap();
    } else {
      await page.locator(".player-more").first().tap();
      await page.locator(".jersey-pad").getByRole("button", { name: "7", exact: true }).tap();
      await page.locator(".jersey-pad .use-number").tap();
    }
    await result.getByRole("button", { name: "Touchdown" }).tap();
    await page.locator(".try-results button").first().tap();
    await page.locator(".bar-note input").fill("Run against " + guest);
    await save.tap();
    await expect.poll(async () => (await stored(page)).plays.length).toBe(3);
    expect((await stored(page)).plays[1]?.note).toBe("Run against " + guest);
    await page.locator(".fl-clock").tap();
    for (const [name, value] of [["Quarter", "4"], ["Spieluhr", "00:00"]] as const) {
      const field = page.locator("#inline-situation").getByLabel(name, { exact: true });
      await field.fill(value);
      await field.press("Enter");
    }
    await page.locator("#inline-situation .dismiss").tap();
    await button(page, "Abpfiff").tap();
    if (!index) {
      await navigate(page, "Kader");
      await button(page, "Profil für #7 ergänzen").tap();
      await page.locator(".player-editor input[name=player]").fill("Sam Winters");
      await button(page, "RB").tap();
      await button(page, "Speichern").tap();
    }
  }
  await navigate(page, "Saison");
  await page.reload();
  await page.locator(".season-tabs").getByRole("button", { name: "Spieler", exact: true }).tap();
  const table = page.locator(".season-players > .player-box table").first();
  await expect(table.locator("tbody tr")).toHaveCount(1);
  await expect(table).toContainText("#32 Sam Winters");
  await expect(table.locator("td").first()).toHaveText("2");
  await expect(table).toContainText("150");
  await page.getByRole("searchbox", { name: "Spieler suchen" }).fill("#7");
  await expect(table).toContainText("Winters");
  const exported = page.waitForEvent("download");
  await button(page, "Saisonspieler als CSV").tap();
  const csv = await readFile(await (await exported).path(), "utf8");
  expect(csv).toContain('"#32 / #7"');
  expect(csv).toContain('"150"');
  expect(csv).not.toContain("Run against");
  expect(csv).not.toContain((await stored(page)).roster[0]!.playerId!);
  await page.locator(".language-switch").selectOption("en");
  await page.setViewportSize({ width: 320, height: 720 });
  await noHorizontalScroll(page);
  await table.locator("tbody button").tap();
  const games = page.locator("dialog[open]").first();
  await expect(games.locator("tbody button")).toHaveCount(2);
  await games.locator("tbody button").filter({ hasText: "#7 East Tigers" }).tap();
  const original = page.locator("dialog[open]").last();
  await expect(original).toContainText("Run against East Tigers");
  await expect(original).not.toContainText("West Lions");
  await noHorizontalScroll(page);
  await page.keyboard.press("Escape");
  await expect(games.locator("tbody button").filter({ hasText: "East Tigers" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(table.locator("tbody button")).toBeFocused();
});

test("wide tables page past the pinned player, stay aligned after a swipe and collapse controls on rotation", async ({ page }) => {
  await navigate(page, "Analyse");
  await button(page, "Spieler").tap();
  const box = page.locator(".player-box");
  const frame = box.locator(".report-scroll");
  await page.setViewportSize({ width: 390, height: 844 });
  const forward = box.getByRole("button", { name: "Weitere Spalten" });
  const back = box.getByRole("button", { name: "Vorige Spalten" });
  await expect(forward).toBeEnabled();
  await expect(back).toBeDisabled();
  const pinned = box.locator("tbody th").first();
  const start = (await pinned.boundingBox())!.x;
  await frame.evaluate((el) => { el.scrollLeft = 32; });
  await expect(back).toBeEnabled();
  for (let i = 0; i < 12 && await forward.isEnabled(); i++) {
    const offset = await frame.evaluate((el) => el.scrollLeft);
    await forward.tap();
    await expect.poll(() => frame.evaluate((el) => el.scrollLeft)).toBeGreaterThan(offset);
    expect((await pinned.boundingBox())!.x).toBeCloseTo(start, 0);
  }
  await expect(forward).toBeDisabled();
  await expect(box.locator("thead th").last()).toBeInViewport({ ratio: 0.97 });
  await pinned.locator("button").tap();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(pinned.locator("button")).toBeFocused();
  await expect(forward).toBeDisabled();
  const firstMetric = box.locator("thead th button").nth(1);
  await firstMetric.focus();
  await expect(back).toBeDisabled();
  await expect(firstMetric).toBeInViewport({ ratio: 0.98 });
  await page.setViewportSize({ width: 1366, height: 1024 });
  await expect(box.locator(".table-pager")).toHaveCount(0);
  await noHorizontalScroll(page);
});

test("an untouched fixture is skipped, a prepared opening kick is archived and resumable without a network", async ({ page, preview }) => {
  await startGame(page, "Unused", "NEW", "2026");
  await startGame(page, "South Rams", "STH", "2026");
  const opener = await stored(page);
  expect(opener.archive).toEqual([]);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await preview.stop();
  await page.locator(".result-options").getByRole("button", { name: "Touchback" }).tap();
  await page.locator(".bar-note input").fill("Wind from east");
  await startGame(page, "North Bears", "NOR", "2026");
  await page.reload();
  await navigate(page, "Saison");
  const paused = page.locator(".season-game").filter({ hasText: "South Rams" });
  await expect(paused).toContainText("Entwurf");
  await paused.tap();
  await page.locator(".resume-archive").tap();
  await page.locator(".resume-actions .primary").tap();
  await expect(page.locator(".bar-note input")).toHaveValue("Wind from east");
  await page.locator(".save-play-action").tap();
  const original = await stored(page);
  expect(original.gameId).toBe(opener.gameId);
  expect(original.plays).toHaveLength(1);
  expect(original.plays[0]).toMatchObject({ kind: "kickoff", result: "touchback", note: "Wind from east" });
});

test("temporary history and analysis filters survive rapid tab changes and reset for a new game", async ({ page }) => {
  await navigate(page, "Verlauf");
  await page.locator(".log-check").tap();
  await button(page, "Spielzeiten · 3").tap();
  const search = page.locator(".log-search input");
  await search.fill("Touchback");
  await expect(page.locator(".log-list li")).toHaveCount(3);
  await navigate(page, "Analyse");
  const calls = page.locator(".report-filters select");
  await button(page, "Playcalls").tap();
  await calls.nth(1).selectOption("Shotgun");
  await button(page, "Nach Spielzug").tap();
  await button(page, "Defense").tap();
  await expect(calls.first()).toHaveValue("alignment");
  await calls.nth(2).selectOption("2");
  await button(page, "Offense").tap();
  await expect(calls.nth(1)).toHaveValue("Shotgun");
  await expect(button(page, "Nach Spielzug")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Spieler").tap();
  const players = page.locator(".report-search input[type=search]");
  await players.fill("Weber");
  await page.locator(".report-search input[type=checkbox]").check();
  await page.locator(".player-box thead button").first().tap();
  await navigate(page, "Erfassen");
  await page.locator(".bar-note input").fill("Live draft");
  await navigate(page, "Analyse");
  await expect(players).toHaveValue("Weber");
  await expect(page.locator(".report-search input[type=checkbox]")).toBeChecked();
  await expect(page.locator(".player-box thead [aria-sort=ascending], .player-box thead [aria-sort=descending]")).toHaveCount(1);
  await button(page, "Playcalls").tap();
  await button(page, "Defense").tap();
  await expect(calls.nth(2)).toHaveValue("2");
  await navigate(page, "Verlauf");
  await expect(search).toHaveValue("Touchback");
  await expect(page.locator(".log-check")).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(".log-checks button[aria-pressed=true]")).toHaveText("Spielzeiten · 3");
  await page.setViewportSize({ width: 320, height: 640 });
  await noHorizontalScroll(page);
  await button(page, "Filter löschen").tap();
  await expect(search).toHaveValue("");
  await expect(page.locator(".log-check")).toHaveAttribute("aria-expanded", "false");
  await search.fill("Weber");
  await page.setViewportSize({ width: 1024, height: 768 });
  await navigate(page, "Spiel");
  await page.locator(".launch-new").tap();
  await page.locator(".match-actions button").last().tap();
  await navigate(page, "Verlauf");
  await expect(search).toHaveValue("");
  await navigate(page, "Analyse");
  await expect(page.locator(".report-tabs button").first()).toHaveAttribute("aria-pressed", "true");
});

test("a kickoff out of bounds offers the official spot and repeats the kick only on request", async ({ page }) => {
  await startGame(page, "Tigers", "TGR", "2026");
  await page.locator(".result-options").getByRole("button", { name: "Im Aus", exact: true }).tap();
  const options = page.locator(".kick-out");
  await expect(options.getByRole("button").first()).toHaveAttribute("aria-pressed", "true");
  await options.getByRole("button", { name: "Re-Kick" }).tap();
  await page.locator(".save-play-action").tap();
  await expect.poll(async () => (await stored(page)).plays.length).toBe(1);
  expect((await stored(page)).plays[0]?.after).toMatchObject({ phase: "kickoff", ball: 30 });
  await page.locator(".result-options").getByRole("button", { name: "Im Aus", exact: true }).tap();
  await expect(options.getByRole("button").first()).toContainText("40");
  await page.locator(".save-play-action").tap();
  await expect.poll(async () => (await stored(page)).plays.length).toBe(2);
  expect((await stored(page)).plays[1]?.after).toMatchObject({ phase: "scrimmage", ball: 40 });
});

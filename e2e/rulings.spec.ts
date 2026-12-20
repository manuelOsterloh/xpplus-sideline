import type { Locator, Page } from "@playwright/test";
import { button, expect, navigate, noHorizontalScroll, openGame, stored, test } from "./fixtures";

test.beforeEach(async ({ page }) => openGame(page));

async function setNumber(input: Locator, value: string) {
  await input.fill(value);
  await input.press("Enter");
}

async function kickType(page: Page, name: string) {
  await page.locator(".more-kinds").tap();
  await page.locator(".play-type-grid").getByRole("button", { name: new RegExp(name) }).tap();
}

test("a punt return updates distance and the kicker's totals, including a correction from analysis", async ({ page }) => {
  await kickType(page, "Punt");
  const box = page.locator(".kick-panel");
  await setNumber(box.getByRole("spinbutton", { name: "Punt-Yards" }), "33");
  await setNumber(box.getByRole("spinbutton", { name: /Return bis/ }), "29");
  await button(page, "Return erfassen").tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("spinbutton", { name: "Return von" })).toHaveValue("15");
  await expect(dialog.getByRole("spinbutton", { name: "Return bis" })).toHaveValue("29");
  await setNumber(dialog.getByRole("spinbutton", { name: "Return von" }), "12");
  await dialog.locator(".jersey-select select").selectOption("7");
  await button(page, "Übernehmen").tap();
  await expect(box).toContainText("Punt · 36 Yds");
  await page.locator(".save-play-action").tap();
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    kind: "punt", yards: 36, player: "3", after: { possession: "away", ball: 29 },
    returns: [{ player: "7", from: 12, to: 29, type: "punt", team: "away" }],
  });
  await navigate(page, "Analyse");
  await page.locator(".report-tabs button").last().tap();
  await page.locator(".player-kicks").getByRole("button", { name: /DUS · #3/ }).tap();
  await dialog.locator(".log-list li").first().getByRole("button").tap();
  const review = page.locator("dialog.review-dialog");
  await setNumber(review.getByRole("spinbutton", { name: "Return von" }), "10");
  await review.locator("input[maxlength='200']").last().fill("Catch at the 10");
  await review.locator(".review-actions .primary").tap();
  await expect(review).toHaveCount(0);
  expect((await stored(page)).plays.at(-1)).toMatchObject({ kind: "punt", yards: 38 });
  await expect(page.locator(".player-kicks").getByRole("row").filter({ hasText: "DUS" })).toContainText("38");
});

test("penalties can be cancelled or applied, with the 2026 OPI distance and a clickable report", async ({ page }) => {
  const foul = button(page, "Strafe");
  await foul.tap();
  await button(page, "Offensive Pass Interference").tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("spinbutton", { name: "Straf-Yards" })).toHaveValue("10");
  await expect(dialog.locator(".ruling-confirm")).toContainText("2. & 15");
  await button(page, "Abbrechen").tap();
  await expect(foul).not.toContainText("(1)");
  await foul.tap();
  await button(page, "Offensive Pass Interference").tap();
  await button(page, "Übernehmen").tap();
  await page.reload();
  await expect(page.locator(".result-options")).toContainText("Strafe (1)");
  await page.locator(".save-play-action").tap();
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    countsStats: false, after: { ball: 42, down: 2, distance: 15 },
    penalties: [{ name: "Offensive Pass Interference", yards: 10, team: "home" }],
  });
  await navigate(page, "Analyse");
  await page.locator(".report-situations").getByRole("button", { name: /Strafen/ }).tap();
  await expect(dialog.locator(".log-list")).toContainText("Offensive Pass Interference");
});

test("a lateral assigns yardage to a second runner without inflating the play total", async ({ page }) => {
  await page.locator(".quick-yards button").nth(2).tap();
  await button(page, "Laterals bearbeiten").tap();
  const dialog = page.getByRole("dialog");
  await expect(button(page, "Übernehmen")).toBeDisabled();
  await dialog.locator(".jersey-select select").selectOption("81");
  await dialog.getByRole("spinbutton").fill("4");
  await button(page, "Übernehmen").tap();
  await page.locator(".save-play-action").tap();
  expect((await stored(page)).plays.at(-1)).toMatchObject({ yards: 10, laterals: [{ player: "81", yards: 4 }] });
});

test("field goal presets use the selected spot and log the actual kick length", async ({ page }) => {
  await kickType(page, "Field Goal");
  const spots = page.locator(".field-goal-spots button");
  await expect(spots.nth(1)).toContainText("66 Yds");
  await spots.nth(1).tap();
  await page.locator(".save-play-action").tap();
  const play = (await stored(page)).plays.at(-1)!;
  expect(play).toMatchObject({ kind: "fieldgoal", result: "good", yards: 66, after: { home: 17 } });
  await navigate(page, "Analyse");
  await page.locator(".report-situations").getByRole("button", { name: /Field Goals/ }).tap();
  await expect(page.getByRole("dialog").locator(".log-gain")).toContainText("66");
});

test("a touchback after a fumble is distinct from a defensive return", async ({ page }) => {
  await page.locator(".quick-yards button").nth(1).tap();
  await button(page, "Fumble verloren").tap();
  await expect(page.locator(".return-row input")).toHaveValue("43");
  await button(page, "Fumble in die Endzone").tap();
  await expect(page.locator(".return-row input")).toHaveCount(0);
  await page.locator(".save-play-action").tap();
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    kind: "run", result: "fumble-touchback", touchdown: false, turnover: true, after: { possession: "away", ball: 20 },
  });
});

test("the return and penalty sheets remain usable in narrow and landscape tablet views", async ({ page }) => {
  await kickType(page, "Punt");
  for (const trigger of ["Return erfassen", "Strafe"]) {
    await button(page, trigger).tap();
    if (trigger === "Strafe") await button(page, "Defensive Pass Interference").tap();
    const sheet = page.getByRole("dialog");
    for (const [width, height] of [[1024, 600], [768, 1024], [600, 900], [390, 844], [320, 690]] as const) {
      await page.setViewportSize({ width, height });
      await noHorizontalScroll(page);
      expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      await expect(sheet.locator(".ruling-confirm .primary")).toBeInViewport({ ratio: 1 });
      const smallButtons = await sheet.locator("button:visible").evaluateAll((buttons) =>
        buttons.filter((b) => b instanceof HTMLElement && (b.offsetHeight < 44 || b.offsetWidth < 44)).map((b) => b.outerHTML.slice(0, 100)));
      expect(smallButtons).toEqual([]);
    }
    await button(page, "Abbrechen").tap();
    await page.setViewportSize({ width: 1024, height: 768 });
  }
});

test("the comparison opens actual plays by team, including a penalty-only first down", async ({ page }) => {
  await button(page, "Strafe").tap();
  await button(page, "Defensive Holding").tap();
  await button(page, "Übernehmen").tap();
  await page.locator(".save-play-action").tap();
  await navigate(page, "Analyse");
  const dialog = page.getByRole("dialog");
  await button(page, "DUS · First Downs durch Strafe · 1").tap();
  await expect(dialog.locator(".log-list li")).toHaveCount(1);
  await expect(dialog).toContainText("Defensive Holding");
  await expect(dialog).toContainText("First Down durch Strafe");
  await page.keyboard.press("Escape");
  await button(page, "CGN · Gesamtyards · 78").tap();
  await expect(dialog.locator(".log-list li")).toHaveCount(7);
  await page.keyboard.press("Escape");
  await page.locator(".language-switch").selectOption("en");
  await expect(button(page, "DUS · First Downs by penalty · 1")).toBeEnabled();
  await expect(button(page, "CGN · First Downs by penalty · 0")).toBeDisabled();
});

test("a muff records the signed return, recovery and players without moving the next drive to the wrong side", async ({ page }) => {
  await kickType(page, "Punt");
  await button(page, "Muff").tap();
  const panel = page.locator(".kick-panel");
  await setNumber(panel.getByRole("spinbutton", { name: /Recovery · DUS/ }), "15");
  await button(page, "Erste Berührung · CGN").tap();
  await setNumber(panel.getByRole("spinbutton", { name: /Erste Berührung/ }), "23");
  await expect(panel).toContainText("Punt · 25 Yds");
  await expect(panel).toContainText("Return · -8 Yds");
  await page.locator(".credits-button").tap();
  const detail = page.getByRole("dialog");
  await detail.getByRole("combobox", { name: /Muff durch · CGN/ }).selectOption("7");
  await detail.getByRole("combobox", { name: /Recovery durch · DUS/ }).selectOption("54");
  await page.locator(".finish-details").tap();
  await page.reload();
  await expect(panel).toContainText("Return · -8 Yds");
  await page.locator(".save-play-action").tap();
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    kind: "punt", result: "muff", yards: 25, muffedBy: "7", recoveredBy: "54",
    muffSpot: 23, recoveryTeam: "home", after: { possession: "home", ball: 85, down: 1 },
  });
  await navigate(page, "Analyse");
  await expect(button(page, "CGN · Ballverluste · 1")).toBeEnabled();
  await page.locator(".report-tabs button").last().tap();
  await expect(page.locator(".player-recoveries")).toContainText("Tim Müller");
  await expect(page.locator(".player-recoveries")).toContainText("Paul Hoffmann");
  await page.locator(".player-recoveries").getByRole("button", { name: /CGN · #7/ }).tap();
  await expect(detail.locator(".log-list")).toContainText("-8 Yds");
  await detail.locator(".log-list li").first().getByRole("button").tap();
  const review = page.locator("dialog.review-dialog");
  await review.getByRole("combobox", { name: "Recovery", exact: true }).selectOption("away");
  await expect(review.getByRole("spinbutton", { name: /Folgespot · CGN/ })).toHaveValue("15");
  await review.locator("input[maxlength='200']").last().fill("Recovered by receiving team");
  await review.locator(".review-actions .primary").tap();
  await expect(review).toHaveCount(0);
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    muffedBy: "7", recoveredBy: "", recoveryTeam: "away", after: { possession: "away", ball: 15 },
  });
  await expect(page.locator(".player-recoveries")).not.toContainText("Paul Hoffmann");
});

test("a blocked punt separates the blocker and the runner on the tablet", async ({ page }) => {
  await kickType(page, "Punt");
  await button(page, "Block").tap();
  const panel = page.locator(".kick-panel");
  await expect(panel).toContainText("Punt · 0 Yds");
  const spot = panel.getByRole("spinbutton", { name: /Recovery · CGN/ });
  await expect(spot).toHaveValue("48");
  await setNumber(spot, "42");
  await panel.getByRole("button", { name: "Gegnerische Feldhälfte" }).tap();
  await expect(panel).toContainText("Block-Return · CGN · 10 Yds");
  await page.locator(".credits-button").tap();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: /Block durch · CGN/ }).selectOption("44");
  await dialog.getByRole("combobox", { name: /Recovery durch · CGN/ }).selectOption("7");
  await page.locator(".finish-details").tap();
  await button(page, "Return erfassen").tap();
  await expect(dialog.locator(".jersey-select select")).toHaveValue("7");
  await expect(dialog.getByRole("spinbutton", { name: "Return von" })).toHaveValue("42");
  await setNumber(dialog.getByRole("spinbutton", { name: "Return bis" }), "32");
  await button(page, "Übernehmen").tap();
  await page.locator(".save-play-action").tap();
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    kind: "punt", result: "blocked", yards: 0, puntTeam: true, blockedBy: "44", recoveredBy: "7",
    after: { possession: "away", ball: 68, down: 1 },
  });
  await navigate(page, "Analyse");
  await page.locator(".report-tabs button").last().tap();
  const returns = page.locator("section").filter({ has: page.getByRole("heading", { name: "Returner" }) }).last();
  await expect(returns.getByRole("row").filter({ hasText: "#44" }).getByRole("cell")).toHaveText(["Punt", "1", "10", "0"]);
  await expect(returns.getByRole("row").filter({ hasText: "#7" }).getByRole("cell")).toHaveText(["Punt", "0", "10", "0"]);
});

test("a rush after a blocked kick uses the recovery for yards and the original distance for first down", async ({ page }) => {
  await kickType(page, "Punt");
  await button(page, "Block").tap();
  const panel = page.locator(".kick-panel");
  await panel.getByRole("button", { name: "DUS", exact: true }).tap();
  await panel.getByRole("button", { name: "Eigene Feldhälfte" }).tap();
  await setNumber(panel.getByRole("spinbutton", { name: /Recovery · DUS/ }), "42");
  await button(page, "Lauf nach Block").tap();
  await panel.getByRole("group", { name: /Endpunkt · DUS/ })
    .getByRole("button", { name: "Gegnerische Feldhälfte" }).tap();
  await expect(panel).toContainText("Lauf nach Block · 16 Yds");
  await expect(panel).toContainText("Block-Return · CGN · 10 Yds");
  await page.reload();
  await expect(panel).toContainText("Lauf nach Block · 16 Yds");
  await noHorizontalScroll(page);
  await page.locator(".save-play-action").tap();
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    kind: "punt", result: "blocked", yards: 0, blockRunFrom: 42, returnSpot: 58,
    firstDown: true, after: { possession: "home", ball: 58, down: 1 },
  });
});

test("a same-snap two-point pass survives reload and credits the receiver without a normal catch", async ({ page }) => {
  await button(page, "Touchdown").tap();
  const dialog = page.locator(".conversion-dialog");
  await dialog.locator(".segmented button").last().tap();
  await dialog.locator(".try-type button").last().tap();
  await expect(dialog.getByRole("combobox", { name: /Quarterback/ })).toHaveValue("12");
  await dialog.locator(".try-numbers select").last().selectOption("11");
  await dialog.locator(".try-results button").first().tap();
  await page.reload();
  await expect(page.locator(".try-summary")).toContainText("2-Point");
  await page.locator(".try-summary").tap();
  await expect(dialog.locator(".try-numbers select").last()).toHaveValue("11");
  await dialog.locator(".try-results button").first().tap();
  await page.locator(".save-play-action").tap();
  const saved = await stored(page);
  expect(saved.plays.at(-1)).toMatchObject({
    kind: "two", result: "good", tryType: "pass", player: "12", target: "11", yards: 0,
    after: { possession: "home", phase: "kickoff", home: 22, away: 7 },
  });
  await navigate(page, "Analyse");
  await page.locator(".report-tabs button").last().tap();
  const players = page.locator(".player-conversions");
  const receiver = players.getByRole("row").filter({ hasText: "#11" });
  await expect(receiver.getByRole("cell").first()).toHaveText("2");
  await expect(players.getByRole("row").filter({ hasText: "#12" }).getByRole("cell").first()).toHaveText("0");
  await receiver.getByRole("button").tap();
  const log = page.getByRole("dialog").locator(".log-list");
  await expect(log.locator("li")).toHaveCount(1);
  await expect(log).toContainText("Ben Wagner");
});

test("a blocked PAT returned by another player records defensive conversion points, not regular return yards", async ({ page }) => {
  await button(page, "Touchdown").tap();
  await page.locator(".conversion-dialog .subtle-button").tap();
  await page.locator(".save-play-action").tap();
  await page.locator(".result-options button").filter({ hasText: /\+2/ }).tap();
  await page.locator(".credits-button").tap();
  const detail = page.getByRole("dialog");
  await detail.getByRole("combobox", { name: /Block durch · CGN/ }).selectOption("44");
  await detail.getByRole("combobox", { name: /Try-Return durch · CGN/ }).selectOption("7");
  await detail.getByRole("spinbutton", { name: /Try-Return/ }).fill("85");
  await page.locator(".finish-details").tap();
  await page.locator(".save-play-action").tap();
  const saved = await stored(page);
  expect(saved.plays.at(-1)).toMatchObject({
    kind: "pat", result: "defensive-two", blockedBy: "44", tryReturn: "kick", tryReturner: "7", tryReturnYards: 85,
    after: { phase: "kickoff", home: 20, away: 9 },
  });
  await navigate(page, "Analyse");
  await page.locator(".report-tabs button").last().tap();
  const credit = page.locator(".player-conversions").getByRole("row").filter({ hasText: "Tim Müller" });
  await expect(credit.getByRole("cell").first()).toHaveText("2");
  await credit.getByRole("button").tap();
  await expect(page.getByRole("dialog").locator(".log-list")).toContainText("85 Yds");
  await page.setViewportSize({ width: 320, height: 680 });
  await noHorizontalScroll(page);
});

test("fourth-down fumble stays at the legal spot after a forward recovery, even when resuming offline", async ({ page, preview }) => {
  for (let i = 0; i < 2; i++) await page.locator(".save-play-action").tap();
  const fourth = (await stored(page)).plays.at(-1)!.after;
  expect(fourth).toMatchObject({ down: 4, ball: 52, distance: 5 });
  await page.getByRole("spinbutton", { name: "Yards", exact: true }).fill("3");
  await button(page, "Fumble").tap();
  await button(page, "Mitspieler").tap();
  const panel = page.locator(".fumble-ruling");
  await expect(panel).toContainText("4. Down");
  await setNumber(panel.getByRole("spinbutton", { name: "Gesichert bei" }), "40");
  await panel.locator(".jersey-select select").selectOption("11");
  await expect(panel).toContainText("OPP 45 · 3 Yds");
  await expect(button(page, "Touchdown")).toHaveCount(0);
  await preview.stop();
  await page.reload();
  await expect(panel).toContainText("OPP 45 · 3 Yds");
  await expect(panel.getByRole("spinbutton", { name: "Gesichert bei" })).toHaveValue("40");
  await page.locator(".save-play-action").tap();
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    keptFumble: { kind: "teammate", spot: 55, recoveredAt: 60 },
    yards: 3, recoveredBy: "11", turnover: false, after: { possession: "away", ball: 45, down: 1 },
  });
  await navigate(page, "Verlauf");
  await expect(page.locator(".log-list li").first()).toContainText("OPP 45 → Mitspieler · OPP 40");
});

test("a teammate's gain is separate from the rush, and review can change the ruling to out of bounds", async ({ page }) => {
  await page.getByRole("spinbutton", { name: "Yards", exact: true }).fill("4");
  await button(page, "Fumble").tap();
  await button(page, "Mitspieler").tap();
  const panel = page.locator(".fumble-ruling");
  await panel.locator(".jersey-select select").selectOption("11");
  await setNumber(panel.getByRole("spinbutton", { name: "Endspot" }), "35");
  await expect(panel).toContainText("#11 · 9 Yds");
  await page.locator(".save-play-action").tap();
  expect((await stored(page)).plays.at(-1)).toMatchObject({ yards: 13, recoveredBy: "11", after: { ball: 65 } });
  await navigate(page, "Verlauf");
  await page.locator(".review-play").first().tap();
  await button(page, "Ins Aus").tap();
  await setNumber(panel.getByRole("spinbutton", { name: "Aus bei" }), "40");
  await expect(panel).toContainText("OPP 44 · 4 Yds");
  await page.setViewportSize({ width: 320, height: 720 });
  await noHorizontalScroll(page);
  await button(page, "Ballverlauf ergänzt").tap();
  await button(page, "Korrigieren").tap();
  await expect(page.locator("dialog.review-dialog")).toHaveCount(0);
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    yards: 4, recoveredBy: "", after: { possession: "home", ball: 56, down: 3 },
  });
  await page.locator(".language-switch").selectOption("en");
  await expect(page.locator(".log-list li").first()).toContainText("OPP 44 → Out of bounds · OPP 40");
});

test("interception touchback can be recorded in one tap, then reviewed as a momentum ruling", async ({ page, preview }) => {
  await button(page, "Pass").tap();
  await button(page, "Interception").tap();
  await button(page, "Touchback").tap();
  await expect(button(page, "Touchback")).toHaveAttribute("aria-pressed", "true");
  await page.locator(".save-play-action").tap();
  const first = (await stored(page)).plays.at(-1)!;
  expect(first).toMatchObject({
    after: { possession: "away", ball: 20, home: 14, away: 7 }, safety: false,
    returns: [{ type: "interception", from: 0, to: 0, endZone: "touchback" }],
  });
  await navigate(page, "Verlauf");
  await page.locator(".review-play").first().tap();
  const modal = page.locator("dialog.review-dialog");
  await setNumber(modal.getByRole("spinbutton", { name: "Return von" }), "3");
  await expect(button(page, "Safety")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Momentum-Regel").tap();
  await expect(modal.locator(".ruling-card p").last()).toContainText("OWN 3");
  await button(page, "Ballverlauf ergänzt").tap();
  await button(page, "Korrigieren").tap();
  await expect(page.locator(".log-list li").first()).toContainText("Momentum-Regel · OWN 3");
  await preview.stop();
  await page.reload();
  await expect(page.locator(".log-list li").first()).toContainText("Momentum-Regel · OWN 3");
  const checked = (await stored(page)).plays.at(-1)!;
  expect(checked).toMatchObject({ id: first.id, safety: false, after: { possession: "away", ball: 3, home: 14, away: 7 } });
});

test("in a punt dialog, a corrected spot removes a stale momentum ruling and changes the live preview", async ({ page }) => {
  await kickType(page, "Punt");
  await button(page, "Return erfassen").tap();
  const dialog = page.getByRole("dialog");
  await setNumber(dialog.getByRole("spinbutton", { name: "Return von" }), "4");
  await button(page, "Momentum-Regel").tap();
  await expect(dialog.locator(".ruling-confirm")).toContainText("OWN 4");
  await page.setViewportSize({ width: 320, height: 700 });
  await noHorizontalScroll(page);
  await setNumber(dialog.getByRole("spinbutton", { name: "Return bis" }), "12");
  await expect(button(page, "Momentum-Regel")).toHaveAttribute("aria-pressed", "false");
  await expect(dialog.locator(".ruling-confirm")).toContainText("OWN 12");
  await button(page, "Übernehmen").tap();
  await page.locator(".save-play-action").tap();
  const punt = (await stored(page)).plays.at(-1)!;
  expect(punt.after).toMatchObject({ possession: "away", ball: 12 });
  expect(punt.returns?.[0]?.endZone).toBeUndefined();
});

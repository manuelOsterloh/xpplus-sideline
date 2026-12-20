import type { Locator, Page } from "@playwright/test";
import { DRAFT_KEY } from "../shared/draft";
import { button, expect, noHorizontalScroll, openGame, stored, test } from "./fixtures";

async function tapAt(field: Locator, percent: number) {
  const box = (await field.boundingBox())!;
  await field.tap({ position: { x: box.width * percent / 100, y: box.height / 2 } });
}

async function draft(page: Page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).input, DRAFT_KEY);
}

test.beforeEach(async ({ page }) => openGame(page));

test("taps, horizontal drags and arrows pick the ball spot without changing it on vertical swipe or cancel", async ({ page }) => {
  await button(page, "Feld öffnen").tap();
  const field = page.locator(".playing-field");
  const input = page.locator(".yard-controls input");
  await tapAt(field, 60);
  await expect(input).toHaveValue("8");
  const box = (await field.boundingBox())!;
  const y = box.y + box.height * .6;
  await page.mouse.move(box.x + box.width * .4, y);
  await page.mouse.down();
  await expect(field).toHaveAttribute("aria-valuenow", "40");
  await expect(input).toHaveValue("8");
  await page.mouse.move(box.x + box.width * .4 + 3, y - 70);
  await page.mouse.up();
  await expect(input).toHaveValue("8");
  await expect(field).toHaveAttribute("aria-valuenow", "60");
  await page.mouse.move(box.x + box.width * .42, y);
  await field.evaluate((el) => el.addEventListener("pointerdown", (e) => {
    el.dispatchEvent(new PointerEvent("pointercancel", { pointerId: (e as PointerEvent).pointerId }));
  }, { once: true }));
  await page.mouse.down();
  await page.mouse.up();
  await expect(input).toHaveValue("8");
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .56, y + 3, { steps: 4 });
  await expect(input).toHaveValue("8");
  await page.mouse.up();
  await expect(input).toHaveValue("4");
  await field.press("ArrowRight");
  await expect(input).toHaveValue("5");
  await field.press("PageDown");
  await expect(input).toHaveValue("-5");
  await button(page, "Endpunkt ein Yard vor").tap();
  await expect(input).toHaveValue("-4");
  await page.locator(".expanded-field .finish-field").tap();
  await expect(field).toHaveCount(0);
  await expect(button(page, "Feld öffnen")).toBeFocused();
  expect((await draft(page)).yards).toBe(-4);
});

test("reversing the field follows possession, keeps offense coordinates, survives cold launch and mirrors pending spot", async ({
  page, preview, context,
}) => {
  await expect(page.locator(".app-shell")).toHaveAttribute("data-offline-phase", "Vollständig");
  await page.locator(".direction button").first().tap();
  await button(page, "Feld öffnen").tap();
  await button(page, "DUS spielt nach links").tap();
  await expect(page.locator(".fl-pitch")).toHaveAccessibleName(/DUS spielt nach links/);
  const field = page.locator(".playing-field");
  await tapAt(field, 40);
  await expect(page.locator(".yard-controls input")).toHaveValue("8");
  await field.press("ArrowRight");
  await expect(page.locator(".yard-controls input")).toHaveValue("7");
  await field.press("ArrowLeft");
  await page.locator(".yard-mode button").last().tap();
  await tapAt(field, 38);
  await page.locator(".save-play-action").tap();
  const pending = (await stored(page)).plays.at(-1)!;
  expect(pending).toMatchObject({ autoYardsPending: true, yards: 0, direction: "Links" });
  await expect(page.locator(".projection strong")).toContainText("+10");
  await expect(page.locator(".spot-slider input")).toHaveAttribute("dir", "rtl");
  await preview.stop();
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto("/#live");
  const slider = reopened.locator(".field-position-slider");
  await expect(slider).toHaveAttribute("dir", "rtl");
  await expect(slider).toHaveValue("62");
  await tapAt(slider, 35);
  await expect(reopened.locator(".projection strong")).toContainText("+13");
  await reopened.locator(".confirm-spot").tap();
  expect((await stored(reopened)).plays.at(-1)).toMatchObject({
    id: pending.id, before: { ball: 52 }, after: { ball: 65 }, yards: 13, direction: "Links",
  });
  await reopened.locator(".play-type-grid button").nth(1).tap();
  await button(reopened, "Interception").tap();
  await reopened.locator(".save-play-action").tap();
  await expect(slider).toHaveAttribute("dir", "ltr");
  await expect(reopened.locator(".fl-pitch")).toHaveAccessibleName(/CGN spielt nach rechts/);
  await button(reopened, "Feld öffnen").tap();
  await expect(button(reopened, "CGN spielt nach rechts")).toHaveAttribute("aria-pressed", "true");
  await button(reopened, "Angriff immer nach rechts").tap();
  await expect(button(reopened, "Angriff immer nach rechts")).toHaveAttribute("aria-pressed", "true");
});

test("the field is read-only on incompletions, and caps losses for sacks across viewport sizes", async ({ page }) => {
  await page.locator(".play-type-grid button").nth(1).tap();
  await button(page, "Unvollständig").tap();
  await button(page, "Feld öffnen").tap();
  const field = page.locator(".playing-field");
  await expect(field).toHaveAttribute("role", "img");
  await tapAt(field, 65);
  expect((await draft(page)).yards).toBe(0);
  await page.locator(".more-kinds").tap();
  await page.locator(".play-type-grid").getByRole("button", { name: /Sack/ }).tap();
  await tapAt(field, 70);
  await expect(field).toHaveAttribute("aria-valuemax", "52");
  await expect(page.locator(".yard-controls input")).toHaveValue("0");
  await tapAt(field, 49);
  await expect(page.locator(".yard-controls input")).toHaveValue("-3");
  for (const [width, height] of [[1024, 590], [768, 1024], [390, 844], [320, 600]] as const) {
    await page.setViewportSize({ width, height });
    await noHorizontalScroll(page);
    for (const item of await page.locator(".expanded-field button").all()) {
      const area = (await item.boundingBox())!;
      expect(Math.min(area.width, area.height)).toBeGreaterThanOrEqual(44);
    }
  }
});


test("each range tap applies the exact position once while a cancelled drag changes nothing", async ({ page }) => {
  await page.locator(".theme-toggle").tap();
  const field = page.locator(".field-position-slider");
  const count = (await stored(page)).adjustments.length;
  await tapAt(field, 44);
  await expect(page.locator(".fieldline-context-row")).toContainText("OWN 44");
  expect((await stored(page)).adjustments).toHaveLength(count + 1);
  const box = (await field.boundingBox())!;
  const y = box.y + box.height * .6;
  await page.mouse.move(box.x + box.width * .7, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .7, y - 34);
  await page.mouse.up();
  await expect(field).toHaveValue("44");
  expect((await stored(page)).adjustments).toHaveLength(count + 1);
  await page.locator(".yard-mode button").last().tap();
  await page.locator(".save-play-action").tap();
  const lower = page.locator(".spot-slider input");
  await tapAt(lower, 70);
  const first = Number(await lower.inputValue());
  expect(first).toBeGreaterThan(65);
  await expect(field).toHaveValue(String(first));
  await tapAt(field, 64);
  await expect(lower).toHaveValue("64");
  await expect(page.locator(".projection strong")).toContainText("+20");
  await field.press("ArrowRight");
  await expect(lower).toHaveValue("65");
  await page.locator(".confirm-spot").tap();
  const record = await stored(page);
  expect(record.plays.at(-1)).toMatchObject({ before: { ball: 44 }, after: { ball: 65 }, yards: 21 });
  expect(record.adjustments).toHaveLength(count + 1);
});


test("two field taps mark a punt catch and return in the receiving team's direction without committing a cancelled edit", async ({ page }) => {
  await button(page, "Feld öffnen").tap();
  await button(page, "DUS spielt nach rechts").tap();
  await page.locator(".expanded-field .finish-field").tap();
  await page.locator(".more-kinds").tap();
  await page.locator(".play-type-grid").getByRole("button", { name: /Punt/ }).tap();
  await button(page, "Return erfassen").tap();
  const panel = page.getByRole("dialog");
  const field = panel.locator(".playing-field");
  const start = panel.getByRole("spinbutton", { name: "Return von" });
  const end = panel.getByRole("spinbutton", { name: "Return bis" });
  await expect(field).toHaveAccessibleName("Start des Returns auf dem Feld");
  await tapAt(field, 82);
  await expect(start).toHaveValue("18");
  await expect(field).toHaveAccessibleName("Ende des Returns auf dem Feld");
  await tapAt(field, 68);
  await expect(end).toHaveValue("32");
  await field.press("ArrowRight");
  await expect(end).toHaveValue("31");
  await panel.locator(".return-markers button").first().tap();
  await field.press("ArrowLeft");
  await expect(start).toHaveValue("19");
  await expect(field).toHaveAccessibleName("Start des Returns auf dem Feld");
  await button(page, "Abbrechen").tap();
  expect((await draft(page)).returns).toHaveLength(0);
  await button(page, "Return erfassen").tap();
  await tapAt(field, 82);
  await tapAt(field, 68);
  await panel.locator(".jersey-select select").selectOption("7");
  await expect(panel.locator(".ruling-confirm")).toContainText("CGN · 1. & 10 · OWN 32");
  await button(page, "Übernehmen").tap();
  await expect(page.locator(".kick-panel")).toContainText("Punt · 30 Yds");
  await page.locator(".save-play-action").tap();
  const snap = (await stored(page)).plays.at(-1)!;
  expect(snap).toMatchObject({
    yards: 30, returns: [{ type: "punt", from: 18, to: 32, player: "7", team: "away" }],
    after: { possession: "away", ball: 32 },
  });
});

test("a return fumble links the shared spot and mirrors the final runner when possession changes", async ({ page }) => {
  await button(page, "Pass").tap();
  await button(page, "Interception").tap();
  await button(page, "Return erfassen").tap();
  const dialog = page.getByRole("dialog");
  const field = dialog.locator(".playing-field");
  await tapAt(field, 20);
  await tapAt(field, 43);
  await dialog.locator(".jersey-select select").first().selectOption("7");
  await dialog.getByRole("checkbox", { name: "Fumble am Ende" }).check();
  await button(page, "Recovery").tap();
  const parts = dialog.locator(".return-card");
  await expect(parts).toHaveCount(2);
  await expect(field).toHaveAccessibleName("Ende des Returns auf dem Feld");
  const from = parts.last().getByRole("spinbutton", { name: "Return von" });
  await expect(from).toHaveValue("43");
  await expect(parts.last().getByRole("button", { name: "Gegnerische Feldhälfte" }).first()).toHaveAttribute("aria-pressed", "true");
  await tapAt(field, 66);
  await parts.last().locator(".jersey-select select").selectOption("81");
  await parts.last().locator(".return-markers button").first().tap();
  await tapAt(field, 54);
  await expect(parts.first().getByRole("spinbutton", { name: "Return bis" })).toHaveValue("46");
  const owner = parts.last().getByRole("combobox", { name: "Team", exact: true });
  await owner.selectOption("away");
  await expect(parts.last().locator(".jersey-select select")).toHaveValue("");
  await expect(parts.last().getByRole("spinbutton", { name: "Return bis" })).toHaveValue("34");
  await expect(parts.last().getByRole("button", { name: "Eigene Feldhälfte" }).first()).toHaveAttribute("aria-pressed", "true");
  await owner.selectOption("home");
  await parts.last().locator(".jersey-select select").selectOption("81");
  await button(page, "Übernehmen").tap();
  await page.locator(".save-play-action").tap();
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    after: { ball: 66, possession: "home", down: 1 },
    returns: [
      { from: 20, to: 46, type: "interception", fumbled: true, player: "7" },
      { from: 54, to: 66, type: "fumble", team: "home", player: "81" },
    ],
  });
});

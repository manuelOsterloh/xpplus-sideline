import type { Page } from "@playwright/test";
import { resolve } from "node:path";
import { button, expect, navigate, noHorizontalScroll, openGame, test } from "./fixtures";

// Automated checks complement the touchscreen flows, they cannot replace
// VoiceOver or usability testing at the field.
async function scan(page: Page, state: string) {
  await noHorizontalScroll(page);
  const violations = await page.evaluate(async () => {
    await document.fonts.ready;
    const { axe } = window as Window & typeof globalThis & { axe: typeof import("axe-core") };
    const result = await axe.run(document, {
      runOnly: { type: "tag", values: [
        "wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice",
      ] },
      resultTypes: ["violations"],
    });
    return result.violations.map(({ id, nodes }) => ({
      id, nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
    }));
  });
  expect.soft(violations, state).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await openGame(page);
  await page.addScriptTag({ path: resolve("node_modules/axe-core/axe.min.js") });
});

test("capture, dialogs and navigation remain labeled at tablet and phone sizes", async ({ page }) => {
  await scan(page, "Live");
  await page.locator(".play-type-grid button").nth(1).tap();
  await scan(page, "Pass");
  await page.locator(".player-more").first().tap();
  await scan(page, "Jersey picker");
  await page.keyboard.press("Escape");
  await page.locator(".credits-button").tap();
  await scan(page, "Details");
  await page.locator(".play-details .enter-number").first().tap();
  await scan(page, "Tackler");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.locator(".settings-access").tap();
  for (const tab of await page.locator(".preference-tabs button").all()) {
    await tab.tap();
    await scan(page, await tab.innerText());
  }
  await page.keyboard.press("Escape");
  await page.locator(".theme-toggle").tap();
  await page.locator(".language-switch").selectOption("en");
  await page.setViewportSize({ width: 390, height: 844 });
  await scan(page, "Night");
  await page.locator(".tab-dock .more-tabs").tap();
  await scan(page, "Menu");
});

test("analysis, roster and game management remain accessible", async ({ page }) => {
  for (const name of ["Spiel", "Verlauf", "Playbook", "Saison", "Kader"]) {
    await navigate(page, name);
    await scan(page, name);
  }
  await button(page, "Kader als CSV").tap();
  await page.getByRole("dialog").locator("textarea").fill("99\tA. Muster\tWR");
  await scan(page, "CSV");
  await page.keyboard.press("Escape");
  await navigate(page, "Analyse");
  for (const tab of await page.locator(".report-tabs button").all()) {
    await tab.tap();
    await scan(page, await tab.innerText());
  }
  await page.locator(".export-button").tap();
  await button(page, "Spielbericht").tap();
  await scan(page, "Print preview");
  await page.setViewportSize({ width: 320, height: 640 });
  await scan(page, "Compact print preview");
});

test("penalties and kicking details have accessible controls in both themes", async ({ page }) => {
  await page.locator(".more-kinds").tap();
  await page.locator(".play-type-grid").getByRole("button", { name: /Punt/ }).tap();
  await scan(page, "Punt");
  await button(page, "Return erfassen").tap();
  await scan(page, "Punt return");
  await page.keyboard.press("Escape");
  await page.locator(".theme-toggle").tap();
  await button(page, "Strafe").tap();
  await button(page, "Offensive Pass Interference").tap();
  await scan(page, "Offense penalty");
});

test("the field guide, game controls and challenge dialog use clear touch targets", async ({ page }) => {
  await button(page, "Anleitung öffnen").tap();
  const topics = page.locator(".guide details");
  await expect(topics).toHaveCount(6);
  await topics.last().locator("summary").tap();
  await scan(page, "Offline instructions");
  await topics.last().getByRole("button").tap();
  await expect(page.locator("#tablet-preferences")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.locator(".game-controls").tap();
  await scan(page, "Timeout and challenge controls");
  await page.locator(".challenge-teams button").first().tap();
  await scan(page, "Challenge");
  await page.keyboard.press("Escape");
  await page.locator("#inline-situation .dismiss").tap();
  await page.locator(".language-switch").selectOption("en");
  await page.setViewportSize({ width: 320, height: 685 });
  await page.locator(".tab-dock .more-tabs").tap();
  await page.locator(".more-navigation button").last().tap();
  await topics.first().locator("summary").tap();
  await scan(page, "English guide");
  await topics.first().getByRole("button").tap();
  await expect(page.locator(".roster-manager")).toBeVisible();
});


test("roster invitations, QR codes and profile creation are accessible on small screens", async ({ page }) => {
  await navigate(page, "Kader");
  await page.locator(".open-invites").first().tap();
  const link = page.locator(".share-link input");
  await expect(link).toHaveValue(/#midfield-invite=/);
  const target = await link.inputValue();
  await scan(page, "Invitation");
  await page.setViewportSize({ width: 320, height: 640 });
  await button(page, "QR-Code").tap();
  await expect(page.locator(".profile-qr img")).toBeVisible();
  await scan(page, "QR code");
  await page.keyboard.press("Escape");
  await button(page, "Antwort").tap();
  await scan(page, "Reply");
  await page.goto(target);
  await expect(page.locator(".player-profile")).toBeVisible();
  await scan(page, "Profile form");
  await page.locator(".profile-page header select").selectOption("en");
  await scan(page, "Profile form EN");
});


test("end time controls fit the tablet, small phone and landscape with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator(".offline-state").tap();
  await button(page, "Endzeit").tap();
  await page.keyboard.press("Escape");
  await page.locator(".clock-entry").tap();
  await scan(page, "End time keys");
  await page.keyboard.type("402");
  await page.setViewportSize({ width: 320, height: 600 });
  await scan(page, "End time at 320");
  await page.setViewportSize({ width: 760, height: 375 });
  await scan(page, "End time landscape");
  await expect(button(page, "Play speichern")).toBeInViewport({ ratio: 1 });
});


test("expanded field exposes the end spot and direction in both themes", async ({ page }) => {
  await button(page, "Feld öffnen").tap();
  await button(page, "Endpunkt ein Yard vor").tap();
  await scan(page, "Field");
  await button(page, "DUS spielt nach links").tap();
  await page.locator(".language-switch").selectOption("en");
  await page.locator(".theme-toggle").tap();
  await page.setViewportSize({ width: 320, height: 600 });
  await scan(page, "Field, left, English, dark");
});

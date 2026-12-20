import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { DRAFT_KEY } from "../shared/draft";
import { STORAGE_KEY, RECOVERY_KEY } from "../shared/storage";
import { button, expect, noHorizontalScroll, openGame, startGame, stored, test } from "./fixtures";

async function downloadText(page: Page, name: string) {
  const started = page.waitForEvent("download");
  await button(page, name).tap();
  return readFile(await (await started).path(), "utf8");
}

function deviceData(page: Page) {
  return page.evaluate(keys => keys.map(key => localStorage.getItem(key)), [STORAGE_KEY, DRAFT_KEY, RECOVERY_KEY]);
}

test("an offline recovery copy keeps a whole game and draft without silently replacing the original", async ({ page, preview }) => {
  await openGame(page);
  await startGame(page, "Tigers", "TGR", "2026");
  await button(page, "Touchback").tap();
  await page.locator(".save-play-action").tap();
  await page.locator(".bar-note input").fill("Blue 42");
  await expect(page.locator(".app-shell")).toHaveAttribute("data-offline-phase", "Vollständig");
  const live = await stored(page);
  const damaged = JSON.stringify({ ...live, archive: [null] });
  await preview.stop();
  await page.evaluate(([key, data]) => localStorage.setItem(key!, data!), [STORAGE_KEY, damaged]);
  const before = await deviceData(page);
  await page.reload();
  await expect(page.locator(".storage-alert")).toContainText("nicht lesbar");
  await page.setViewportSize({ width: 320, height: 640 });
  await noHorizontalScroll(page);
  await button(page, "Sicherung laden").tap();
  await expect(page.locator(".recovery-section")).toContainText("Demospiel");
  await expect(button(page, "JSON sichern")).toHaveCount(0);
  expect(await downloadText(page, "Originaldaten sichern")).toBe(damaged);
  const recovered = JSON.parse(await downloadText(page, "Kopie sichern"));
  expect(recovered).toMatchObject({ gameId: live.gameId, draft: { input: { note: "Blue 42" } }, archive: [] });
  expect(recovered.plays).toEqual(live.plays);
  await button(page, "Kopie prüfen").tap();
  const panel = page.locator(".backup-preview");
  await expect(panel).toContainText("TGR");
  await expect(panel).toContainText("Die nächste Eingabe ist mitgesichert");
  await noHorizontalScroll(page);
  await button(page, "Abbrechen").tap();
  expect(await deviceData(page)).toEqual(before);
  await page.setViewportSize({ width: 1024, height: 768 });
  await button(page, "Kopie prüfen").tap();
  await panel.getByRole("button", { name: "Übernehmen" }).tap();
  await expect(page.locator(".storage-alert")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".bar-note input")).toHaveValue("Blue 42");
  expect((await deviceData(page))[2]).toBe(damaged);
  expect((await stored(page)).plays).toEqual(live.plays);
});

test("an unreadable live match offers a separate archive transfer in English", async ({ page, preview }) => {
  await openGame(page);
  await startGame(page, "Tigers", "TGR", "2026");
  await button(page, "Touchback").tap();
  await page.locator(".save-play-action").tap();
  await startGame(page, "Bears", "BER", "2026");
  await page.locator(".language-switch").selectOption("en");
  await expect(page.locator(".app-shell")).toHaveAttribute("data-offline-phase", "Vollständig");
  await preview.stop();
  await page.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.plays = [{}];
    localStorage.setItem(key, JSON.stringify(data));
  }, STORAGE_KEY);
  const before = await deviceData(page);
  await page.reload();
  await page.locator(".storage-alert button").first().tap();
  await expect(page.locator(".recovery-section")).toContainText("Recover data");
  await expect(button(page, "Check copy")).toHaveCount(0);
  const file = JSON.parse(await downloadText(page, "Save archive · 1"));
  expect(file.format).toBe("midfield-archive");
  expect(file.archive).toHaveLength(1);
  expect(file.archive[0].game.club.opponent).toBe("Tigers");
  expect(file.archive[0].game.plays[0].result).toBe("touchback");
  expect(await deviceData(page)).toEqual(before);
});

test("temporary storage denial allows a deliberate retry and persists the current draft offline", async ({ page, preview }) => {
  await page.addInitScript(() => {
    const read = Storage.prototype.getItem;
    let denied = read.call(localStorage, "ready") !== "1";
    window.addEventListener("allow-storage", () => {
      denied = false;
      localStorage.setItem("ready", "1");
    });
    Storage.prototype.getItem = function (key) {
      if (denied) throw new DOMException("Test blocked device", "SecurityError");
      return read.call(this, key);
    };
  });
  await openGame(page);
  await expect(page.locator(".storage-alert")).toContainText("Kein Zugriff");
  await expect(page.locator(".app-shell")).toHaveAttribute("data-offline-phase", "Vollständig");
  await preview.stop();
  await page.locator(".bar-note input").fill("Back in play");
  await button(page, "Erneut").tap();
  await expect(page.locator(".storage-alert")).toContainText("Kein Zugriff");
  await page.evaluate(() => window.dispatchEvent(new Event("allow-storage")));
  expect(await deviceData(page)).toEqual([null, null, null]);
  await button(page, "Erneut").tap();
  await expect(page.locator(".storage-alert")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".bar-note input")).toHaveValue("Back in play");
  await expect(page.locator(".storage-alert")).toHaveCount(0);
});

test("recovery from an imported file does not mix in the live draft or replace either device copy on inspection", async ({ page, preview }) => {
  await openGame(page);
  await startGame(page, "Wolves", "WLV", "2026");
  await page.locator(".bar-note input").fill("My local draft");
  await expect(page.locator(".app-shell")).toHaveAttribute("data-offline-phase", "Vollständig");
  const live = await stored(page);
  const fromOtherTablet = JSON.stringify({ ...live, archive: [{ id: "incomplete" }] });
  await preview.stop();
  const before = await deviceData(page);
  await page.locator(".settings-access").tap();
  await button(page, "Daten").tap();
  const upload = page.locator(".data-panel input[type=file]");
  const file = { name: "original.json", mimeType: "application/json", buffer: Buffer.from(fromOtherTablet) };
  await upload.setInputFiles(file);
  const block = page.locator(".file-recovery");
  await expect(block).toContainText("Daten aus Datei retten");
  const copy = JSON.parse(await downloadText(page, "Kopie sichern"));
  expect(copy.gameId).toBe(live.gameId);
  expect(copy.draft).toBeUndefined();
  await button(page, "Kopie prüfen").tap();
  await expect(page.locator(".backup-preview")).toContainText("Gerettete Kopie");
  await expect(block).toHaveCount(0);
  await button(page, "Abbrechen").tap();
  await upload.setInputFiles({ ...file, buffer: Buffer.from("broken") });
  await expect(page.locator(".data-panel [role=alert]")).toContainText("JSON");
  await expect(block).toHaveCount(0);
  expect(await deviceData(page)).toEqual(before);
});

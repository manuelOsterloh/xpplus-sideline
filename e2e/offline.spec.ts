import { readFile } from "node:fs/promises";
import { type Page } from "@playwright/test";
import { button, expect, navigate, openGame, stored, test } from "./fixtures";
import { STORAGE_KEY } from "../shared/storage";
import { DRAFT_KEY } from "../shared/draft";

async function offlineReady(page: Page) {
  await expect(page.locator(".app-shell")).toHaveAttribute("data-offline-phase", "Vollständig");
  await expect(page.locator(".offline-state")).not.toHaveAccessibleName(/Update/);
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

test("an interrupted spot survives an offline cold start and language change", async ({
  page, preview, context,
}) => {
  await openGame(page);
  await offlineReady(page);
  await page.locator(".play-type-grid button").nth(1).tap();
  await page.locator(".direction button").first().tap();
  await page.locator(".bar-note input").fill("DB <check> – Müller");
  await page.locator(".language-switch").selectOption("en");
  await page.locator(".yard-mode button").last().tap();
  await page.locator(".save-play-action").tap();
  await expect(page.locator(".confirm-yardage")).toBeVisible();
  const pending = (await stored(page)).plays.at(-1)!;
  expect(pending.autoYardsPending).toBe(true);
  await page.locator(".confirm-yardage .spot-slider input").fill(String(pending.before.ball + 7));
  await expect(page.locator(".projection strong")).toContainText("+7");
  await preview.stop();
  await page.close();

  const reopened = await context.newPage();
  await reopened.goto("/#live", { waitUntil: "domcontentloaded" });
  await offlineReady(reopened);
  await expect(reopened.locator("html")).toHaveAttribute("lang", "en");
  await expect(reopened.locator(".projection strong")).toContainText("+7");
  await reopened.locator(".confirm-spot").tap();
  await expect(reopened.locator(".capture-panel")).toBeVisible();
  expect((await stored(reopened)).plays.at(-1)).toMatchObject({
    id: pending.id, note: "DB <check> – Müller", yards: 7, direction: "Links",
    after: { ball: pending.before.ball + 7 }, autoYardsPending: false,
  });
  await reopened.locator(".language-switch").selectOption("de");
  await reopened.reload({ waitUntil: "domcontentloaded" });
  await offlineReady(reopened);
  await expect(reopened.locator("html")).toHaveAttribute("lang", "de");
  for (const name of ["Spiel", "Verlauf", "Playbook", "Saison", "Kader", "Analyse", "Erfassen"]) {
    await navigate(reopened, name);
  }

  // A stale readiness flag must not survive the loss of a required file.
  await reopened.evaluate(async () => {
    const cache = await caches.open((await caches.keys()).find((n) => n.startsWith("sideline-shell-"))!);
    if (!await cache.delete("/midfield-logo-white.png")) throw Error("Asset missing before test");
    navigator.serviceWorker.controller!.postMessage("CHECK_READY");
  });
  await expect(reopened.locator(".app-shell")).toHaveAttribute("data-offline-phase", "Unvollständig");
  await preview.start();
  await reopened.locator(".offline-state").tap();
  await button(reopened, "Erneut prüfen").tap();
  await offlineReady(reopened);
  expect(await reopened.evaluate(async () => !!await caches.match("/midfield-logo-white.png"))).toBe(true);
});

test("an observer keeps the draft intact and fast repeated taps save one play", async ({
  page, context,
}) => {
  await openGame(page);
  await page.locator(".theme-toggle").tap();
  const count = (await stored(page)).plays.length;
  await page.locator(".play-type-grid button").nth(1).tap();
  await page.locator(".quick-yards button").nth(1).tap();
  await page.locator(".bar-note input").fill("Draft A");
  const other = await context.newPage();
  await other.goto("/#dashboard");
  await navigate(other, "Erfassen");
  await expect(other.locator(".bar-note input")).toHaveValue("Draft A");
  await other.locator(".bar-note input").fill("Draft B");
  await expect(page.locator(".bar-note input")).toHaveValue("Draft B");
  await navigate(other, "Verlauf");
  await page.locator(".save-play-action").evaluate((el) => {
    for (let i = 0; i < 3; i++) (el as HTMLButtonElement).click();
  });
  await expect(other.locator(".log-list")).toContainText("Draft B");
  const saved = await stored(page);
  expect(saved.plays.length).toBe(count + 1);
  expect(saved.plays.at(-1)).toMatchObject({ note: "Draft B", yards: 5 });

  // Simulate a suspended tab attempting to save before its storage event arrives.
  await page.evaluate((key) => {
    const game = JSON.parse(localStorage.getItem(key)!);
    game.club.name = "External update";
    localStorage.setItem(key, JSON.stringify(game));
    document.querySelector<HTMLButtonElement>(".theme-toggle")!.click();
  }, STORAGE_KEY);
  await expect(page.locator(".storage-alert")).toBeVisible();
  expect((await stored(page)).club.name).toBe("External update");
  await button(page, "Stand laden").tap();
  await page.getByRole("dialog").getByRole("button", { name: "Stand laden" }).tap();
  await expect(page.locator(".storage-alert")).toHaveCount(0);
  expect((await stored(page)).club.name).toBe("External update");
});

test("reviewing the most recent gain preserves the next play against the corrected spot", async ({ page }) => {
  await openGame(page);
  await page.locator(".play-type-grid button").nth(1).tap();
  await page.locator(".quick-yards button").nth(1).tap();
  const note = page.locator(".bar-note input");
  await note.fill("Next play, already called");
  await navigate(page, "Verlauf");
  await page.locator(".review-play").first().tap();
  const review = page.locator(".review-dialog");
  await review.locator(".ruling-grid input[type=number]").first().fill("8");
  await review.locator(":scope > label input").fill("Spot corrected");
  await review.locator(".review-actions .primary").tap();
  await expect(review).toHaveCount(0);
  const last = (await stored(page)).plays.at(-1)!;
  expect(last.yards).toBe(8);
  const after = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), DRAFT_KEY);
  expect(after.anchor).toEqual(last.after);
  await page.reload();
  await navigate(page, "Erfassen");
  await expect(note).toHaveValue("Next play, already called");
  await page.locator(".save-play-action").tap();
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    before: last.after, kind: "pass", yards: 5, note: "Next play, already called",
  });
});

test("a full local store always keeps a paired game and draft until retry", async ({ page }) => {
  await openGame(page);
  await page.locator(".theme-toggle").tap();
  const note = page.locator(".bar-note input");
  await note.fill("Snap preserved");
  const original = await stored(page);
  const readDraft = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), DRAFT_KEY);
  const paired = await readDraft();
  const failure = (key: string) => page.evaluate((target) => {
    document.documentElement.dataset.failKey = target;
  }, key);
  await page.evaluate(() => {
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === document.documentElement.dataset.failKey) throw new DOMException("Test", "QuotaExceededError");
      save.call(this, key, value);
    };
  });
  await failure(STORAGE_KEY);
  await page.locator(".save-play-action").tap();
  const warning = page.locator(".storage-alert");
  await expect(warning).toBeVisible();
  expect(await stored(page)).toEqual(original);
  expect(await readDraft()).toEqual(paired);
  await failure("");
  await warning.getByRole("button", { name: "Erneut" }).tap();
  await expect(warning).toHaveCount(0);
  const current = (await stored(page)).plays;
  expect(current).toHaveLength(original.plays.length + 1);
  expect(current.at(-1)?.note).toBe("Snap preserved");
  expect((await readDraft()).playId).toBe(current.at(-1)?.id);
  await failure(DRAFT_KEY);
  await note.fill("Recover this draft");
  await expect(warning).toContainText("Entwurf nicht gesichert");
  expect((await readDraft()).input.note).toBe("");
  await failure("");
  await warning.getByRole("button", { name: "Erneut" }).tap();
  await expect(warning).toHaveCount(0);
  await page.reload();
  await expect(note).toHaveValue("Recover this draft");
});

test("a damaged offline shell starts from its exact fallback and a bad asset is repaired online", async ({ page, preview }) => {
  await openGame(page);
  await offlineReady(page);
  await page.locator(".bar-note input").fill("Fallback");
  const original = await page.evaluate(async () => (await caches.match("/index.html"))!.text());
  await preview.stop();
  await page.evaluate(async () => {
    const cache = await caches.open((await caches.keys()).find((name) => name.startsWith("sideline-shell-"))!);
    await cache.put("/index.html", new Response("broken shell"));
    await cache.put("/midfield-logo-white.png", new Response("broken asset"));
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".bar-note input")).toHaveValue("Fallback");
  await expect(page.locator(".app-shell")).toHaveAttribute("data-offline-phase", "Unvollständig");
  await preview.start();
  await page.locator(".offline-state").tap();
  await button(page, "Erneut prüfen").tap();
  await offlineReady(page);
  await expect(page.locator(".package-check")).toContainText("Dateien geprüft");
  expect(await page.evaluate(async () => {
    const index = await caches.match("/index.html");
    const image = await caches.match("/midfield-logo-white.png");
    return [await index!.text(), image!.headers.get("Content-Type")];
  })).toEqual([original, "image/png"]);
});

test("a waiting build is activated on command and keeps the draft offline with an observer open", async ({
  page, context, preview,
}) => {
  await openGame(page);
  await offlineReady(page);
  const versions = () => page.evaluate(async () =>
    (await caches.keys()).filter((name) => name.startsWith("sideline-shell-")));
  const first = (await versions())[0]!;
  await page.locator(".bar-note input").fill("Update break");
  const other = await context.newPage();
  await other.goto("/#dashboard");
  await offlineReady(other);
  await preview.updateBuild();
  await page.locator(".offline-state").tap();
  await button(page, "Paket prüfen").tap();
  await expect(button(page, "Update laden")).toBeEnabled({ timeout: 15_000 });
  await expect.poll(versions).toHaveLength(2);
  expect(await page.evaluate(async () => !!(await navigator.serviceWorker.ready).waiting)).toBe(true);
  await preview.stop();
  await Promise.all([
    page.waitForEvent("domcontentloaded"),
    button(page, "Update laden").tap(),
  ]);
  await offlineReady(page);
  await expect(page.locator(".bar-note input")).toHaveValue("Update break");
  await expect(other.locator(".game-analysis")).toBeVisible();
  expect(await versions()).toContain(first);
  expect(await page.evaluate(() => fetch("/new-version.txt").then((response) => response.text()))).toBe("second");
  await other.close();
  await page.reload({ waitUntil: "domcontentloaded" });
  await offlineReady(page);
  await expect.poll(versions).not.toContain(first);
  await expect(page.locator(".bar-note input")).toHaveValue("Update break");
});


test("an English game report works offline and prints just the sheet without private notes", async ({
  page, preview, browserName,
}) => {
  await openGame(page);
  await offlineReady(page);
  await page.locator(".language-switch").selectOption("en");
  await page.locator(".bar-note input").fill("Private notes");
  await preview.stop();
  await page.locator(".tab-dock button").nth(2).tap();
  await page.locator(".export-button").tap();
  await button(page, "Game report").tap();
  await expect(page).toHaveTitle(/Game report.*DUS.*CGN/);
  const previewSheet = page.locator(".report-preview .match-sheet");
  await expect(previewSheet).toContainText("Score by quarter");
  await expect(previewSheet).toContainText("#12 Max Weber");
  await expect(previewSheet).toContainText("10.4");
  await expect(previewSheet).not.toContainText("Private notes");
  await page.getByLabel("Show player names").uncheck();
  await expect(previewSheet).not.toContainText("Max Weber");
  await page.setViewportSize({ width: 320, height: 640 });
  const dimension = await page.locator(".report-preview").evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(dimension).toBe(0);
  await page.emulateMedia({ media: "print" });
  const paper = page.locator(".midfield-print");
  await expect(paper).toBeVisible();
  await expect(page.locator(".app-shell")).not.toBeVisible();
  await expect(paper).not.toContainText("Max Weber");
  await expect(paper).toContainText("#12");
  if (browserName === "chromium") {
    const pdf = await page.pdf({ format: "A4", preferCSSPageSize: true });
    expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  }
  await page.emulateMedia({ media: "screen" });
  await page.keyboard.press("Escape");
  await expect(page.locator(".drawer")).toBeVisible();
  await expect(page.locator(".midfield-print")).toHaveCount(0);
  await expect(page).not.toHaveTitle(/Game report/);
});

test("a stale editor can export its work and choose the newer draft before either snap has been saved", async ({ page }) => {
  await openGame(page);
  const note = page.locator(".bar-note input");
  await note.fill("Before suspension");
  // A different tab wrote between frames. Delay the notification explicitly.
  await page.evaluate((key) => {
    const other = JSON.parse(localStorage.getItem(key)!);
    other.input.note = "Latest call";
    localStorage.setItem(key, JSON.stringify(other));
  }, DRAFT_KEY);
  await note.fill("My unsaved call");
  const alert = page.locator(".storage-alert");
  await expect(alert).toContainText("anderer Tab");
  await expect(note).toHaveValue("My unsaved call");
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).input.note, DRAFT_KEY)).toBe("Latest call");
  const download = page.waitForEvent("download");
  await alert.getByRole("button", { name: "Sichern" }).tap();
  const saved = JSON.parse(await readFile(await (await download).path(), "utf8"));
  expect(saved.draft.input.note).toBe("My unsaved call");
  await button(page, "Stand laden").tap();
  await page.getByRole("dialog").getByRole("button", { name: "Stand laden" }).tap();
  await expect(alert).toHaveCount(0);
  await expect(note).toHaveValue("Latest call");
  await page.locator(".save-play-action").tap();
  expect((await stored(page)).plays.at(-1)?.note).toBe("Latest call");
});

test("an incoming play does not discard an unsaved draft when this tab has run out of storage", async ({ page, context }) => {
  await openGame(page);
  await page.locator(".theme-toggle").tap();
  const other = await context.newPage();
  await openGame(other);
  const note = page.locator(".bar-note input");
  await page.evaluate((draft) => {
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === draft) throw new DOMException("Test", "QuotaExceededError");
      save.call(this, key, value);
    };
  }, DRAFT_KEY);
  await note.fill("Held in this tab");
  const alert = page.locator(".storage-alert");
  await expect(alert).toContainText("Entwurf nicht gesichert");
  await other.locator(".bar-note input").fill("Play from other tab");
  await other.locator(".save-play-action").tap();
  await expect(alert).toContainText("anderer Tab");
  await expect(note).toHaveValue("Held in this tab");
  expect((await stored(page)).plays.at(-1)?.note).toBe("Play from other tab");
  await button(page, "Stand laden").tap();
  await page.getByRole("dialog").getByRole("button", { name: "Stand laden" }).tap();
  await expect(alert).toHaveCount(0);
  await expect(note).toHaveValue("");
  await navigate(page, "Verlauf");
  await expect(page.locator(".log-list")).toContainText("Play from other tab");
});


test("cold offline launch reconstructs missing styles and truncated scripts before the app can run", async ({
  page, preview, context,
}) => {
  await openGame(page);
  await offlineReady(page);
  await page.locator(".bar-note input").fill("Offline kickoff");
  await preview.stop();
  const damaged = await page.evaluate(async () => {
    const cache = await caches.open((await caches.keys()).find((name) => name.startsWith("sideline-shell-"))!);
    const files = (await cache.keys()).filter((r) => /\.(css|js)$/.test(r.url));
    for (const request of files) {
      if (request.url.endsWith(".css")) await cache.delete(request);
      else await cache.put(request, new Response("throw Error('damaged script')", {
        headers: { "Content-Type": "text/javascript" },
      }));
    }
    return files.map((r) => r.url);
  });
  expect(damaged.some((file) => file.endsWith(".js"))).toBe(true);
  expect(damaged.some((file) => file.endsWith(".css"))).toBe(true);
  await page.close();
  const tab = await context.newPage();
  await openGame(tab);
  await offlineReady(tab);
  await expect(tab.locator(".bar-note input")).toHaveValue("Offline kickoff");
  await expect(tab.locator(".save-play-action")).toHaveCSS("display", "flex");
  await tab.locator(".quick-yards button").nth(1).tap();
  await tab.locator(".save-play-action").tap();
  expect((await stored(tab)).plays.at(-1)).toMatchObject({ note: "Offline kickoff", yards: 5 });
  expect(await tab.evaluate(async (urls) => Promise.all(urls.map(async (url) => {
    const file = await caches.match(url);
    const expected = url.endsWith(".css") ? "text/css" : "text/javascript";
    return file?.headers.get("Content-Type")?.startsWith(expected) && (await file.text()).length > 32;
  })), damaged)).toEqual(damaged.map(() => true));
});


test("every typeface is available on the first offline tab and on a cold start", async ({ page, context, preview }) => {
  await openGame(page);
  await offlineReady(page);
  const network: string[] = [];
  context.on("requestfailed", (request) => {
    if (request.resourceType() === "font") network.push(request.url());
  });
  await preview.stop();
  for (const startup of ["first", "cold"]) {
    const current = startup === "first" ? page : await context.newPage();
    if (current !== page) await openGame(current);
    const fonts = await current.evaluate(async () => {
      // Barlow 600 is used by the end-of-play clock keypad. The keypad
      // need not have been opened while the server was available.
      const faces = Array.from(document.fonts);
      await Promise.all(faces.map((face) => face.load()));
      await document.fonts.ready;
      return faces.map((face) => face.family.replace(/["']/g, "") + " " + face.weight + " " + face.status);
    });
    expect(fonts).toEqual(expect.arrayContaining([
      "DM Sans 400 loaded", "DM Sans 500 loaded", "DM Sans 600 loaded", "DM Sans 700 loaded",
      "Barlow Condensed 600 loaded", "Barlow Condensed 700 loaded",
    ]));
    expect(network).toEqual([]);
  }
});

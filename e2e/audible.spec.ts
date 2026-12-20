import { button, expect, navigate, noHorizontalScroll, openGame, stored, test } from "./fixtures";

test("dictation proposes tags, audible keeps both calls, and possession changes only on save", async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { SpeechRecognition: class {
      onresult!: (event: unknown) => void;
      onend!: () => void;
      start() {
        this.onresult({ results: [[{ transcript: "Elf Shotgun Trips Right Jet Mesh" }]] });
        this.onend();
      }
      abort() {}
    } });
  });
  await openGame(page);
  await page.locator(".play-type-grid button").nth(1).tap();
  await button(page, "Interception").tap();
  await page.locator("#own-call .voice-open").tap();
  await button(page, "Aufnahme starten").tap();
  await expect(page.locator(".speech strong")).toHaveText("11 · Shotgun · Trips Right · Jet · Mesh");
  await button(page, "Call übernehmen").tap();
  await expect(page.locator(".possession-popup")).toHaveCount(0);
  await expect(page.locator(".play-check")).toContainText("Interception");
  await expect.poll(() => page.locator(".topbar").evaluate(el => el.getBoundingClientRect().top)).toBe(0);
  await button(page, "Audible").tap();
  const dialog = page.getByRole("dialog");
  await dialog.locator(".snap-choice select").selectOption("Wildcat");
  await dialog.getByRole("button", { name: "Power", exact: true }).tap();
  await button(page, "Audible übernehmen").tap();
  await expect(page.locator(".play-check")).toContainText("Wildcat");
  await page.reload();
  await expect(page.locator(".audible-button")).toHaveAttribute("aria-pressed", "true");
  await page.locator(".save-play-action").tap();
  await expect(page.locator(".possession-popup strong")).toContainText("CGN");
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    audibleFrom: "11 · Shotgun · Trips Right · Jet · Mesh", snap: "Wildcat", concept: "Power", result: "interception",
  });
  await navigate(page, "Verlauf");
  await expect(page.getByText(/Ursprünglicher Call.*Mesh/).first()).toBeVisible();
});

test("local scorer sign-in and logout keep credentials outside the shared game", async ({ page }) => {
  await openGame(page);
  await page.locator(".scorer-button").tap();
  await button(page, "Profil erstellen").tap();
  const form = page.locator(".scorer-form");
  await form.locator("input").first().fill("Mara");
  await form.locator("input[type=password]").fill("Test-password-1");
  await form.locator("button[type=submit]").tap();
  await expect(page.locator(".scorer-button")).toHaveAttribute("title", "Mara");
  await page.locator(".scorer-button").tap();
  await button(page, "Abmelden").tap();
  await page.locator(".scorer-button").tap();
  await form.locator("input").first().fill("mara");
  await form.locator("input[type=password]").fill("wrong-password");
  await form.locator("button[type=submit]").tap();
  await expect(form.getByRole("alert")).toBeVisible();
  await form.locator("input[type=password]").fill("Test-password-1");
  await form.locator("button[type=submit]").tap();
  await expect(form).toHaveCount(0);
  await page.locator(".save-play-action").tap();
  const saved = await stored(page);
  expect(saved.plays.at(-1)?.recordedBy).toBe("Mara");
  expect(JSON.stringify(saved)).not.toMatch(/Test-password-1|verifier/);
  for (const width of [320, 375, 390, 430, 481, 600, 768, 900, 1024, 1200, 1300, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await noHorizontalScroll(page);
    const hidden = await page.locator(".topbar button, .save-controls button, .bar-note input").evaluateAll(els =>
      els.filter(el => el.getBoundingClientRect().right > innerWidth + 1).map(el => el.outerHTML.slice(0, 80)));
    expect(hidden, String(width)).toEqual([]);
  }
});

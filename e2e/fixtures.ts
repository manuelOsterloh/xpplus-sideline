import { once } from "node:events";
import { access, cp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { buildOfflineBundle } from "../scripts/build-sw.mjs";
import { expect, test as base, type Page } from "@playwright/test";
import { createPreviewServer } from "../scripts/serve.mjs";
import { STORAGE_KEY, type GameSnapshot } from "../shared/storage";

interface Preview {
  url: string;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  updateBuild: () => Promise<void>;
}

// A fresh origin per test keeps service workers, settings and games isolated.
// Closing the actual HTTP server works for WebKit as well as Chromium.
export const test = base.extend<{ preview: Preview }>({
  preview: async ({}, use, info) => {
    await access(".output/public/sw.js");
    let server = createPreviewServer();
    let port = 0;
    async function start() {
      server.listen(port, "127.0.0.1");
      await once(server, "listening");
      const address = server.address();
      if (!address || typeof address === "string") throw Error("No TCP address");
      port = address.port;
    }
    async function stop() {
      if (!server.listening) return;
      const closed = once(server, "close");
      server.close();
      server.closeAllConnections();
      await closed;
    }
    // Build the optional next version in the test's own output tree. The
    // generated app used by other sessions and browser tests remains intact.
    async function updateBuild() {
      const root = info.outputPath("next-version");
      await cp(".output/public", root, { recursive: true });
      await writeFile(join(root, "new-version.txt"), "second");
      await buildOfflineBundle(root);
      await stop();
      server = createPreviewServer(root);
      await start();
    }
    await start();
    try {
      await use({ url: "http://127.0.0.1:" + port, start, stop, updateBuild });
    } finally {
      await stop();
    }
  },
  baseURL: async ({ preview }, use) => use(preview.url),
  page: async ({ page, context }, use) => {
    const errors: Error[] = [];
    context.on("weberror", (event) => errors.push(event.error()));
    await use(page);
    expect(errors).toEqual([]);
  },
});

export { expect };

export function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

export async function openGame(page: Page) {
  await page.goto("/#live");
  await expect(page.locator(".capture-panel")).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

export async function startGame(page: Page, opponent: string, short: string, year: string) {
  await navigate(page, "Spiel");
  await page.locator(".launch-new").tap();
  for (const [i, field] of [opponent, short, year].entries()) {
    await page.locator(".new-fields input").nth(i).fill(field);
  }
  await page.locator(".new-fields select").selectOption({ label: "12 min" });
  await page.locator(".new-game-form fieldset button").last().tap();
  await page.locator(".match-actions button").last().tap();
  await expect(page.locator(".capture-panel")).toBeVisible();
}

export async function stored(page: Page): Promise<GameSnapshot> {
  const raw = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);
  expect(raw).toBeTruthy();
  return JSON.parse(raw!);
}

export async function navigate(page: Page, name: string) {
  const tab = page.locator(".tab-dock").getByRole("button", { name, exact: true });
  await tab.tap();
  await expect(tab).toHaveAttribute("aria-current", "page");
}

export async function noHorizontalScroll(page: Page) {
  const width = page.viewportSize()!.width;
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
}

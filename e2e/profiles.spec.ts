import type { Page } from "@playwright/test";
import { profileLink, readProfileHash } from "../shared/profiles";
import { button, expect, navigate, noHorizontalScroll, openGame, stored, test } from "./fixtures";

async function openInvites(page: Page) {
  await navigate(page, "Kader");
  await page.locator(".open-invites").first().tap();
  const link = page.locator(".share-link input");
  await expect(link).toHaveValue(/#midfield-invite=/);
  return link.inputValue();
}

test("a player can return a link offline and the tablet reviews, renumbers and accepts it once", async ({
  page, browser, preview,
}) => {
  await openGame(page);
  await page.locator(".bar-note input").fill("Called on the sideline");
  const link = await openInvites(page);
  const guest = await browser.newContext({ locale: "en-US", viewport: { width: 390, height: 844 }, hasTouch: true });
  const errors: Error[] = [];
  guest.on("weberror", event => errors.push(event.error()));
  try {
    const player = await guest.newPage();
    await player.goto(link);
    const card = player.locator(".player-profile");
    await expect(card).toBeVisible();
    await expect(player.locator("html")).toHaveAttribute("lang", "en");
    await expect(player).toHaveTitle("Player profile · MIDFIELD");
    await expect(page.locator(".app-shell")).toHaveAttribute("data-offline-phase", "Vollständig");
    await player.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await player.waitForFunction(() => !!navigator.serviceWorker.controller);
    await preview.stop();
    await button(page, "QR-Code").tap();
    await expect(page.locator(".profile-qr img")).toBeVisible();
    await expect.poll(() => page.locator(".profile-qr img").evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await page.keyboard.press("Escape");
    await card.locator("input[name=player]").fill("Róbin Müller");
    await card.locator("input[name=jersey]").fill("22");
    await card.locator("select").selectOption("TE");
    await card.locator("textarea").fill("Slot & TE · #22");
    await expect(card.getByRole("checkbox")).not.toBeChecked();
    await button(player, "Create profile link").tap();
    const response = await player.locator(".share-link input").inputValue();
    const parsed = readProfileHash(new URL(response).hash);
    expect(parsed).toMatchObject({
      kind: "player", player: { name: "Róbin Müller", bio: "Slot & TE · #22", number: "22" },
    });
    expect(await player.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("midfield-profile-")))).toEqual([]);
    await player.setViewportSize({ width: 320, height: 680 });
    await noHorizontalScroll(player);
    await button(player, "QR code").tap();
    await expect(player.locator(".profile-qr img")).toBeVisible();
    await player.keyboard.press("Escape");
    await button(page, "Antwort").tap();
    const paste = page.locator(".reply-form textarea");
    await paste.fill(link);
    await button(page, "Profil prüfen").tap();
    await expect(page.getByRole("alert")).toContainText("vollständigen Profillink");
    await paste.fill(response);
    await button(page, "Profil prüfen").tap();
    const accept = page.locator(".profile-accept");
    await expect(accept).toContainText("Róbin Müller");
    await expect(accept).toContainText("Düsseldorf Panther");
    await button(page, "In den Kader aufnehmen").tap();
    await expect(accept.getByRole("alert")).toContainText("bereits vergeben");
    expect((await stored(page)).profiles?.invites).toHaveLength(1);
    await accept.locator("input").fill("05");
    await button(page, "In den Kader aufnehmen").tap();
    await expect(page.locator(".invitation-panel")).toHaveCount(0);
    await expect(page.locator(".squad-player").filter({ hasText: "Róbin Müller" })).toContainText("05");
    const updated = await stored(page);
    expect(updated.profiles?.invites).toEqual([]);
    const accepted = updated.roster.find((p) => p.number === "05" && p.team === "home");
    expect(accepted).toEqual({
      name: "Róbin Müller", position: "TE", team: "home", number: "05", bio: "Slot & TE · #22",
      playerId: expect.stringMatching(/^[a-f0-9-]{36}$/),
    });
    expect(response).not.toContain(accepted!.playerId!);
    expect(link).not.toContain(accepted!.playerId!);
    await navigate(page, "Erfassen");
    await expect(page.locator(".bar-note input")).toHaveValue("Called on the sideline");
    await page.goto(response);
    await expect(page.locator(".profile-page")).toContainText("nicht offen");
    await expect(page.locator(".profile-accept")).toHaveCount(0);
    await button(page, "Zum Kader").tap();
    expect(page.url()).not.toContain("midfield-player");
    await expect(page.locator(".squad-player").filter({ hasText: "Róbin Müller" })).toHaveCount(1);
    expect(errors).toEqual([]);
  } finally { await guest.close(); }
});

test("profile edits are optional and returning to the inviting browser keeps the acceptance confirmation", async ({
  page, context,
}) => {
  await openGame(page);
  const invitation = await openInvites(page);
  const sameBrowser = await context.newPage();
  await sameBrowser.goto(invitation);
  const card = sameBrowser.locator(".player-profile");
  await card.locator("input[name=player]").fill("Robin North");
  await card.locator("input[name=jersey]").fill("86");
  await card.getByRole("checkbox").check();
  await button(sameBrowser, "Profillink erstellen").tap();
  await sameBrowser.reload();
  await expect(sameBrowser.locator(".profile-page")).toContainText("Robin North");
  const link = await sameBrowser.locator(".share-link input").inputValue();
  await button(sameBrowser, "Profil bearbeiten").tap();
  await card.getByRole("checkbox").uncheck();
  await button(sameBrowser, "Profillink erstellen").tap();
  await expect(sameBrowser.locator(".share-link input")).toHaveValue(link);
  expect(await sameBrowser.evaluate(() => Object.keys(localStorage).some(k => k.startsWith("midfield-profile-")))).toBe(false);
  await sameBrowser.goto(link);
  await button(sameBrowser, "In den Kader aufnehmen").tap();
  await expect(sameBrowser.locator(".profile-page [role=status]")).toContainText("Spieler zum Kader hinzugefügt");
  await expect(page.locator(".squad-player").filter({ hasText: "Robin North" })).toBeVisible();
  expect((await stored(page)).profiles?.invites.length).toBe(0);
});

test("native sharing requires a tap and revocation invalidates the response", async ({ page }) => {
  // A test double observes the payload without opening a native share sheet
  // or transmitting the link to any other app.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", { value: () => true });
    Object.defineProperty(navigator, "share", {
      value: async (data: ShareData) => {
        document.documentElement.dataset.lastShare = data.url;
        throw new DOMException("Test cancellation", "AbortError");
      },
    });
  });
  await openGame(page);
  const link = await openInvites(page);
  const html = page.locator("html");
  expect(await html.getAttribute("data-last-share")).toBeNull();
  await button(page, "Teilen").tap();
  await expect(html).toHaveAttribute("data-last-share", link);
  await expect(page.locator(".share-link [role=status]")).toHaveCount(0);
  await button(page, "Neue Einladung").tap();
  const panel = page.locator(".invitation-panel");
  await expect(panel.locator("select option")).toHaveCount(2);
  const invitation = readProfileHash(new URL(link).hash)!;
  await panel.locator("select").selectOption(invitation.id);
  await expect(page.locator(".share-link input")).toHaveValue(link);
  await button(page, "Zurückziehen").tap();
  await button(page, "Abbrechen").tap();
  expect((await stored(page)).profiles?.invites.length).toBe(2);
  await button(page, "Zurückziehen").tap();
  await button(page, "Einladung zurückziehen").tap();
  await expect(panel.locator("select")).toHaveCount(0);
  await expect(page.locator(".share-link input")).not.toHaveValue(link);
  const response = profileLink(link, {
    kind: "player", id: invitation.id, player: { number: "77", position: "DL", name: "Example", bio: "" },
  });
  await button(page, "Antwort").tap();
  await panel.locator("textarea").fill(response);
  await button(page, "Profil prüfen").tap();
  await expect(panel.getByRole("alert")).toContainText("nicht offen");
  await expect(page.locator(".profile-accept")).toHaveCount(0);
});

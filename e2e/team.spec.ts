import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { button, expect, navigate, noHorizontalScroll, openGame, stored, test } from "./fixtures";

async function openData(page: Page) {
  await page.locator(".settings-access").tap();
  await button(page, "Daten").tap();
  await expect(page.locator(".data-panel")).toBeVisible();
}

test("a full roster import skips occupied numbers and keeps custom names and the draft", async ({ page }) => {
  await openGame(page);
  await page.locator(".bar-note input").fill("Keep this draft");
  await navigate(page, "Kader");
  await button(page, "Kader als CSV").tap();
  const csv = [
    "Nummer;Name;Position;Kurzprofil",
    ...Array.from({ length: 100 }, (_, n) =>
      [n, n === 99 ? "Jan Müller" : "Player " + n, n === 0 ? "P" : "CB", ""].join(";")),
  ].join("\r\n");
  const modal = page.getByRole("dialog");
  await modal.locator("input[type=file]").setInputFiles({
    name: "test.csv", mimeType: "text/csv", buffer: Buffer.from(csv),
  });
  await expect(modal.locator(".import-row.invalid")).toHaveCount(6);
  await button(page, "94 hinzufügen").tap();
  await expect(modal).toHaveCount(0);
  const roster = (await stored(page)).roster;
  expect(roster.filter(p => p.team === "home")).toHaveLength(100);
  expect(roster.find(p => p.team === "home" && p.number === "12")?.name).toBe("Max Weber");
  await page.locator(".player-search input").fill("mueller");
  await page.locator(".squad-player").tap();
  await modal.locator("input[name=number]").fill("22");
  await button(page, "Speichern").tap();
  await expect(modal.getByRole("alert")).toContainText("bereits vergeben");
  await modal.locator("input[name=number]").fill("99");
  await button(page, "TE").tap();
  await button(page, "Speichern").tap();
  await expect(modal).toHaveCount(0);
  await navigate(page, "Erfassen");
  await expect(page.locator(".bar-note input")).toHaveValue("Keep this draft");
  await page.locator(".more-kinds").tap();
  await button(page, "Punt").tap();
  await expect(page.locator(".player-tile.selected strong").first()).toHaveText("#0");
  await page.locator(".language-switch").selectOption("en");
  await page.setViewportSize({ width: 320, height: 730 });
  await page.locator(".tab-dock .more-tabs").tap();
  await modal.getByRole("button", { name: "Roster", exact: true }).tap();
  await button(page, "Roster CSV").tap();
  await modal.locator("select").selectOption("away");
  await modal.locator("textarea").fill("Number\tName\tPosition\n62\tName Plus\tWR");
  await button(page, "Add 1").tap();
  await expect(modal).toHaveCount(0);
  await noHorizontalScroll(page);
  expect((await stored(page)).roster).toEqual(expect.arrayContaining([
    expect.objectContaining({ number: "62", team: "away", name: "Name Plus" }),
    expect.objectContaining({ number: "99", team: "home", name: "Jan Müller", position: "TE" }),
  ]));
});

test("JSON restore previews changes and preserves a second, recoverable copy", async ({ page }) => {
  await openGame(page);
  await page.locator(".bar-note input").fill("Still drafting");
  const club = page.locator(".team-fields input").first();
  await page.locator(".settings-access").tap();
  await club.fill("Test Panthers");
  await club.blur();
  await button(page, "Daten").tap();
  const event = page.waitForEvent("download");
  await button(page, "JSON sichern").tap();
  const data = await readFile(await (await event).path());
  expect(JSON.parse(data.toString()).club.name).toBe("Test Panthers");
  expect(JSON.parse(data.toString()).draft.input.note).toBe("Still drafting");
  await page.keyboard.press("Escape");
  await page.locator(".bar-note input").fill("Second copy");
  await page.locator(".save-play-action").tap();
  const game = await stored(page);
  const upload = page.locator(".data-panel input[type=file]");
  await openData(page);
  await upload.setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await expect(page.locator(".data-panel [role=alert]")).toBeVisible();
  expect(await stored(page)).toEqual(game);
  await upload.setInputFiles({ name: "valid.json", mimeType: "application/json", buffer: data });
  await expect(page.locator(".backup-preview")).toContainText("valid.json");
  expect(await stored(page)).toEqual(game);
  await page.getByRole("dialog").getByRole("button", { name: "Übernehmen" }).tap();
  await expect(page.locator(".drawer")).toHaveCount(0);
  expect((await stored(page)).plays.length).toBe(game.plays.length - 1);
  await expect(page.locator(".bar-note input")).toHaveValue("Still drafting");
  await page.reload();
  await expect(page.locator(".bar-note input")).toHaveValue("Still drafting");
  await openData(page);
  await button(page, "Vorheriger Stand").tap();
  await page.getByRole("dialog").getByRole("button", { name: "Übernehmen" }).tap();
  await expect(page.locator(".drawer")).toHaveCount(0);
  expect((await stored(page)).plays).toEqual(game.plays);
});

test("screen wake lock is opt-in, bound to capture and recoverable on denial", async ({ page }) => {
  // A test double exercises lifecycle transitions. Browsers and devices still
  // decide if and when an actual screen wake lock is available.
  await page.addInitScript(() => {
    let calls = 0;
    Object.defineProperty(navigator, "wakeLock", {
      value: {
        async request() {
          calls++;
          document.documentElement.dataset.requests = String(calls);
          if (calls === 1) throw new DOMException("Test denial", "NotAllowedError");
          const lock = new EventTarget();
          document.documentElement.dataset.awake = "true";
          return Object.assign(lock, {
            released: false,
            async release() {
              this.released = true;
              document.documentElement.dataset.awake = "false";
              lock.dispatchEvent(new Event("release"));
            },
          });
        },
      },
    });
  });
  await openGame(page);
  const root = page.locator("html");
  const setting = page.getByRole("checkbox", { name: "Display beim Erfassen aktiv halten" });
  await page.locator(".offline-state").tap();
  await expect(setting).not.toBeChecked();
  await setting.check();
  await expect(root).toHaveAttribute("data-requests", "1");
  await button(page, "Erneut").tap();
  await expect(root).toHaveAttribute("data-awake", "true");
  await page.keyboard.press("Escape");
  await navigate(page, "Analyse");
  await expect(root).toHaveAttribute("data-awake", "false");
  await navigate(page, "Erfassen");
  await expect(root).toHaveAttribute("data-awake", "true");
  await page.locator(".offline-state").tap();
  await expect(setting).toBeChecked();
  await setting.uncheck();
  await expect(root).toHaveAttribute("data-awake", "false");
});


test("pasted formations, favorites, selection and a prior call survive catalog edits", async ({ page }) => {
  await openGame(page);
  await navigate(page, "Playbook");
  const modal = page.getByRole("dialog");
  await button(page, "Liste einfügen").tap();
  const names = Array.from({ length: 60 }, (_, i) => "Set " + (i + 1));
  await modal.locator("textarea").fill(["Shotgun", ...names, "Set 1"].join("\n"));
  await expect(modal.getByRole("status")).toContainText("2 übersprungen");
  await button(page, "60 hinzufügen").tap();
  await expect(modal).toHaveCount(0);
  await page.locator(".book-lookup input").fill("Set 32");
  await button(page, "Set 32 bearbeiten").tap();
  await button(page, "An den Anfang").tap();
  await navigate(page, "Erfassen");
  const formations = page.locator(".call-picker").getByRole("group", { name: "Formation", exact: true });
  await expect(formations.getByRole("button").first()).toHaveText("Set 32");
  await button(page, "Alle Begriffe · Formation").tap();
  await modal.getByRole("searchbox").fill("Set 60");
  await button(page, "Set 60").tap();
  await expect(modal).toHaveCount(0);
  await expect(formations.getByRole("button", { name: "Set 60" })).toHaveAttribute("aria-pressed", "true");
  await page.locator(".quick-yards button").nth(1).tap();
  await page.locator(".save-play-action").tap();
  const logged = (await stored(page)).plays.at(-1)!;
  expect(logged.formation).toBe("Set 60");
  await page.locator(".fieldline-tools .call-shortcut").tap();
  await expect(page.locator(".call-summary")).toContainText("Set 60");
  await expect(page.locator(".yard-controls input")).toHaveValue("0");
  await navigate(page, "Playbook");
  await button(page, "Set 60 bearbeiten").tap();
  await button(page, "Entfernen").tap();
  await expect(modal).toContainText("Entwurf");
  await button(page, "Entfernen").tap();
  await expect(modal).toHaveCount(0);
  await page.reload();
  await navigate(page, "Erfassen");
  const current = await stored(page);
  expect(current.playbook.some((entry) => entry.name === "Set 60")).toBe(false);
  expect(current.plays.at(-1)).toEqual(logged);
  await expect(page.locator(".call-summary")).toContainText("Set 60");
  await page.locator(".fieldline-tools .call-shortcut").tap();
  await expect(page.locator(".call-summary")).not.toContainText("Set 60");
});

test("jersey-only capture works without samples and resolves profiles on the correct team", async ({ page }) => {
  await openGame(page);
  await navigate(page, "Spiel");
  await page.locator(".launch-new").tap();
  await page.locator(".home-fields input").first().fill("Test Bears");
  await page.locator(".home-fields input").last().fill("BR");
  await expect(page.getByRole("checkbox", { name: "Beispielspieler übernehmen" })).not.toBeChecked();
  await page.locator(".new-game-form fieldset button").last().tap();
  await page.locator(".match-actions button").last().tap();
  const next = await stored(page);
  expect(next.roster).toEqual([]);
  expect(next.club.name).toBe("Test Bears");
  await page.locator(".result-options").getByRole("button", { name: "Touchback" }).tap();
  await page.locator(".save-play-action").tap();
  await page.locator(".play-type-grid button").nth(1).tap();
  const numberPad = page.locator(".jersey-pad");
  async function jersey(value: string) {
    for (const digit of value)
      await numberPad.getByRole("button", { name: digit, exact: true }).tap();
    await numberPad.locator(".use-number").tap();
    await expect(numberPad).toHaveCount(0);
  }
  await page.locator(".player-more").first().tap();
  await jersey("7");
  await page.locator(".player-more").last().tap();
  await jersey("81");
  await page.locator(".quick-yards button").nth(1).tap();
  await page.locator(".credits-button").tap();
  await page.locator(".play-details .enter-number").first().tap();
  await jersey("7");
  await page.locator(".play-details .enter-number").nth(1).tap();
  await numberPad.getByRole("button", { name: "7", exact: true }).tap();
  await expect(numberPad.locator(".use-number")).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.locator(".finish-details").tap();
  await page.locator(".save-play-action").tap();
  expect((await stored(page)).plays.at(-1)).toMatchObject({
    kind: "pass", player: "7", target: "81", tackler: "7", yards: 5,
  });
  await page.locator(".play-type-grid button").nth(1).tap();
  await expect(page.locator(".player-tile.selected strong").first()).toHaveText("#7");
  await navigate(page, "Kader");
  const home = page.locator(".squad").first();
  const away = page.locator(".squad").last();
  await expect(home.locator(".open-numbers button")).toHaveCount(2);
  await expect(away.locator(".open-numbers button")).toHaveCount(1);
  await home.locator(".open-numbers button").filter({ hasText: "#7" }).tap();
  await expect(page.locator(".player-editor .shirt-warning")).toBeVisible();
  await page.locator(".player-editor input[name=number]").fill("07");
  await page.locator(".player-editor input[name=player]").fill("Pat Seven");
  await button(page, "QB").tap();
  await button(page, "Speichern").tap();
  await expect(home.locator(".squad-player")).toContainText("Pat Seven");
  await expect(away.locator(".open-numbers button")).toContainText("#7");
  await navigate(page, "Erfassen");
  await page.reload();
  await expect(page.locator(".player-tile.selected")).toContainText("Seven");
  await expect(page.locator(".player-tile.selected strong")).toHaveText("#07");
  await navigate(page, "Kader");
  await home.locator(".squad-player").tap();
  await button(page, "Entfernen").tap();
  await button(page, "Aus Kader nehmen").tap();
  await expect(home.locator(".open-numbers button")).toHaveCount(2);
  const saved = await stored(page);
  expect(saved.roster).toHaveLength(0);
  expect(saved.plays.at(-1)).toMatchObject({ player: "07", target: "81", tackler: "7" });
});

test("real games start unassigned and the review checklist closes one gap at a time", async ({ page }) => {
  await openGame(page);
  await navigate(page, "Spiel");
  await page.locator(".launch-new").tap();
  await page.getByRole("checkbox", { name: "Beispielspieler übernehmen" }).check();
  await page.locator(".new-game-form fieldset button").last().tap();
  await page.locator(".match-actions button").last().tap();
  await expect(page.locator(".player-tile.selected")).toHaveCount(0);
  await page.locator(".player-tile").first().tap();
  await button(page, "Touchback").tap();
  await page.locator(".save-play-action").tap();
  await expect(page.locator(".player-tile")).toHaveCount(3);
  await expect(page.locator(".player-tile.selected")).toHaveCount(0);
  await page.locator(".quick-yards button").nth(1).tap();
  await page.locator(".save-play-action").tap();
  const saved = await stored(page);
  expect(saved.plays.at(-1)).toMatchObject({ kind: "run", player: "", yards: 5 });
  await navigate(page, "Verlauf");
  await page.locator(".log-check").tap();
  await button(page, "Spielernummern · 1").tap();
  await expect(page.locator(".log-list li")).toHaveCount(1);
  await expect(page.locator(".log-gaps")).toContainText("Ballträger");
  await page.locator(".review-play").tap();
  const review = page.locator("dialog.review-dialog");
  await review.locator(".ruling-grid .jersey-select select").first().selectOption("22");
  await button(page, "Spieler zugeordnet").tap();
  await review.locator(".review-actions .primary").tap();
  await expect(page.locator(".log-empty")).toContainText("Erledigt");
  await button(page, "Spielzeiten · 2").tap();
  await page.locator(".review-play").first().tap();
  await expect(review.locator(".review-details")).toHaveAttribute("open", "");
  await review.locator(".review-details input[type=number]").first().fill("8");
  await button(page, "Spielzeit geprüft").tap();
  await review.locator(".review-history summary").tap();
  await expect(review.locator(".review-history li")).toContainText("Spieler zugeordnet");
  await review.locator(".review-actions .primary").tap();
  await expect(page.locator(".log-list li")).toHaveCount(1);
  await expect(page.locator(".log-check")).toContainText("Prüfliste · 1");
  const checked = await stored(page);
  expect(checked.plays.at(-1)).toMatchObject({ player: "22", elapsed: 8, after: { ball: 30 } });
  expect(checked.revisions.map((revision) => revision.reason)).toEqual(["Spieler zugeordnet", "Spielzeit geprüft"]);
  await page.setViewportSize({ width: 320, height: 720 });
  await noHorizontalScroll(page);
  await page.setViewportSize({ width: 1024, height: 768 });
  await navigate(page, "Erfassen");
  await page.locator(".settings-access").tap();
  await button(page, "Tablet").tap();
  await expect(button(page, "Nur QB")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Alle Rollen").tap();
  await page.keyboard.press("Escape");
  await page.locator(".play-type-grid button").nth(1).tap();
  await expect(page.locator(".player-tile.selected")).toHaveCount(0);
  await page.locator(".play-type-grid button").first().tap();
  await expect(page.locator(".player-tile.selected strong")).toHaveText("#22");
  await page.reload();
  await expect(page.locator(".player-tile.selected strong")).toHaveText("#22");
  expect((await stored(page)).settings.playerDefaults).toBe("recent");
});

test("an offline JSON download can be verified without overwriting game, draft or recovery", async ({ page, preview }) => {
  await openGame(page);
  await expect(page.locator(".app-shell")).toHaveAttribute("data-offline-phase", "Vollständig");
  await page.locator(".bar-note input").fill("Nächster Versuch 🏈");
  await preview.stop();
  await openData(page);
  const started = page.waitForEvent("download");
  await button(page, "JSON sichern").tap();
  const download = await started;
  expect(download.suggestedFilename()).toMatch(/^midfield-[a-z0-9_-]+-\d{4}-\d{2}-\d{2}-\d{6}\.json$/);
  const buffer = await readFile(await download.path());
  await expect(page.locator(".receipt")).toContainText("JSON-Export gestartet");
  await page.reload();
  await expect(page.locator(".bar-note input")).toHaveValue("Nächster Versuch 🏈");
  await openData(page);
  await expect(page.locator(".receipt")).toContainText("KiB");
  const rawData = () => page.evaluate(() => ({
    current: localStorage.getItem("xp-sideline-v1"), draft: localStorage.getItem("sideline-draft"),
    previous: localStorage.getItem("xp-sideline-recovery"),
  }));
  const before = await rawData();
  const file = { name: download.suggestedFilename(), mimeType: "application/json", buffer };
  const upload = page.locator(".data-panel input[type=file]");
  const panel = page.locator(".backup-preview");
  await upload.setInputFiles(file);
  await expect(panel).toContainText("Entspricht dem letzten JSON-Export.");
  await expect(panel).toContainText("Die Sicherung stimmt mit diesem Gerät überein.");
  await expect(panel.getByRole("button", { name: "Übernehmen" })).toHaveCount(0);
  await panel.getByRole("button", { name: "Fertig" }).tap();
  const other = JSON.parse(buffer.toString());
  other.club.short = "TST";
  await upload.setInputFiles({ ...file, buffer: Buffer.from(JSON.stringify(other)) });
  await expect(panel).toContainText("TST");
  await expect(panel).not.toContainText("Entspricht dem letzten JSON-Export.");
  await expect(panel.getByRole("button", { name: "Übernehmen" })).toBeVisible();
  await button(page, "Abbrechen").tap();
  expect(await rawData()).toEqual(before);
});

test("storage protection is only requested on tap and handles refusal and retry", async ({ page }) => {
  await page.addInitScript(() => {
    let calls = 0;
    Object.defineProperty(navigator, "storage", {
      value: {
        async persisted() { return calls >= 2; },
        async persist() {
          document.documentElement.dataset.storageCalls = String(++calls);
          return calls >= 2;
        },
      },
    });
  });
  await openGame(page);
  await page.locator(".offline-state").tap();
  const panel = page.locator(".storage-protection");
  await expect(panel).toContainText("Platzmangel");
  const root = page.locator("html");
  expect(await root.getAttribute("data-storage-calls")).toBeNull();
  await button(page, "Schutz anfragen").tap();
  await expect(root).toHaveAttribute("data-storage-calls", "1");
  await expect(panel).toContainText("nicht gewährt");
  await button(page, "Erneut versuchen").tap();
  await expect(panel).toContainText("vor automatischer Bereinigung");
  await expect(panel.getByRole("button")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.locator(".offline-state").tap();
  await expect(panel).toContainText("vor automatischer Bereinigung");
  await expect(root).toHaveAttribute("data-storage-calls", "2");
});

test("an offline template records five call fields in one tap without copying time, notes, players or results", async ({ page, preview }) => {
  await openGame(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await preview.stop();
  const picker = page.locator("#own-call");
  for (const label of ["11", "Trips Right", "Jet", "Mesh", "H Slant"]) {
    await picker.getByRole("button", { name: label, exact: true }).tap();
  }
  await page.locator(".bar-note input").fill("First snap only");
  await page.locator(".quick-yards button").nth(1).tap();
  await picker.locator(".save-template").tap();
  await page.getByLabel("Kurzname", { exact: true }).fill("Trips Jet");
  await picker.getByRole("button", { name: "Speichern", exact: true }).tap();
  const quick = picker.locator(".quick-templates");
  await expect(quick.getByRole("button", { name: "Trips Jet" })).toHaveAttribute("aria-pressed", "true");
  await page.locator(".save-play-action").tap();
  await page.reload();
  await page.locator(".play-type-grid button").nth(1).tap();
  await page.locator(".direction button").first().tap();
  await page.locator(".quick-yards button").nth(2).tap();
  await page.locator(".bar-note input").fill("Second snap");
  await quick.getByRole("button", { name: "Trips Jet" }).tap();
  await expect(picker.locator(".call-category [aria-pressed=true]")).toHaveCount(5);
  await page.locator(".save-play-action").tap();
  const snapshot = await stored(page);
  expect(snapshot.templates).toHaveLength(1);
  expect(snapshot.templates?.[0]?.tags).toEqual({ personnel: "11", formation: "Trips Right", motion: "Jet", concept: "Mesh", tag: "H Slant" });
  expect(snapshot.plays.at(-1)).toMatchObject({
    ...snapshot.templates![0]!.tags, kind: "pass", direction: "Links", note: "Second snap", yards: 10, player: "12",
  });
  await navigate(page, "Playbook");
  await button(page, "Vorlagen").tap();
  await button(page, "Trips Jet bearbeiten").tap();
  await page.locator(".template-editor .call-picker").getByRole("button", { name: "Pistol" }).tap();
  await button(page, "Speichern").tap();
  await expect(page.locator(".template-card")).toContainText("Pistol");
  await button(page, "Trips Jet bearbeiten").tap();
  await button(page, "Entfernen").tap();
  await button(page, "Entfernen").tap();
  await expect(page.locator(".template-card")).toHaveCount(0);
  expect((await stored(page)).plays.at(-1)).toEqual(snapshot.plays.at(-1));
});

test("defense templates include coverage type, never replace offense tags and transfer in a full backup", async ({ page }) => {
  await openGame(page);
  await navigate(page, "Playbook");
  await button(page, "Defense").tap();
  await button(page, "Vorlagen").tap();
  await button(page, "Neue Vorlage").tap();
  await page.getByLabel("Kurzname", { exact: true }).fill("Fox");
  await button(page, "Bear").tap();
  await page.locator(".template-editor").getByRole("button", { name: /Cover 1/ }).tap();
  await button(page, "Mike").tap();
  await button(page, "Speichern").tap();
  await expect(page.locator(".template-card")).toContainText("Bear · Cover 1 · Mike");
  await page.setViewportSize({ width: 320, height: 660 });
  await noHorizontalScroll(page);
  await button(page, "Fox bearbeiten").tap();
  await noHorizontalScroll(page);
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1024, height: 768 });
  await navigate(page, "Erfassen");
  await page.locator("#own-call").getByRole("button", { name: "Shotgun" }).tap();
  await expect(page.locator("#own-call .quick-templates")).toHaveCount(0);
  await page.locator(".opponent-defense > button").tap();
  await page.locator(".opponent-defense .quick-templates button").tap();
  await page.locator(".opponent-defense dialog").getByRole("button", { name: "Fertig" }).tap();
  await page.locator(".save-play-action").tap();
  expect((await stored(page)).plays.at(-1)).toMatchObject({ formation: "Shotgun", alignment: "Bear", coverage: "Cover 1", coverageType: "Man", blitz: "Mike" });
  await openData(page);
  const event = page.waitForEvent("download");
  await button(page, "JSON sichern").tap();
  const content = JSON.parse(await readFile(await (await event).path(), "utf8"));
  expect(content.templates).toMatchObject([{ side: "defense", name: "Fox", tags: { coverage: "Cover 1", coverageType: "Man" } }]);
});

test("checklist saves only explicit corrections, skips once and follows filtered clocks after recalculation", async ({ page, preview }) => {
  await openGame(page);
  await navigate(page, "Spiel");
  await page.locator(".launch-new").tap();
  await page.locator(".new-game-form fieldset button").last().tap();
  await page.locator(".match-actions button").last().tap();
  await button(page, "Touchback").tap();
  await page.locator(".save-play-action").tap();
  for (let i = 0; i < 2; i++) {
    await page.locator(".quick-yards button").nth(1).tap();
    await page.locator(".save-play-action").tap();
  }
  await page.locator(".bar-note input").fill("My next play");
  await navigate(page, "Verlauf");
  await page.locator(".log-check").tap();
  await button(page, "Spielzeiten · 3").tap();
  await page.locator(".review-play").nth(1).tap();
  const review = page.locator("dialog.review-dialog");
  const elapsed = review.locator(".review-details input[type=number]").first();
  const next = button(page, "Korrigieren und weiter");
  await expect(review.locator(".review-count")).toHaveText("1 / 3");
  await button(page, "Spielzug überspringen").tap();
  await expect(review.locator(".review-count")).toHaveText("2 / 3");
  const initial = await stored(page);
  expect(initial.revisions).toHaveLength(0);
  await elapsed.fill("7");
  await expect(next).toBeDisabled();
  await button(page, "Spielzeit geprüft").tap();
  await page.setViewportSize({ width: 320, height: 720 });
  await noHorizontalScroll(page);
  await next.tap();
  await expect(review.locator(".review-count")).toHaveText("3 / 3");
  await expect(review.locator(".review-head")).toContainText("14:53");
  await expect(review.locator(".review-actions .primary")).toBeDisabled();
  await expect(review.locator(".review-next")).toHaveCount(0);
  await elapsed.fill("12");
  await button(page, "Spielzeit geprüft").tap();
  await review.locator(".review-actions .primary").tap();
  await expect(page.locator(".log-list li")).toHaveCount(1);
  const updated = await stored(page);
  expect(updated.revisions.map(({ id }) => id)).toEqual([initial.plays[0]!.id, initial.plays[2]!.id]);
  expect(updated.plays.at(-1)?.after.clock).toBe(initial.plays[0]!.before.clock - 19);
  await page.setViewportSize({ width: 1024, height: 768 });
  await navigate(page, "Erfassen");
  await preview.stop();
  await page.reload();
  await expect(page.locator(".bar-note input")).toHaveValue("My next play");
});

import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test as base, type Page } from "@playwright/test";
import { exportId } from "../src/core/index.js";
import { renderPage } from "../src/data/renderPage.js";
import { makePageData } from "../src/testing/pageData.js";

const EXPORT = {
  name: "Tester",
  bank: { moon_pebble: 60, moon_pebble_fine: 5, unknown_thing: 9 },
  inventory: { moon_pebble: 40, hot_soup: 1 },
  reputation: { moons_guild: 30.5, sun_club: 10 },
};

/** Opens the page as a file that is alone in its folder. */
const test = base.extend<{ folder: string; requests: string[]; errors: string[] }>({
  // eslint-disable-next-line no-empty-pattern
  folder: async ({}, use) => {
    const folder = await mkdtemp(path.join(tmpdir(), "job-helper-"));
    const shell = await readFile("dist/page/shell.html", "utf8");
    await writeFile(path.join(folder, "job-helper.html"), renderPage(shell, makePageData()));
    await use(folder);
    await rm(folder, { recursive: true });
  },
  requests: async ({}, use) => use([]), // eslint-disable-line no-empty-pattern
  errors: async ({}, use) => use([]), // eslint-disable-line no-empty-pattern
  page: async ({ page, folder, requests, errors }, use) => {
    page.on("request", (request) => requests.push(request.url()));
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (line) => line.type() === "error" && errors.push(line.text()));
    await page.goto(pathToFileURL(path.join(folder, "job-helper.html")).href);
    await page.locator("#jobs-title").click();
    await use(page);
    expect(errors).toEqual([]);
  },
});

const job = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const board = (page: Page, name: string) => page.getByRole("checkbox", { name });
const item = (page: Page, name: string) => page.locator("li.r").filter({ hasText: name }).first();
const count = (page: Page) => page.locator("#count");

const importExport = async (page: Page, value: unknown = EXPORT) => {
  await page.locator("#export-title").click();
  await page.getByLabel("Game export").fill(typeof value === "string" ? value : JSON.stringify(value));
  await page.getByRole("button", { name: "Compare", exact: true }).click();
};

/** All that the player sees, without the message about the last import. */
const state = (page: Page) =>
  page.evaluate(() => ({
    text: ["jobs", "nav", "count", "key", "out"].map((id) => document.getElementById(id)!.innerText),
    values: [...document.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select")].map((field) =>
      field instanceof HTMLInputElement && field.type === "checkbox" ? field.checked : field.value,
    ),
    pressed: [...document.querySelectorAll("[aria-pressed]")].map((button) => button.getAttribute("aria-pressed")),
  }));

const expectSameAfterReload = async (page: Page) => {
  const before = await state(page);
  await page.reload();
  expect(await state(page)).toEqual(before);
};

test("works from an empty folder with no network", async ({ page, folder, requests }) => {
  expect(await readdir(folder)).toEqual(["job-helper.html"]);
  await expect(count(page)).toHaveText("4 of 4 items");
  await expect(page.locator("#version")).toHaveText("Updated on 2000-01-02. Game data version test-1.");
  expect(requests.filter((url) => !url.startsWith("data:"))).toEqual([page.url()]);
});

test("warns if the live jobs differ", async ({ page, folder }) => {
  const note = page.locator("#job-check");
  await expect(note).toBeHidden();

  const shell = await readFile("dist/page/shell.html", "utf8");
  const data = makePageData();
  const show = async (jobCheck: typeof data.jobCheck) => {
    await writeFile(path.join(folder, "job-helper.html"), renderPage(shell, { ...data, jobCheck }));
    await page.reload();
  };
  await show({ ...data.jobCheck!, mismatches: 3 });
  await expect(note).toContainText("can be out of date");
  await show(null);
  await expect(note).toBeHidden();
});

test("shows names as text", async ({ page }) => {
  await expect(page.getByText("Lamp <img src=x onerror=alert(1)>")).toBeVisible();
  await expect(page.locator('img[src="x"]')).toHaveCount(0);
});

test("groups by type and by skill", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Ores and nuggets 1" })).toBeVisible();
  await page.getByLabel("Group by").selectOption("skill");
  await expect(page.getByRole("heading", { level: 2, name: "Digging" })).toBeVisible();
  await expect(item(page, "Moon pebble")).toBeVisible();
  await expect(page.locator("li.r").filter({ hasText: "Moon pebble" })).toHaveCount(2);
  await expectSameAfterReload(page);
});

test("shows boards, chances and alternatives of an item", async ({ page }) => {
  const lamp = page.getByRole("button", { name: /^Lamp/ });
  await lamp.click();
  await expect(lamp).toHaveAttribute("aria-expanded", "true");
  await expect(lamp).toBeFocused();
  await expect(page.locator(".from")).toHaveText("Made with: Glasswork");
  await expect(page.locator(".det tbody tr").first().locator("td")).toHaveText([
    "Crater", "Easy", "Normal", "2", "75 %", "1 good, 1 great",
  ]);
  await lamp.click();
  await expect(page.locator(".det")).toHaveCount(0);
});

test("filters by name and fine", async ({ page }) => {
  await page.getByLabel("Search").fill("PEBBLE");
  await expect(count(page)).toHaveText("1 of 4 items");
  await page.getByLabel("Fine items").selectOption("only");
  await expect(item(page, "Moon pebble").locator("tr", { hasText: "Fine" }).locator("[data-l=Easy]")).toHaveText("5");
  await expectSameAfterReload(page);
  await page.getByLabel("Search").fill("nothing");
  await expect(count(page)).toHaveText("No items match. Clear the search or a filter.");
});

test("imports an export", async ({ page }) => {
  await expect(page.getByLabel("What I have")).toBeHidden();
  await importExport(page);
  await expect(page.locator("#msg")).toHaveText("Loaded. You have 2 of the 4 items.");
  await expect(page.getByLabel("Moon's Guild reputation")).toHaveValue("30.5");
  await expect(page.getByLabel("Moon's Guild level")).toHaveValue("1");
  await expect(item(page, "Moon pebble")).toContainText("You have 100, 5 fine. Some jobs");
  await expect(page.getByLabel("What I have").locator("option")).toHaveText([
    "Show all", "Plenty (0)", "Barely enough (0)", "Some jobs (1)", "Need more (3)", "Every job at least once (0)",
  ]);
  // Items of other versions of the game are not kept.
  expect(await page.evaluate(() => localStorage.getItem("jobOwn"))).not.toContain("unknown_thing");

  await page.getByLabel("What I have").selectOption("1");
  await expect(count(page)).toHaveText("1 of 4 items");
  await expect(page.locator("#msg")).not.toBeEmpty();
  await page.reload();
  await expect(count(page)).toHaveText("1 of 4 items");
  await expect(page.getByLabel("Moon's Guild reputation")).toHaveValue("30.5");
});

test("locks the jobs of a new player with no reputation", async ({ page }) => {
  await importExport(page, { bank: { moon_pebble: 1 }, reputation: {} });
  await expect(page.getByLabel("Moon's Guild level")).toHaveValue("0");
  await expect(job(page, "Crater, Medium")).toBeDisabled();
});

test("changes the number for plenty", async ({ page }) => {
  await importExport(page, { bank: { moon_pebble: 60 } });
  await page.getByLabel("Search").fill("pebble");
  await page.getByLabel("Fine items").selectOption("none");
  await job(page, "Crater, Hard").click();
  const status = item(page, "Moon pebble").locator(".st");
  await expect(status).toHaveText("Barely enough");
  await page.getByLabel("Plenty, times").fill("2");
  await expect(status).toHaveText("Plenty");
  await expectSameAfterReload(page);
});

test("keeps the last one of the best gear", async ({ page }) => {
  const lamp = exportId(makePageData().items.find(({ id }) => id === "lamp")!.name);
  await importExport(page, { bank: { star_hat: 2, [`${lamp}_common`]: 2, [`${lamp}_rare`]: 1 } });
  // The easiest job asks for 2 star hats.
  await expect(item(page, "Star hat")).toContainText("You have 2. Need more");
  await item(page, "Star hat").getByRole("button").click();
  await expect(page.locator(".det")).toContainText("1 more needed");
  await expect(item(page, "Lamp")).toContainText("You have 2 normal, 1 great. Some jobs");

  await importExport(page, { bank: { star_hat: 3 } });
  await expect(item(page, "Star hat")).toContainText("You have 3. Some jobs");
});

test("removes the player's data", async ({ page }) => {
  await importExport(page);
  await page.getByLabel("What I have").selectOption("1");
  await page.locator("#export-title").click();
  await page.getByRole("button", { name: "Remove my data" }).click();
  await expect(count(page)).toHaveText("4 of 4 items");
  await expect(page.getByLabel("Moon's Guild reputation")).toHaveValue("70");
  const stored = await page.evaluate(() => [localStorage.getItem("jobOwn"), localStorage.getItem("jobRep")]);
  expect(stored).toEqual([null, "{}"]);
});

test("explains an export that it cannot read", async ({ page }) => {
  await importExport(page, '{"bank": {');
  await expect(page.locator("#msg")).toContainText("This is not a complete export.");
  await page.getByLabel("Game export").fill("{}");
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(page.locator("#msg")).toHaveText("This export has no bank or inventory.");
});

test("switches one board off and on, and keeps the others", async ({ page }) => {
  await job(page, "Crater, Medium").click();
  await board(page, "Crater").uncheck();
  await expect(board(page, "Dune")).toBeChecked();
  await expect(board(page, "Flare")).toBeChecked();
  await expect(job(page, "Dune, Easy")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#jobs-title")).toHaveText("Boards and difficulties: 3 of 6 unlocked shown");
  await expect(count(page)).toHaveText("3 of 4 items");
  await expectSameAfterReload(page);

  await board(page, "Crater").check();
  await expect(job(page, "Crater, Medium")).toHaveText("Off");
  await expect(job(page, "Crater, Easy")).toHaveText("✓");
  await expectSameAfterReload(page);
});

test("changes a difficulty on one board and on all boards", async ({ page }) => {
  await job(page, "Dune, Medium").click();
  await expect(job(page, "Dune, Medium")).toHaveAttribute("aria-pressed", "false");
  await expect(job(page, "Crater, Medium")).toHaveAttribute("aria-pressed", "true");
  await job(page, "Medium").click();
  await expect(job(page, "Dune, Medium")).toHaveAttribute("aria-pressed", "true");
  await job(page, "Medium").click();
  await expect(page.locator("th", { hasText: "Medium" })).toHaveCount(0);
  await expectSameAfterReload(page);
});

test("changes the reputation across a level", async ({ page }) => {
  const reputation = page.getByLabel("Moon's Guild reputation");
  await reputation.fill("69.5");
  await expect(page.getByLabel("Moon's Guild level")).toHaveValue("1");
  await expect(job(page, "Crater, Hard")).toHaveText("Level 2");
  await expect(job(page, "Crater, Hard")).toBeDisabled();
  await reputation.fill("70");
  await expect(job(page, "Crater, Hard")).toHaveText("✓");
  await page.getByLabel("Moon's Guild level").selectOption("0");
  await expect(reputation).toHaveValue("0");
  await expect(job(page, "Crater, Medium")).toBeDisabled();
  await expectSameAfterReload(page);
});

test("turns all boards off and everything on", async ({ page }) => {
  await job(page, "Dune, Medium").click();
  await page.getByRole("button", { name: "Turn all boards off" }).click();
  await expect(count(page)).toHaveText("No jobs are selected. Turn on a board and a difficulty.");
  await expectSameAfterReload(page);
  await page.getByRole("button", { name: "Turn everything on" }).click();
  await expect(count(page)).toHaveText("4 of 4 items");
  await expect(job(page, "Dune, Medium")).toHaveText("✓");
});

test("uses the defaults if the saved values are broken", async ({ page }) => {
  await page.evaluate(() => {
    for (const key of ["jobItems", "jobOwn", "jobRep", "jobPick", "jobTab"]) localStorage.setItem(key, "{broken");
  });
  await page.reload();
  await expect(count(page)).toHaveText("4 of 4 items");
  await page.locator("#jobs-title").click();
  await expect(board(page, "Crater")).toBeChecked();
});

test("shows this week's jobs", async ({ page }) => {
  await page.getByRole("radio", { name: "This week's jobs" }).check();
  await expect(count(page)).toHaveText("2 of 2 items");
  await expect(page.locator("#week")).toHaveText(/^New jobs on 2999-01-0/);
  await expect(item(page, "Moon pebble").locator("[data-l=Medium]")).toHaveText(["30", ""]);
  await expect(item(page, "Moon pebble").locator("tr", { hasText: "Fine" }).locator("[data-l=Easy]")).toHaveText("5");
  await expect(item(page, "Moon pebble").locator("[data-l=Hard]")).toHaveCount(0);
  await expectSameAfterReload(page);
  await expect(page.getByRole("radio", { name: "This week's jobs" })).toBeChecked();

  await board(page, "Crater").uncheck();
  await expect(count(page)).toHaveText("1 of 2 items");
  await page.getByRole("radio", { name: "All possible jobs" }).check();
  await expect(count(page)).toHaveText("3 of 4 items");
});

test("does not show the jobs of a week that ended", async ({ page, folder }) => {
  await page.getByRole("radio", { name: "This week's jobs" }).check();
  const shell = await readFile("dist/page/shell.html", "utf8");
  const data = makePageData();
  const show = async (week: typeof data.week) => {
    await writeFile(path.join(folder, "job-helper.html"), renderPage(shell, { ...data, week }));
    await page.reload();
    await expect(page.getByRole("radio", { name: "This week's jobs" })).toBeDisabled();
    await expect(page.getByRole("radio", { name: "All possible jobs" })).toBeChecked();
    await expect(count(page)).toHaveText("4 of 4 items");
  };
  await show({ ...data.week!, endsAt: "2000-01-03T00:00:00.000Z" });
  await expect(page.locator("#week")).toHaveText("The jobs of the new week are not here yet.");
  await show(null);
  await expect(page.locator("#week")).toHaveText("This week's jobs are not available right now.");
});

test("scrolls back to the tabs", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 500 });
  const button = page.getByRole("button", { name: "Back to the top" });
  await expect(button).toBeHidden();
  await page.locator("footer").scrollIntoViewIfNeeded();
  await button.click();
  await expect(button).toBeHidden();
  await expect.poll(() => page.locator("#job-set").evaluate((tabs) => Math.round(tabs.getBoundingClientRect().top))).toBe(16);
  await expect(page.getByRole("radio", { name: "All possible jobs" })).toBeFocused();
});

test("has a compact layout, by default on a narrow screen only", async ({ page }) => {
  const layout = page.getByLabel("Layout");
  await page.setViewportSize({ width: 1400, height: 800 });
  await expect(layout).toHaveValue("split");
  await page.setViewportSize({ width: 375, height: 800 });
  await expect(layout).toHaveValue("compact");
  await expect(item(page, "Moon pebble").locator(".amounts tr")).toHaveText(["Normal10 to 40", "Fine5 to 20"]);

  // A choice counts for each width.
  await layout.selectOption("split");
  await expect(item(page, "Moon pebble").locator("[data-l=Easy]").first()).toBeVisible();
  await expectSameAfterReload(page);
  await layout.selectOption("compact");
  await page.setViewportSize({ width: 1400, height: 800 });
  await expect(layout).toHaveValue("compact");
  await expectSameAfterReload(page);
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const [width, layout] of [[375, "compact"], [375, "split"], [1000, "split"], [1000, "compact"], [1400, "split"]] as const) {
    test(`fits a ${width} px screen in the ${colorScheme} theme, ${layout} layout`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height: 800 });
      await page.getByLabel("Layout").selectOption(layout);
      await importExport(page);
      await page.getByRole("button", { name: /^Lamp/ }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      // The amount must not need scrolling: "11" that is cut off looks like "1".
      const amount = await page.locator(".det tbody tr").first().locator("td").nth(3).boundingBox();
      const details = await page.locator(".det").boundingBox();
      expect(amount!.x + amount!.width).toBeLessThanOrEqual(details!.x + details!.width);
      const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(background).toBe(colorScheme === "light" ? "rgb(217, 180, 131)" : "rgb(35, 21, 12)");
    });
  }
}

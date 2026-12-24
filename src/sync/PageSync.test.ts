import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { PageData } from "../data/pageData.js";
import { createLogger } from "../logger.js";
import { ToolsApiError } from "../source/GameDataSource.js";
import { makeRows, searchFields } from "../testing/apiRows.js";
import { FakeGameDataSource, type FakeData } from "../testing/FakeGameDataSource.js";
import { PageSync, type PageSyncOptions } from "./PageSync.js";

// All items, boards and values are made up.
const SHELL = "<script>__PAGE_DATA__</script>";

const jobs = (weekIndex: number, endsAt: string, quantity: number) => ({
  weekIndex,
  endsAt,
  jobs: [
    {
      id: 1,
      board: "moon_board",
      difficulty: "easy",
      bonus: false,
      goals: [{ item: { id: "star_hat", quality: "epic", tag: "none" }, quantity, alternatives: [] }],
    },
  ],
});
const WEEK_1_END = "2000-01-03T00:00:00.000Z";
const WEEK_2_END = "2000-01-10T00:00:00.000Z";

let folder: string;
let file: string;
/** The API reads this on each call, so a test can change it. */
let api: FakeData;
let source: FakeGameDataSource;
let now: Date;
let lines: string[];

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "job-helper-"));
  file = path.join(folder, "data", "served.json");
  api = { version: "v1", rows: makeRows(), searchFields, jobs: jobs(1, WEEK_1_END, 1) };
  source = new FakeGameDataSource(api);
  now = new Date("2000-01-02T03:04:05Z");
  lines = [];
});
afterEach(() => rm(folder, { recursive: true }));

const makeSync = (part: Partial<PageSyncOptions> = {}) =>
  new PageSync({
    source,
    shell: SHELL,
    file,
    logger: createLogger("info", { write: (line: string) => void lines.push(line) }),
    now: () => now,
    ...part,
  });

const dataOf = (sync: PageSync): PageData =>
  JSON.parse(sync.page!.html.toString().replace(/^.*<script>|<\/script>$/g, "")) as PageData;

const apiDown = () => {
  source.getVersion = async () => {
    throw new ToolsApiError("tools API /version could not be reached", "network", "/version");
  };
};

describe("PageSync", () => {
  it("builds and saves the first page", async () => {
    const sync = makeSync();
    await sync.load();
    expect(sync.page).toBeNull();
    await expect(sync.sync()).resolves.toBe("new data");
    expect(sync.page).toMatchObject({ version: "v1", builtAt: now.toISOString() });
    expect(dataOf(sync).items).toHaveLength(3);
    expect(await readdir(path.dirname(file))).toEqual(["served.json"]);
  });

  it("asks only for the version and the jobs if nothing has changed", async () => {
    const sync = makeSync();
    await sync.sync();
    const page = sync.page;
    for (let i = 0; i < 2; i++) {
      source.calls.length = 0;
      now = new Date(now.getTime() + 600_000);
      await expect(sync.sync()).resolves.toBe("unchanged");
      expect(source.calls).toEqual(["version", "jobs"]);
    }
    expect(sync.page).toBe(page);
  });

  it("builds again for a new version", async () => {
    const sync = makeSync();
    await sync.sync();
    const { hash } = sync.page!;
    api.version = "v2";
    api.rows!.items![0]!.name = "New name";
    await expect(sync.sync()).resolves.toBe("new data");
    expect(sync.page!.version).toBe("v2");
    expect(sync.page!.hash).not.toBe(hash);
    expect(dataOf(sync).items[0]!.name).toBe("New name");
  });

  it("puts the jobs of a new week on the page, without a new build", async () => {
    const sync = makeSync();
    await sync.sync();
    const { builtAt } = sync.page!;
    now = new Date("2000-01-03T00:01:00Z");
    api.jobs = jobs(2, WEEK_2_END, 3);
    source.calls.length = 0;
    await expect(sync.sync()).resolves.toBe("new jobs");
    expect(source.calls).toEqual(["version", "jobs"]);
    expect(dataOf(sync)).toMatchObject({
      week: { endsAt: WEEK_2_END, offers: [{ amount: 3 }] },
      jobCheck: { week: 2, matches: 0, mismatches: 1, checkedAt: now.toISOString() },
    });
    expect(sync.page!.builtAt).toBe(builtAt);
    expect(JSON.parse(await readFile(file, "utf8"))).toMatchObject({ data: { jobCheck: { week: 2 } } });
  });

  it("updates jobs that change in the middle of a week", async () => {
    const sync = makeSync();
    await sync.sync();
    api.jobs = jobs(1, WEEK_1_END, 3);
    await expect(sync.sync()).resolves.toBe("new jobs");
    expect(dataOf(sync).week!.offers).toMatchObject([{ amount: 3 }]);
  });

  it("keeps the week that it has if the API has no jobs, or jobs of an ended week", async () => {
    const sync = makeSync();
    await sync.sync();
    const page = sync.page;
    api.jobs = undefined;
    await expect(sync.sync()).resolves.toBe("unchanged");
    now = new Date("2000-01-03T00:01:00Z");
    api.jobs = jobs(1, WEEK_1_END, 3);
    await expect(sync.sync()).resolves.toBe("unchanged");
    expect(sync.page).toBe(page);
  });

  it("keeps the running week if a new version is built without jobs, and checks it when the jobs are back", async () => {
    const sync = makeSync();
    await sync.sync();
    await sync.sync();
    const { week } = dataOf(sync);
    const before = api.jobs;
    Object.assign(api, { version: "v2", jobs: undefined });
    await expect(sync.sync()).resolves.toBe("new data");
    expect(dataOf(sync)).toMatchObject({ version: "v2", week, jobCheck: null });
    api.jobs = before;
    await expect(sync.sync()).resolves.toBe("new jobs");
    expect(dataOf(sync)).toMatchObject({ week, jobCheck: { week: 1 } });
  });

  it("does not keep a week that has ended, or jobs that the new data does not know", async () => {
    const sync = makeSync();
    await sync.sync();
    const goals = api.rows!.job_boards![0]!.goals as { item: string }[];
    api.rows!.job_boards![0]!.goals = goals.filter(({ item }) => item !== "star_hat");
    Object.assign(api, { version: "v2", jobs: undefined });
    await sync.sync();
    expect(dataOf(sync).week).toBeNull();

    api.rows!.job_boards![0]!.goals = goals;
    Object.assign(api, { version: "v3", jobs: jobs(1, WEEK_1_END, 1) });
    await sync.sync();
    expect(dataOf(sync).week).not.toBeNull();
    now = new Date("2000-01-03T00:01:00Z");
    Object.assign(api, { version: "v4", jobs: undefined });
    await sync.sync();
    expect(dataOf(sync).week).toBeNull();
  });

  it("keeps the old page if a build fails, and tries again", async () => {
    const sync = makeSync();
    await sync.sync();
    const page = sync.page;
    const saved = await readFile(file, "utf8");
    const rows = api.rows;
    Object.assign(api, { version: "v2", rows: { ...rows, factions: [] } });
    await expect(sync.sync()).rejects.toThrow("The data is not complete");
    expect(sync.page).toBe(page);
    expect(await readFile(file, "utf8")).toBe(saved);
    expect(JSON.parse(lines.at(-1)!)).toMatchObject({ level: 50, problems: ["a job board has an unknown faction: moon"] });

    api.rows = rows;
    await expect(sync.sync()).resolves.toBe("new data");
  });

  it("keeps the old page if the new one cannot be saved", async () => {
    const sync = makeSync();
    await sync.sync();
    const page = sync.page;
    await rm(path.dirname(file), { recursive: true });
    await writeFile(path.dirname(file), "a file where the folder must be");
    api.version = "v2";
    await expect(sync.sync()).rejects.toThrow();
    expect(sync.page).toBe(page);
  });

  it("serves the saved page after a restart with the API down", async () => {
    const first = makeSync();
    await first.sync();
    apiDown();
    const second = makeSync();
    await second.load();
    await expect(second.sync()).rejects.toThrow("could not be reached");
    expect(second.page).toEqual(first.page);
  });

  it("puts the saved data in a new page at the start", async () => {
    await makeSync().sync();
    const sync = makeSync({ shell: `new ${SHELL}` });
    await sync.load();
    expect(sync.page!.html.toString()).toMatch(/^new <script>\{/);
    await expect(sync.sync()).resolves.toBe("unchanged");
  });

  it("builds again if the format is new, and serves the old page until then", async () => {
    const first = makeSync({ format: 1 });
    await first.sync();
    const second = makeSync({ format: 2, shell: `new ${SHELL}` });
    await second.load();
    expect(second.page).toEqual(first.page);
    await expect(second.sync()).resolves.toBe("new data");
    expect(second.page!.html.toString()).toMatch(/^new /);
  });

  it("ignores a saved file that is broken", async () => {
    await mkdir(path.dirname(file));
    await writeFile(file, '{"format": 1, "html": "secret');
    const sync = makeSync();
    await sync.load();
    expect(sync.page).toBeNull();
    expect(lines.join()).not.toContain("secret");
    await expect(sync.sync()).resolves.toBe("new data");
  });
});

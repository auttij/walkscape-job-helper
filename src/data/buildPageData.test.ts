import { describe, expect, it } from "vitest";
import { createLogger } from "../logger.js";
import { FakeGameDataSource, type FakeData } from "../testing/FakeGameDataSource.js";
import { buildPageData } from "./buildPageData.js";
import { FALLBACK_ICON } from "./icons.js";

// All items, boards and values are made up.
type Rows = NonNullable<FakeData["rows"]>;

const icon = (name: string) => `assets/icons/${name}.png`;
const item = (id: string, type: string, part = {}) => ({
  id,
  name: `Name of ${id}`,
  icon: icon(id),
  type,
  quality: "common",
  keywords: null,
  ...part,
});
const goal = (id: string, part = {}) => ({
  item: id,
  value: 10,
  weight: 1,
  difficulties: ["easy"],
  qualityValueMultipliers: null,
  fineChance: 0,
  fineValueMultiplier: null,
  ...part,
});
const drops = (rowItemID: string | null) => ({
  rowItemID,
  rowWeight: 1,
  rowMinimumAmount: 1,
  rowMaximumAmount: 1,
});
const rolls = (table: string) => [{ rollAmount: 1, tables: [table] }];

const makeRows = (): Rows => ({
  job_boards: [
    {
      id: "moon_board",
      name: "Moon board",
      faction: "moon",
      difficulties: [
        {
          id: "easy",
          requiredLevel: 1,
          targetValue: 90,
          guaranteedValue: 10,
          bonusValue: 0,
          jobsPerWeek: 3,
          bonusJobsPerWeek: 0,
          qualityChances: { common: 1 },
        },
      ],
      goals: [
        goal("pebble"),
        goal("pebble", { value: 20 }),
        goal("lamp", { qualityValueMultipliers: { common: 1, rare: 2 } }),
        goal("star_hat", { value: 100 }),
      ],
    },
  ],
  factions: [
    { id: "moon", name: "Moon", smallIcon: icon("moon") },
    { id: "sun", name: "Sun", smallIcon: icon("sun") },
  ],
  rewards: [
    { id: "r2", type: "factionReputation", faction: "moon", level: 2, requiredReputation: 70 },
    { id: "r1", type: "factionReputation", faction: "moon", level: 1, requiredReputation: 30 },
    { id: "r3", type: "factionReputation", faction: "sun", level: 1, requiredReputation: 5 },
    { id: "r4", type: "achievementPoints" },
  ],
  skills: [
    { id: "digging", name: "Digging" },
    { id: "glasswork", name: "Glasswork" },
  ],
  recipes: [{ id: "make_lamp", relatedSkills: ["glasswork"], itemRewards: { lamp: 1 } }],
  activities: [
    { id: "dig", name: "Dig", relatedSkillsList: ["digging"], workRequired: 500, tables: rolls("dig_table") },
    { id: "walk", name: "Walk", relatedSkillsList: [], workRequired: null, tables: null },
  ],
  loot_tables: [
    { id: "dig_table", category: "normal", noDropChance: 0, tableRows: [drops("pebble"), drops(null)], subTables: null },
    { id: "box_table", category: "chest", noDropChance: 0, tableRows: null, subTables: [{ tableRows: [drops("star_hat")] }] },
  ],
  items: [
    item("pebble", "material", { keywords: ["stone"] }),
    item("lamp", "crafted", { gearType: "tool" }),
    item("star_hat", "loot", { quality: "epic", gearType: "head" }),
    item("star_box", "container", { tables: rolls("box_table") }),
    item("empty_box", "container", { tables: [] }),
    item("unused", "material"),
  ],
});

const searchFields = {
  job_boards: { faction: ["moon"] },
  recipes: { keywords: ["none"], relatedSkills: ["glasswork"] },
  activities: { relatedSkillsList: ["digging"] },
  loot_tables: { category: ["normal", "chest"] },
};

const build = (rows: Rows, part: Partial<FakeData> = {}, lines: string[] = []) => {
  const source = new FakeGameDataSource({ version: "v-test", rows, searchFields, ...part });
  const logger = createLogger("warn", { write: (line: string) => void lines.push(line) });
  return { source, result: buildPageData(source, logger, new Date("2000-01-02T03:04:05Z")) };
};

describe("buildPageData", () => {
  it("has the version, names, factions with levels, and boards", async () => {
    const data = await build(makeRows()).result;
    expect(data).toMatchObject({
      version: "v-test",
      builtAt: "2000-01-02T03:04:05.000Z",
      skills: { digging: "Digging", glasswork: "Glasswork" },
      activities: { dig: "Dig" },
      chests: { star_box: "Name of star_box" },
      boards: [
        {
          id: "moon_board",
          name: "Moon board",
          faction: "moon",
          difficulties: [{ id: "easy", requiredLevel: 1 }],
        },
      ],
    });
    expect(Object.keys(data.activities)).toEqual(["dig"]);
    expect(Object.keys(data.chests)).toEqual(["star_box"]);
    expect(data.factions.map(({ id, breakpoints }) => [id, breakpoints])).toEqual([["moon", [30, 70]]]);
  });

  it("has only the items of job goals, with sources and offers", async () => {
    const { items } = await build(makeRows()).result;
    const summary = items.map((i) => ({
      id: i.id,
      type: i.type,
      gearType: i.gearType,
      keywords: i.keywords,
      quality: i.quality,
      skills: i.source.skills,
      chests: i.source.chests,
      amounts: i.offers.map(({ amount }) => amount),
    }));
    expect(summary).toEqual([
      {
        id: "pebble", type: "material", gearType: null, keywords: ["stone"], quality: null,
        skills: ["digging"], chests: [], amounts: [10, 5],
      },
      {
        id: "lamp", type: "crafted", gearType: "tool", keywords: [], quality: null,
        skills: ["glasswork"], chests: [], amounts: [10],
      },
      {
        id: "star_hat", type: "loot", gearType: "head", keywords: [], quality: "epic",
        skills: [], chests: ["star_box"], amounts: [1],
      },
    ]);
    expect(items[0]!.source.activities).toEqual([{ activity: "dig", skills: ["digging"], yield: 1 }]);
    expect(items[0]!.icon).toMatch(/^data:image\/png;base64,/);
  });

  it("gets the activity that has no skill by its id", async () => {
    const { source, result } = build(makeRows());
    await result;
    expect(source.calls.filter((call) => call.startsWith("detail"))).toEqual(["detail activities walk"]);
  });

  it("asks for each icon once", async () => {
    const { source, result } = build(makeRows());
    await result;
    const asked = source.calls.filter((call) => call.startsWith("icons ")).flatMap((call) => call.split(" ").slice(1));
    expect(asked.sort()).toEqual([icon("lamp"), FALLBACK_ICON, icon("moon"), icon("pebble"), icon("star_hat")].sort());
  });

  it("warns about an icon that the API does not have", async () => {
    const known = Object.fromEntries(["lamp", "moon", "pebble"].map((name) => [icon(name), `data:${name}`]));
    const lines: string[] = [];
    const { result } = build(makeRows(), { icons: { ...known, [FALLBACK_ICON]: "data:fallback" } }, lines);
    await result;
    expect(JSON.parse(lines[0]!)).toMatchObject({ icons: [icon("star_hat")] });
  });

  it("has the live jobs and the result of their check", async () => {
    const live = (id: number, quantity: number) => ({
      id,
      board: "moon_board",
      difficulty: "easy",
      bonus: false,
      goals: [{ item: { id: "star_hat", quality: "epic", tag: "none" }, quantity, alternatives: [] }],
    });
    const { result } = build(makeRows(), { jobs: { weekIndex: 9, endsAt: "2000-01-03T00:00:00.000Z", jobs: [live(1, 1), live(2, 3)] } });
    const data = await result;
    expect(data.week).toMatchObject({ endsAt: "2000-01-03T00:00:00.000Z", offers: [{ amount: 1 }, { amount: 3 }] });
    expect(data.jobCheck).toEqual({
      week: 9,
      matches: 1,
      mismatches: 1,
      checkedAt: "2000-01-02T03:04:05.000Z",
    });
    expect(await build(makeRows()).result).toMatchObject({ jobCheck: null, week: null });
  });

  it("stops and names every gap in the data", async () => {
    const rows = makeRows();
    rows.items = rows.items!.filter(({ id }) => id !== "pebble");
    rows.items.find(({ id }) => id === "star_hat")!.quality = null;
    rows.recipes = [];
    rows.rewards = [];
    rows.factions = [];
    const { source, result } = build(rows);
    await expect(result).rejects.toMatchObject({
      name: "DataBuildError",
      problems: [
        "a job goal has an unknown item: pebble",
        "loot gear has no quality: star_hat",
        "an item has no source: lamp",
        "a job board has an unknown faction: moon",
        "a faction with a job board has no levels: moon",
      ],
    });
    expect(source.calls.some((call) => call.startsWith("icons"))).toBe(false);
  });

  it("stops if there are no job boards", async () => {
    await expect(build({ ...makeRows(), job_boards: [] }).result).rejects.toMatchObject({
      problems: ["there are no job boards"],
    });
  });

  it("stops if a difficulty is unknown", async () => {
    const rows = makeRows();
    (rows.job_boards![0]!.difficulties as { id: string }[])[0]!.id = "made-up";
    await expect(build(rows).result).rejects.toMatchObject({
      problems: ["a job board has an unknown difficulty: made-up"],
    });
  });

  it("stops if a difficulty has no id", async () => {
    const rows = makeRows();
    (rows.job_boards![0]!.difficulties as { id: string | null }[])[0]!.id = null;
    await expect(build(rows).result).rejects.toThrow("0.difficulties.0.id: a difficulty has no id");
  });
});

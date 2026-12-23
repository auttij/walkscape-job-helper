import { describe, expect, it } from "vitest";
import { gatheringSkills, itemSources } from "./sources.js";
import type { SourceData } from "./sources.js";
import type {
  Activity,
  Item,
  LootTable,
  LootTableRow,
  Recipe,
} from "./types.js";

// All items, activities and values are made up.
const row = (
  rowItemID: string | null,
  rowWeight = 1,
  rowMinimumAmount = 1,
  rowMaximumAmount = 1,
): LootTableRow => ({
  rowItemID,
  rowWeight,
  rowMinimumAmount,
  rowMaximumAmount,
});

const table = (
  id: string,
  tableRows: LootTableRow[],
  part: Partial<LootTable> = {},
): LootTable => ({ id, noDropChance: 0, tableRows, subTables: null, ...part });

const activity = (
  id: string,
  skill: string,
  tables: string[],
  part: Partial<Activity> = {},
): Activity => ({
  id,
  relatedSkillsList: [skill],
  workRequired: 1000,
  tables: [{ rollAmount: 1, tables }],
  ...part,
});

const pebble: Item = { id: "pebble", type: "material" };

const sourceOf = (item: Item, data: Partial<SourceData>) =>
  itemSources([item], {
    activities: [],
    recipes: [],
    chests: [],
    lootTables: [],
    ...data,
  }).get(item.id);

const yieldOf = (lootTable: LootTable, part: Partial<Activity> = {}) =>
  sourceOf(pebble, {
    activities: [activity("dig", "digging", [lootTable.id], part)],
    lootTables: [lootTable],
  })?.activities[0]?.yield;

describe("yield", () => {
  it("uses the weights, money included, and the average amount", () => {
    const rows = [row("pebble", 1, 2, 4), row("twig", 2), row(null, 1)];
    expect(yieldOf(table("t", rows))).toBeCloseTo(0.75);
  });

  it("uses the no-drop chance, the roll amount and the work", () => {
    const lootTable = table("t", [row("pebble")], { noDropChance: 0.2 });
    expect(
      yieldOf(lootTable, {
        workRequired: 500,
        tables: [{ rollAmount: 3, tables: ["t"] }],
      }),
    ).toBeCloseTo(4.8);
  });

  it("uses 1000 if the work is missing", () => {
    const lootTable = table("t", [row("pebble")]);
    expect(yieldOf(lootTable, { workRequired: null })).toBeCloseTo(1);
  });

  it("adds the sub-tables, without the no-drop chance of the table", () => {
    const lootTable = table("t", [row("pebble")], {
      noDropChance: 0.5,
      subTables: [{ tableRows: [row("pebble"), row("twig")] }],
    });
    expect(yieldOf(lootTable)).toBeCloseTo(1);
  });
});

describe("gatheringSkills", () => {
  const source = (skill: string, amount: number) => ({
    activity: "any",
    skills: [skill],
    yield: amount,
  });

  it("takes skills from 25 % of the best yield", () => {
    expect(
      gatheringSkills([
        source("digging", 100),
        source("diving", 25),
        source("climbing", 24.9),
      ]),
    ).toEqual(["digging", "diving"]);
  });

  it("takes a skill with three activities, whatever the yield", () => {
    expect(
      gatheringSkills([
        source("digging", 100),
        ...[1, 1, 1].map((n) => source("diving", n)),
        ...[1, 1].map((n) => source("climbing", n)),
      ]),
    ).toEqual(["digging", "diving"]);
  });
});

describe("itemSources", () => {
  const lootTables = [table("t", [row("pebble"), row("crown")])];
  const activities = [
    activity("slow", "diving", ["t"], { workRequired: 2000 }),
    activity("fast", "digging", ["t"]),
  ];

  it("sorts the activities by yield and lists all good skills", () => {
    const source = sourceOf(pebble, { activities, lootTables });
    expect(source?.activities.map((a) => a.activity)).toEqual(["fast", "slow"]);
    expect(source?.skills).toEqual(["digging", "diving"]);
  });

  it("lists an item with a recipe under the skill of the recipe", () => {
    const recipes: Recipe[] = [
      { relatedSkills: ["masonry"], itemRewards: { pebble: 1 } },
      { relatedSkills: ["masonry"], itemRewards: { pebble: 2, twig: 1 } },
    ];
    const source = sourceOf(pebble, { activities, lootTables, recipes });
    expect(source?.skills).toEqual(["masonry"]);
    expect(source?.activities).toHaveLength(2);
  });

  it("lists loot gear by chest and activity, not by skill", () => {
    const chests: Item[] = [
      {
        id: "old_box",
        type: "container",
        tables: [{ rollAmount: 2, tables: ["t"] }],
      },
      {
        id: "not_a_chest",
        type: "material",
        tables: [{ rollAmount: 1, tables: ["t"] }],
      },
    ];
    const source = sourceOf(
      { id: "crown", type: "loot" },
      { activities, lootTables, chests },
    );
    expect(source).toMatchObject({ skills: [], chests: ["old_box"] });
    expect(source?.activities).toHaveLength(2);
  });

  it("skips loot tables that are not in the data", () => {
    const source = sourceOf(pebble, {
      activities: [activity("dig", "digging", ["hidden"])],
    });
    expect(source?.activities).toEqual([]);
  });
});

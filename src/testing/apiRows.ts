import type { FakeData } from "./FakeGameDataSource.js";

// All items, boards and values are made up.
export type Rows = NonNullable<FakeData["rows"]>;

export const icon = (name: string) => `assets/icons/${name}.png`;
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

/** Rows of the tools API that make a page with three items. */
export const makeRows = (): Rows => ({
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

export const searchFields = {
  job_boards: { faction: ["moon"] },
  recipes: { keywords: ["none"], relatedSkills: ["glasswork"] },
  activities: { relatedSkillsList: ["digging"] },
  loot_tables: { category: ["normal", "chest"] },
};

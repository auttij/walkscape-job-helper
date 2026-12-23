import type {
  Activity,
  Item,
  LootTable,
  LootTableRoll,
  LootTableRow,
  Recipe,
} from "./types.js";

/** Work of an activity that has none in the data. */
const DEFAULT_WORK = 1000;
/** A skill counts from this part of the best yield. */
const GOOD_YIELD_SHARE = 0.25;
/** A skill also counts if this many of its activities give the item. */
const MANY_ACTIVITIES = 3;

export interface ActivitySource {
  activity: string;
  skills: string[];
  /** Average amount per 1000 steps, with base stats. */
  yield: number;
}

export interface ItemSource {
  /** Skills that the item is listed under. Empty for loot gear. */
  skills: string[];
  /** Skills of the recipes that make the item. */
  recipeSkills: string[];
  /** Best yield first. */
  activities: ActivitySource[];
  /** Ids of the chests that can have the item. */
  chests: string[];
}

export interface SourceData {
  activities: Activity[];
  recipes: Recipe[];
  /** Items with the type `container`. Other types are skipped. */
  chests: Item[];
  lootTables: LootTable[];
}

const rowDrops = (
  rows: LootTableRow[] | null,
  dropChance: number,
): [string, number][] => {
  const all = rows ?? [];
  const totalWeight = all.reduce((sum, row) => sum + row.rowWeight, 0) || 1;
  return all.flatMap((row): [string, number][] => {
    if (row.rowItemID === null) return [];
    const average =
      ((row.rowMinimumAmount || 1) + (row.rowMaximumAmount || 1)) / 2;
    return [
      [row.rowItemID, ((dropChance * row.rowWeight) / totalWeight) * average],
    ];
  });
};

/**
 * Item id and average amount for each row, for one roll of the table. The
 * no-drop chance is only for the table's own rows. Each sub-table counts as a
 * full roll.
 */
const tableDrops = (table: LootTable): [string, number][] => [
  ...rowDrops(table.tableRows, 1 - (table.noDropChance || 0)),
  ...(table.subTables ?? []).flatMap((sub) => rowDrops(sub.tableRows, 1)),
];

/** Item id to average amount, for all rolls of an activity or a chest. */
const rollDrops = (
  rolls: LootTableRoll[] | null | undefined,
  lootTables: Map<string, LootTable>,
): Map<string, number> => {
  const amounts = new Map<string, number>();
  for (const roll of rolls ?? []) {
    for (const id of roll.tables) {
      // The API leaves out hidden loot tables, so an id can be unknown.
      const table = lootTables.get(id);
      if (!table) continue;
      for (const [item, amount] of tableDrops(table)) {
        const total = (amounts.get(item) ?? 0) + amount * (roll.rollAmount || 1);
        amounts.set(item, total);
      }
    }
  }
  return amounts;
};

/** Skills that are a good way to gather an item. */
export const gatheringSkills = (activities: ActivitySource[]): string[] => {
  const bySkill = new Map<string, { best: number; count: number }>();
  for (const activity of activities) {
    for (const skill of activity.skills) {
      const entry = bySkill.get(skill) ?? { best: 0, count: 0 };
      bySkill.set(skill, {
        best: Math.max(entry.best, activity.yield),
        count: entry.count + 1,
      });
    }
  }
  const top = Math.max(0, ...[...bySkill.values()].map(({ best }) => best));
  return [...bySkill]
    .filter(
      ([, { best, count }]) =>
        best >= top * GOOD_YIELD_SHARE || count >= MANY_ACTIVITIES,
    )
    .map(([skill]) => skill);
};

/** Where each of the items comes from, by item id. */
export const itemSources = (
  items: Item[],
  data: SourceData,
): Map<string, ItemSource> => {
  const lootTables = new Map(data.lootTables.map((table) => [table.id, table]));
  const sources = new Map(
    items.map(({ id }): [string, ItemSource] => [
      id,
      { skills: [], recipeSkills: [], activities: [], chests: [] },
    ]),
  );

  for (const activity of data.activities) {
    for (const [item, amount] of rollDrops(activity.tables, lootTables)) {
      sources.get(item)?.activities.push({
        activity: activity.id,
        skills: activity.relatedSkillsList,
        yield: (1000 * amount) / (activity.workRequired || DEFAULT_WORK),
      });
    }
  }
  for (const chest of data.chests) {
    if (chest.type !== "container") continue;
    for (const item of rollDrops(chest.tables, lootTables).keys()) {
      sources.get(item)?.chests.push(chest.id);
    }
  }
  for (const recipe of data.recipes) {
    for (const item of Object.keys(recipe.itemRewards)) {
      const source = sources.get(item);
      if (!source) continue;
      source.recipeSkills = [
        ...new Set([...source.recipeSkills, ...recipe.relatedSkills]),
      ];
    }
  }

  for (const { id, type } of items) {
    const source = sources.get(id);
    if (!source) continue;
    source.activities.sort((a, b) => b.yield - a.yield);
    // Loot gear is listed by its chests and activities, not by skill.
    if (type === "loot") continue;
    source.skills = source.recipeSkills.length
      ? source.recipeSkills
      : gatheringSkills(source.activities);
  }
  return sources;
};

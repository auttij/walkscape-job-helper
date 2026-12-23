// Input types of the calculation module. They have the shape of the
// walkscape-tools-server responses, with only the fields that the rules use.

/** From lowest to highest. Jobs ask for common to legendary. */
export const QUALITIES = [
  "common",
  "uncommon",
  "rare",
  "epic",
  "legendary",
  "ethereal",
] as const;

export type Quality = (typeof QUALITIES)[number];

/** `difficulties[]` of `/job_boards/{id}`. */
export interface JobBoardDifficulty {
  id: string;
  requiredLevel: number;
  targetValue: number;
  guaranteedValue: number;
  bonusValue: number;
  /** Bonus jobs included. */
  jobsPerWeek: number;
  bonusJobsPerWeek: number;
  /** Relative chances, they do not have to add up to 1. */
  qualityChances: Partial<Record<Quality, number>>;
}

/** `goals[]` of `/job_boards/{id}`. */
export interface JobBoardGoal {
  item: string;
  value: number;
  difficulties: string[];
  /** Null for items that are not crafted. */
  qualityValueMultipliers: Partial<Record<Quality, number>> | null;
  /** From 0 to 1. */
  fineChance: number;
  /** Null if `fineChance` is 0. */
  fineValueMultiplier: number | null;
}

/** `/job_boards/{id}`. */
export interface JobBoard {
  id: string;
  difficulties: JobBoardDifficulty[];
  goals: JobBoardGoal[];
}

export interface LootTableRow {
  /** Null for money. */
  rowItemID: string | null;
  rowWeight: number;
  rowMinimumAmount: number;
  rowMaximumAmount: number;
}

/** `/loot_tables/{id}`. */
export interface LootTable {
  id: string;
  /** From 0 to 1. */
  noDropChance: number;
  tableRows: LootTableRow[] | null;
  subTables: { tableRows: LootTableRow[] | null }[] | null;
}

/** `tables[]` of activities and items. */
export interface LootTableRoll {
  rollAmount: number;
  /** Loot table ids. */
  tables: string[];
}

/** `/activities/{id}`. */
export interface Activity {
  id: string;
  relatedSkillsList: string[];
  workRequired: number | null;
  tables: LootTableRoll[] | null;
}

/** `/recipes/{id}`. */
export interface Recipe {
  relatedSkills: string[];
  /** Item id to amount. */
  itemRewards: Record<string, number>;
}

/** `/items/{id}`. Chests have the type `container`. */
export interface Item {
  id: string;
  type: string;
  tables?: LootTableRoll[] | null;
}

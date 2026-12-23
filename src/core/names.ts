import type { Quality } from "./types.js";

const CRAFTED_NAMES: Record<Quality, string> = {
  common: "Normal",
  uncommon: "Good",
  rare: "Great",
  epic: "Excellent",
  legendary: "Perfect",
  ethereal: "Eternal",
};

const LOOT_NAMES: Record<Quality, string> = {
  common: "Common",
  uncommon: "Uncommon",
  rare: "Rare",
  epic: "Epic",
  legendary: "Legendary",
  ethereal: "Ethereal",
};

export const craftedQualityName = (quality: Quality): string =>
  CRAFTED_NAMES[quality];

export const lootQualityName = (quality: Quality): string =>
  LOOT_NAMES[quality];

/** Name of the version of a material or consumable. */
export const fineName = (fine: boolean): string => (fine ? "Fine" : "Normal");

/** The columns of the page. The API has no names for difficulties. */
export const DIFFICULTY_NAMES = ["Easy", "Medium", "Hard", "Extreme"] as const;

const DIFFICULTY_COLUMNS = new Map([
  ["easy", 0],
  ["herberts-easy", 0],
  ["mediocre", 1],
  ["hard", 2],
  ["extreme", 3],
]);

/** Index in `DIFFICULTY_NAMES`, or null for an id that the tool does not know. */
export const difficultyColumn = (difficulty: string): number | null =>
  DIFFICULTY_COLUMNS.get(difficulty) ?? null;

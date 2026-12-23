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

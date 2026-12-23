import { expect, it } from "vitest";
import {
  craftedQualityName,
  DIFFICULTY_NAMES,
  difficultyColumn,
  fineName,
  lootQualityName,
} from "./names.js";
import { QUALITIES } from "./types.js";

it("names the qualities of crafted items", () => {
  expect(QUALITIES.map(craftedQualityName)).toEqual([
    "Normal",
    "Good",
    "Great",
    "Excellent",
    "Perfect",
    "Eternal",
  ]);
});

it("names the qualities of loot gear", () => {
  expect(QUALITIES.map(lootQualityName)).toEqual([
    "Common",
    "Uncommon",
    "Rare",
    "Epic",
    "Legendary",
    "Ethereal",
  ]);
});

it("names the version that is not fine", () => {
  expect(fineName(false)).toBe("Normal");
  expect(fineName(true)).toBe("Fine");
});

it("names the difficulties by id", () => {
  const name = (id: string) => DIFFICULTY_NAMES[difficultyColumn(id)!];
  expect(["easy", "herberts-easy", "mediocre", "hard", "extreme"].map(name)).toEqual([
    "Easy",
    "Easy",
    "Medium",
    "Hard",
    "Extreme",
  ]);
  expect(difficultyColumn("made-up")).toBeNull();
});

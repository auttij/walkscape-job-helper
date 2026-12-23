import { expect, it } from "vitest";
import { craftedQualityName, fineName, lootQualityName } from "./names.js";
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

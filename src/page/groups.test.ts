import { describe, expect, it } from "vitest";
import { makePageData } from "../testing/pageData.js";
import { groupRows, itemType } from "./groups.js";
import type { GroupBy } from "./groups.js";
import { makeModel } from "./model.js";

describe("itemType", () => {
  const type = (type: string, keywords: string[] = [], gearType: string | null = null) =>
    itemType({ type, keywords, gearType });

  it("groups materials by the first keyword that matches", () => {
    expect(type("material", ["ingredient", "fish"])).toBe("Raw fish");
    expect(type("material", ["global", "nugget"])).toBe("Ores and nuggets");
    expect(type("material", ["global"])).toBe("Other materials");
  });

  it("groups consumables", () => {
    expect(type("consumable", ["beverage"])).toBe("Drinks");
    expect(type("consumable", ["cooked_fish"])).toBe("Cooked fish");
    expect(type("consumable")).toBe("Food");
  });

  it("groups crafted gear by its place, and leaves out loot gear", () => {
    expect(type("crafted", [], "secondary")).toBe("Weapons and shields");
    expect(type("crafted", [], "neck")).toBe("Jewellery");
    expect(type("crafted", [], "feet")).toBe("Clothing and armour");
    expect(type("loot", [], "feet")).toBeNull();
  });
});

describe("groupRows", () => {
  const model = makeModel(makePageData());
  const names = (by: GroupBy) =>
    groupRows(model, model.items.map((item) => ({ item })), by).map(({ name, parts }) => [
      name,
      parts.map((part) => `${part.name}: ${part.rows.map(({ item }) => item.id).join()}`),
    ]);
  const loot = [
    ["Loot gear from chests", ["Star box: star_hat"]],
    ["Loot gear from activities", ["Dig a hole: star_hat"]],
  ];

  it("groups by item type", () => {
    expect(names("type")).toEqual([
      ["Materials", ["Ores and nuggets: pebble"]],
      ["Consumables", ["Food: soup"]],
      ["Crafted gear", ["Tools and lights: lamp"]],
      ...loot,
    ]);
  });

  it("has an item in each of its skills", () => {
    expect(names("skill")).toEqual([
      ["Cooking", ["Food: soup"]],
      ["Digging", ["Ores and nuggets: pebble"]],
      ["Diving", ["Ores and nuggets: pebble"]],
      ["Glasswork", ["Tools and lights: lamp"]],
      ...loot,
    ]);
  });
});

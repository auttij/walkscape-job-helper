import { describe, expect, it } from "vitest";
import type { Offer } from "./offers.js";
import {
  exportId,
  factionLevel,
  filterFine,
  isUnlocked,
  itemStatus,
  itemVersionIds,
  ownedVersions,
  readExport,
  spareItems,
  timesPossible,
} from "./player.js";

// All items and values are made up.
const offer = (part: Partial<Offer> = {}): Offer => ({
  board: "test_board",
  difficulty: "calm",
  bonus: false,
  item: "pebble",
  quality: null,
  fine: false,
  chance: 1,
  amount: 10,
  alternatives: [],
  ...part,
});

const crafted = offer({
  item: "hat",
  quality: "rare",
  amount: 4,
  alternatives: [
    { quality: "epic", amount: 2 },
    { quality: "legendary", amount: 1 },
  ],
});

describe("export ids", () => {
  it("makes the id from the name", () => {
    expect(exportId("Mole's Half-Moon \"Hat\" (old)")).toBe(
      "moles_half_moon_hat_old",
    );
  });

  it("has a suffix for each version", () => {
    expect(itemVersionIds("hat")).toEqual([
      "hat",
      "hat_fine",
      "hat_common",
      "hat_uncommon",
      "hat_rare",
      "hat_epic",
      "hat_legendary",
      "hat_ethereal",
    ]);
  });
});

describe("readExport", () => {
  it("adds bank and inventory, and leaves out equipped gear", () => {
    const player = readExport({
      bank: { pebble: 5, twig: 0 },
      inventory: { pebble: 2, hat_rare: 1 },
      gear: { hat_rare: 1 },
      reputation: { moles: 12.5 },
    });
    expect([...(player?.owned ?? [])]).toEqual([
      ["pebble", 7],
      ["hat_rare", 1],
    ]);
    expect(player?.reputation?.get("moles")).toBe(12.5);
  });

  it("tells no reputation from an empty one", () => {
    expect(readExport({ bank: { pebble: 1 } })?.reputation).toBeNull();
    expect(readExport({ bank: { pebble: 1 }, reputation: {} })?.reputation).toEqual(new Map());
  });

  it("skips values that are not numbers", () => {
    const player = readExport({ bank: { pebble: "many", twig: null } });
    expect(player?.owned.size).toBe(0);
  });

  it.each([null, "text", {}, { reputation: {} }])(
    "returns null without a bank or an inventory: %j",
    (data) => {
      expect(readExport(data)).toBeNull();
    },
  );
});

describe("factionLevel", () => {
  it.each([
    [0, 0],
    [99.9, 0],
    [100, 1],
    [249.9, 1],
    [250, 2],
    [9999, 2],
  ])("reputation %d is level %d", (reputation, level) => {
    expect(factionLevel([100, 250], reputation)).toBe(level);
  });

  it("unlocks a difficulty at its level", () => {
    expect(isUnlocked({ requiredLevel: 2 }, 1)).toBe(false);
    expect(isUnlocked({ requiredLevel: 2 }, 2)).toBe(true);
  });
});

describe("timesPossible", () => {
  it("counts whole jobs", () => {
    expect(timesPossible(new Map([["pebble", 29]]), "pebble", offer())).toBe(2);
  });

  it("does not mix fine and normal items", () => {
    const owned = new Map([
      ["pebble", 10],
      ["pebble_fine", 30],
    ]);
    expect(timesPossible(owned, "pebble", offer())).toBe(1);
    expect(timesPossible(owned, "pebble", offer({ fine: true }))).toBe(3);
  });

  it("adds higher qualities, without a mix in one job", () => {
    const owned = new Map([
      ["hat_uncommon", 100],
      ["hat_rare", 7],
      ["hat_epic", 3],
      ["hat_legendary", 2],
      ["hat_ethereal", 50],
    ]);
    // 1 job with rare, 1 with epic and 2 with legendary.
    expect(timesPossible(owned, "hat", crafted)).toBe(4);
  });
});

describe("spareItems", () => {
  const spare = (items: Record<string, number>) =>
    Object.fromEntries(spareItems(new Map(Object.entries(items)), ["hat", "star_hat"]));

  it("keeps one of the best quality, and all of the lower ones are spare", () => {
    expect(spare({ hat_common: 1, hat_rare: 1, hat_legendary: 1 })).toEqual({
      hat_common: 1,
      hat_rare: 1,
      hat_legendary: 0,
    });
    expect(spare({ hat_rare: 3 })).toEqual({ hat_rare: 2 });
  });

  it("keeps an ethereal item, which no job asks for", () => {
    expect(spare({ hat_legendary: 1, hat_ethereal: 1 })).toEqual({ hat_legendary: 1, hat_ethereal: 0 });
  });

  it("keeps one of loot gear", () => {
    expect(spare({ star_hat: 2 })).toEqual({ star_hat: 1 });
  });

  it("does not change other items or the given map", () => {
    const owned = new Map([["pebble", 1], ["hat_rare", 1]]);
    expect(spareItems(owned, ["hat"]).get("pebble")).toBe(1);
    expect(owned.get("hat_rare")).toBe(1);
  });

  it("does not use the last best item for a job", () => {
    const owned = new Map([["hat_epic", 2], ["hat_legendary", 1]]);
    expect(timesPossible(spareItems(owned, ["hat"]), "hat", crafted)).toBe(1);
  });
});

describe("itemStatus", () => {
  const offers = [offer({ amount: 10 }), offer({ amount: 20 })];
  const status = (amount: number, plenty?: number) =>
    itemStatus(new Map([["pebble", amount]]), "pebble", offers, plenty);

  it.each([
    [9, "needMore"],
    [10, "someJobs"],
    [19, "someJobs"],
    [20, "barelyEnough"],
    [99, "barelyEnough"],
    [100, "plenty"],
  ])("%d items: %s", (amount, expected) => {
    expect(status(amount)).toBe(expected);
  });

  it("uses the given number for plenty", () => {
    expect(status(40, 2)).toBe("plenty");
    expect(status(39, 2)).toBe("barelyEnough");
  });

  it("has no result if no job asks for the item", () => {
    expect(itemStatus(new Map([["pebble", 5]]), "pebble", [])).toBeNull();
  });
});

describe("fine items", () => {
  const normal = offer();
  const fine = offer({ fine: true });
  const owned = new Map([
    ["pebble", 3],
    ["pebble_fine", 2],
  ]);

  it("follows the filter", () => {
    expect(filterFine([normal, fine], "all")).toEqual([normal, fine]);
    expect(filterFine([normal, fine], "none")).toEqual([normal]);
    expect(filterFine([normal, fine], "only")).toEqual([fine]);
  });

  it("shows only the versions that a job asks for", () => {
    const versions = (offers: Offer[]) =>
      ownedVersions(owned, "pebble", offers).map((v) => [v.fine, v.amount]);
    expect(versions([normal])).toEqual([[false, 3]]);
    expect(versions([fine])).toEqual([[true, 2]]);
    expect(versions([fine, normal])).toEqual([[false, 3], [true, 2]]);
  });

  it("shows the qualities that a job accepts, lowest first", () => {
    const hats = new Map([
      ["hat_legendary", 1],
      ["hat_common", 9],
      ["hat_rare", 2],
    ]);
    expect(ownedVersions(hats, "hat", [crafted])).toEqual([
      { quality: "rare", fine: false, amount: 2 },
      { quality: "legendary", fine: false, amount: 1 },
    ]);
  });
});

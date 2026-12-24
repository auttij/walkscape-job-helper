import { QUALITIES } from "./types.js";
import type { Quality } from "./types.js";
import type { Offer } from "./offers.js";

export const DEFAULT_PLENTY = 5;

/** Id in the in-game export, from the English name of an item or a faction. */
export const exportId = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[ -]/g, "_")
    .replace(/[()'"]/g, "");

/** Export id of one version of an item. */
export const versionId = (
  id: string,
  { quality, fine }: Pick<Offer, "quality" | "fine">,
): string => {
  if (fine) return `${id}_fine`;
  return quality === null ? id : `${id}_${quality}`;
};

/** Every export id that an item can have. */
export const itemVersionIds = (id: string): string[] => [
  id,
  `${id}_fine`,
  ...QUALITIES.map((quality) => `${id}_${quality}`),
];

/** Export id with its version to amount. */
export type Owned = ReadonlyMap<string, number>;

export interface PlayerData {
  owned: Owned;
  /**
   * Export id of a faction to reputation. Null if the export does not have
   * it. It can be empty: a new player has no reputation yet.
   */
  reputation: ReadonlyMap<string, number> | null;
}

const entries = (value: unknown): [string, unknown][] =>
  typeof value === "object" && value !== null ? Object.entries(value) : [];

/**
 * Reads the parsed in-game export. Bank and inventory count, equipped gear
 * does not. Returns null if the export has neither a bank nor an inventory.
 */
export const readExport = (data: unknown): PlayerData | null => {
  const root = new Map(entries(data));
  if (!root.get("bank") && !root.get("inventory")) return null;

  const owned = new Map<string, number>();
  for (const place of ["bank", "inventory"]) {
    for (const [id, value] of entries(root.get(place))) {
      const amount = Math.floor(Number(value));
      if (Number.isFinite(amount) && amount > 0) {
        owned.set(id, (owned.get(id) ?? 0) + amount);
      }
    }
  }
  const factions = root.get("reputation");
  if (typeof factions !== "object" || factions === null) {
    return { owned, reputation: null };
  }
  const reputation = new Map<string, number>();
  for (const [id, value] of entries(factions)) {
    const amount = Number(value);
    if (Number.isFinite(amount)) reputation.set(id, Math.max(0, amount));
  }
  return { owned, reputation };
};

/**
 * Faction level, which is the number of breakpoints reached. The breakpoints
 * are `requiredReputation` of the faction's rows in `/rewards`.
 */
export const factionLevel = (
  breakpoints: readonly number[],
  reputation: number,
): number => breakpoints.filter((needed) => reputation >= needed).length;

export const isUnlocked = (
  difficulty: { requiredLevel: number },
  level: number,
): boolean => level >= difficulty.requiredLevel;

/**
 * The items that the player can give away. One of the best owned quality of
 * each gear item is left out, because the player wants to use it.
 * @param gear export ids of crafted and loot gear, without a version
 */
export const spareItems = (owned: Owned, gear: Iterable<string>): Owned => {
  const spare = new Map(owned);
  for (const id of gear) {
    // Loot gear has one fixed quality, and no version in its id.
    const versions = [...QUALITIES.map((quality) => versionId(id, { quality, fine: false })).reverse(), id];
    const best = versions.find((version) => (owned.get(version) ?? 0) > 0);
    if (best !== undefined) spare.set(best, owned.get(best)! - 1);
  }
  return spare;
};

export type FineFilter = "all" | "none" | "only";

export const filterFine = <Item extends Offer>(offers: Item[], filter: FineFilter): Item[] =>
  filter === "all"
    ? offers
    : offers.filter(({ fine }) => fine === (filter === "only"));

/**
 * How many times the player can do the job. Higher qualities count, but one
 * job is not filled with a mix of qualities.
 * @param id export id of the item, without a version
 */
export const timesPossible = (
  owned: Owned,
  id: string,
  offer: Offer,
): number => {
  const times = (quality: Quality | null, fine: boolean, amount: number) =>
    Math.floor((owned.get(versionId(id, { quality, fine })) ?? 0) / amount);
  return offer.alternatives.reduce(
    (sum, { quality, amount }) => sum + times(quality, false, amount),
    times(offer.quality, offer.fine, offer.amount),
  );
};

/**
 * - `needMore`: not enough for any job
 * - `someJobs`: enough for some jobs, not all
 * - `barelyEnough`: enough for every job, but not `plenty` times
 * - `plenty`: enough for every job at least `plenty` times
 */
export type Status = "needMore" | "someJobs" | "barelyEnough" | "plenty";

/**
 * Compares the owned amount with each of the item's offers. The caller gives
 * only the offers that are switched on. Returns null if there are none.
 */
export const itemStatus = (
  owned: Owned,
  id: string,
  offers: Offer[],
  plenty: number = DEFAULT_PLENTY,
): Status | null => {
  if (!offers.length) return null;
  const times = offers.map((offer) => timesPossible(owned, id, offer));
  const least = Math.min(...times);
  if (least >= plenty) return "plenty";
  if (least > 0) return "barelyEnough";
  return Math.max(...times) > 0 ? "someJobs" : "needMore";
};

export interface OwnedVersion {
  quality: Quality | null;
  fine: boolean;
  amount: number;
}

/**
 * The owned versions of an item that can be used for the offers. For example,
 * fine items are left out if no offer asks for them.
 */
export const ownedVersions = (
  owned: Owned,
  id: string,
  offers: Offer[],
): OwnedVersion[] => {
  const usable = new Map<string, OwnedVersion>();
  const add = (quality: Quality | null, fine: boolean) => {
    const key = versionId(id, { quality, fine });
    const amount = owned.get(key) ?? 0;
    if (amount > 0) usable.set(key, { quality, fine, amount });
  };
  for (const offer of offers) {
    add(offer.quality, offer.fine);
    for (const { quality } of offer.alternatives) add(quality, false);
  }
  const order = ({ quality, fine }: OwnedVersion) =>
    (quality === null ? -1 : QUALITIES.indexOf(quality)) + (fine ? 1 : 0);
  return [...usable.values()].sort((a, b) => order(a) - order(b));
};

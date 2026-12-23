// What the browser remembers. The keys are those of the prototype. Each value
// is read on its own: one that cannot be read gives its default.
import type { FineFilter } from "../core/index.js";
import { DEFAULT_PLENTY } from "../core/index.js";
import type { GroupBy } from "./groups.js";
import type { Selection } from "./model.js";

export type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** A status index as text, "e" for every job at least once, or "" for all. */
export const STATUS_FILTERS = ["", "0", "1", "2", "3", "e"] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];

/** Every job that the boards can have, or the real jobs of this week. */
export type JobSet = "all" | "week";

/** An amount for each difficulty, or one for all of them. */
export type Layout = "split" | "compact";

export interface Filters {
  jobSet: JobSet;
  /** Null if the player did not choose one: then the screen width decides. */
  layout: Layout | null;
  search: string;
  groupBy: GroupBy;
  fine: FineFilter;
  status: StatusFilter;
  plenty: number;
}

export const MIN_PLENTY = 2;

/** The number of times that counts as plenty, from the text of its field. */
export const readPlenty = (value: unknown): number => {
  const number = Math.floor(Number(value));
  return Number.isFinite(number) && number > 0 ? Math.max(MIN_PLENTY, number) : DEFAULT_PLENTY;
};

/** The format of `jobPick`. The prototype's had board numbers and no version. */
const PICK_VERSION = 2;

const FINE_VALUES: Record<FineFilter, string> = { all: "", none: "no", only: "only" };

type Fields = Map<string, unknown>;

const read = (store: Store | null, key: string): unknown => {
  try {
    return JSON.parse(store?.getItem(key) ?? "null");
  } catch {
    return null;
  }
};

/** Returns false if the browser cannot save it. */
const write = (store: Store | null, key: string, value: unknown): boolean => {
  if (!store) return false;
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

const fieldsOf = (value: unknown): Fields | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? new Map(Object.entries(value)) : null;

const numbersOf = (value: unknown): Map<string, number> | null => {
  const fields = fieldsOf(value);
  if (!fields) return null;
  return new Map(
    [...fields].filter((entry): entry is [string, number] => {
      const number = entry[1];
      return typeof number === "number" && Number.isFinite(number) && number >= 0;
    }),
  );
};

const stringsOf = (value: unknown): Set<string> =>
  new Set(Array.isArray(value) ? value.filter((entry) => typeof entry === "string") : []);

export const loadFilters = (store: Store | null): Filters => {
  const fields: Fields = fieldsOf(read(store, "jobItems")) ?? new Map();
  const search = fields.get("s");
  const fine = (["all", "none", "only"] as const).find((key) => FINE_VALUES[key] === fields.get("f"));
  const layout = fields.get("l");
  return {
    jobSet: fields.get("w") === "week" ? "week" : "all",
    layout: layout === "split" || layout === "compact" ? layout : null,
    search: typeof search === "string" ? search : "",
    groupBy: fields.get("g") === "skill" ? "skill" : "type",
    fine: fine ?? "all",
    status: STATUS_FILTERS.find((status) => status === fields.get("h")) ?? "",
    plenty: readPlenty(fields.get("t")),
  };
};

export const saveFilters = (store: Store | null, filters: Filters): boolean =>
  write(store, "jobItems", {
    w: filters.jobSet,
    l: filters.layout,
    s: filters.search,
    g: filters.groupBy,
    f: FINE_VALUES[filters.fine],
    h: filters.status,
    t: String(filters.plenty),
  });

export const loadSelection = (store: Store | null): Selection => {
  const pick = fieldsOf(read(store, "jobPick"));
  const known = pick?.get("v") === PICK_VERSION ? pick : null;
  return {
    reputation: numbersOf(read(store, "jobRep")) ?? new Map(),
    offJobs: stringsOf(known?.get("off")),
    offBoards: stringsOf(known?.get("hid")),
  };
};

export const saveSelection = (store: Store | null, selection: Selection): void => {
  write(store, "jobRep", Object.fromEntries(selection.reputation));
  write(store, "jobPick", { v: PICK_VERSION, off: [...selection.offJobs], hid: [...selection.offBoards] });
};

/** Null if the player has not loaded an export. */
export const loadOwned = (store: Store | null): Map<string, number> | null => numbersOf(read(store, "jobOwn"));

export const saveOwned = (store: Store | null, owned: ReadonlyMap<string, number>): boolean =>
  write(store, "jobOwn", Object.fromEntries(owned));

export const removeOwned = (store: Store | null): void => {
  try {
    store?.removeItem("jobOwn");
  } catch {
    // Nothing was saved in this browser.
  }
};

export const loadJobsOpen = (store: Store | null): boolean => read(store, "jobTab") === 1;

export const saveJobsOpen = (store: Store | null, open: boolean): void => {
  write(store, "jobTab", open ? 1 : 0);
};

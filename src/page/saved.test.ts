import { describe, expect, it } from "vitest";
import * as saved from "./saved.js";

const makeStore = (values: Record<string, string> = {}) => {
  const map = new Map(Object.entries(values));
  const store: saved.Store = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
  return { map, store };
};

const DEFAULTS: saved.Filters = { jobSet: "all", layout: null, search: "", groupBy: "type", fine: "all", status: "", plenty: 5 };

describe("filters", () => {
  it("gives back what was saved", () => {
    const { store } = makeStore();
    const filters: saved.Filters = {
      jobSet: "week", layout: "compact", search: "a", groupBy: "skill", fine: "only", status: "e", plenty: 9,
    };
    expect(saved.saveFilters(store, filters)).toBe(true);
    expect(saved.loadFilters(store)).toEqual(filters);
  });

  it("reads the format of the prototype", () => {
    const { store } = makeStore({ jobItems: '{"s":"x","g":"skill","f":"no","h":"0","t":"12"}' });
    expect(saved.loadFilters(store)).toEqual({
      ...DEFAULTS, search: "x", groupBy: "skill", fine: "none", status: "0", plenty: 12,
    });
  });

  it.each(["{", "null", "[]", "3", '{"s":1,"g":"x","f":true,"h":7,"t":"many","w":1,"l":"wide"}'])("has defaults for %s", (value) => {
    expect(saved.loadFilters(makeStore({ jobItems: value }).store)).toEqual(DEFAULTS);
  });

  it("has a lowest number for plenty", () => {
    expect(["1", "2", "2.9", "", "-4"].map(saved.readPlenty)).toEqual([2, 2, 2, 5, 5]);
  });
});

describe("selection", () => {
  it("gives back what was saved", () => {
    const { store } = makeStore();
    const selection = {
      reputation: new Map([["moon", 3.5]]),
      offJobs: new Set(["a/easy"]),
      offBoards: new Set(["b"]),
    };
    saved.saveSelection(store, selection);
    expect(saved.loadSelection(store)).toEqual(selection);
  });

  it("does not use the board numbers of the prototype, but keeps its reputation", () => {
    const { store } = makeStore({ jobPick: '{"off":["0-1"],"hid":[2]}', jobRep: '{"moon":40}' });
    expect(saved.loadSelection(store)).toEqual({
      reputation: new Map([["moon", 40]]),
      offJobs: new Set(),
      offBoards: new Set(),
    });
  });

  it("uses the default only for the value that cannot be read", () => {
    const { store } = makeStore({ jobPick: '{"v":2,"off":7,"hid":["b",1]}', jobRep: "{" });
    expect(saved.loadSelection(store)).toEqual({
      reputation: new Map(),
      offJobs: new Set(),
      offBoards: new Set(["b"]),
    });
  });
});

describe("owned items", () => {
  it("gives back what was saved, until it is removed", () => {
    const { store } = makeStore();
    expect(saved.loadOwned(store)).toBeNull();
    saved.saveOwned(store, new Map([["pebble", 4]]));
    expect(saved.loadOwned(store)).toEqual(new Map([["pebble", 4]]));
    saved.removeOwned(store);
    expect(saved.loadOwned(store)).toBeNull();
  });

  it("leaves out amounts that are not numbers", () => {
    const { store } = makeStore({ jobOwn: '{"a":2,"b":"3","c":null,"d":-1}' });
    expect(saved.loadOwned(store)).toEqual(new Map([["a", 2]]));
  });
});

it("remembers if the table of boards is open", () => {
  const { store, map } = makeStore();
  expect(saved.loadJobsOpen(store)).toBe(true);
  saved.saveJobsOpen(store, false);
  expect(map.get("jobTab")).toBe("0");
  expect(saved.loadJobsOpen(store)).toBe(false);
});

it("works in a browser that blocks or fills its storage", () => {
  const fail = () => {
    throw new Error("blocked");
  };
  for (const store of [null, { getItem: fail, setItem: fail, removeItem: fail }]) {
    expect(saved.loadFilters(store)).toEqual(DEFAULTS);
    expect(saved.saveOwned(store, new Map())).toBe(false);
    expect(() => saved.removeOwned(store)).not.toThrow();
  }
});

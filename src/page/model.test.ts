import { describe, expect, it } from "vitest";
import { makePageData } from "../testing/pageData.js";
import { bonusOnlyBoards, isJobShown, isWeekCurrent, levelOf, makeModel, toggleJobs } from "./model.js";
import type { Selection } from "./model.js";

const model = makeModel(makePageData());
const noChoices = (): Selection => ({ reputation: new Map(), offJobs: new Set(), offBoards: new Set() });
const shown = (selection: Selection) => model.jobs.filter((job) => isJobShown(selection, job)).map(({ key }) => key);

describe("makeModel", () => {
  it("sorts factions by levels, then boards and items by name", () => {
    expect(model.factions.map(({ exportId, boards }) => [exportId, boards.map(({ name }) => name)])).toEqual([
      ["moons_guild", ["Crater", "Dune"]],
      ["sun_club", ["Flare"]],
    ]);
    expect(model.items.map(({ id }) => id)).toEqual(["soup", "lamp", "pebble", "star_hat"]);
    expect(model.skills).toEqual(["Cooking", "Digging", "Diving", "Glasswork"]);
  });

  it("sorts the offers by board, difficulty, fine and quality", () => {
    const offers = (id: string) =>
      model.items
        .find((item) => item.id === id)!
        .offers.map(({ boardName, column, fine, quality, amount }) => [boardName, column, fine || quality, amount]);
    expect(offers("pebble").slice(0, 3)).toEqual([
      ["Crater", 0, null, 10],
      ["Crater", 0, true, 5],
      ["Crater", 1, null, 20],
    ]);
    expect(offers("lamp").slice(0, 2)).toEqual([
      ["Crater", 0, "common", 2],
      ["Crater", 0, "uncommon", 1],
    ]);
  });

  it("finds the boards that have only bonus jobs in the easy column", () => {
    expect(bonusOnlyBoards(model)).toEqual(["Flare"]);
  });
});

describe("week", () => {
  it("has only the items and jobs of the week", () => {
    expect(model.week!.items.map(({ id, offers }) => [id, offers.map(({ jobKey, amount }) => [jobKey, amount])])).toEqual([
      ["lamp", [["crater/hard", 4]]],
      ["pebble", [["crater/easy", 5], ["dune/mediocre", 30]]],
    ]);
    expect(makeModel({ ...makePageData(), week: null }).week).toBeNull();
  });

  it("is current until its end", () => {
    const week = { endsAt: "2000-01-03T00:00:00.000Z", items: [] };
    expect(isWeekCurrent(week, new Date("2000-01-02T23:59:59Z"))).toBe(true);
    expect(isWeekCurrent(week, new Date(week.endsAt))).toBe(false);
    expect(isWeekCurrent(null, new Date())).toBe(false);
  });
});

describe("selection", () => {
  it("shows every job at first", () => {
    expect(shown(noChoices())).toHaveLength(model.jobs.length);
  });

  it("locks the jobs above the faction level", () => {
    const selection = { ...noChoices(), reputation: new Map([["moons_guild", 69]]) };
    expect(levelOf(selection, model.factions[0]!)).toBe(1);
    expect(shown(selection)).not.toContain("crater/hard");
    selection.reputation.set("moons_guild", 70);
    expect(shown(selection)).toContain("crater/hard");
  });

  it("hides a board and keeps its difficulties", () => {
    const selection = noChoices();
    toggleJobs(selection, model.jobs.filter(({ key }) => key === "crater/easy"));
    selection.offBoards.add("crater");
    expect(shown(selection)).toEqual(["dune/easy", "dune/mediocre", "flare/herberts-easy"]);
    selection.offBoards.delete("crater");
    expect(shown(selection)).not.toContain("crater/easy");
    expect(shown(selection)).toContain("crater/mediocre");
  });

  it("switches jobs on if one of them is off, otherwise off", () => {
    const selection = noChoices();
    const easy = model.jobs.filter(({ column }) => column === 0);
    toggleJobs(selection, easy.slice(0, 1));
    toggleJobs(selection, easy);
    expect(selection.offJobs.size).toBe(0);
    toggleJobs(selection, easy);
    expect(selection.offJobs.size).toBe(easy.length);
  });
});

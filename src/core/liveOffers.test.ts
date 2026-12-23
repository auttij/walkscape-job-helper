import { describe, expect, it } from "vitest";
import { makePageData } from "../testing/pageData.js";
import type { LiveJob, LiveJobOption } from "./jobCheck.js";
import { liveOffers } from "./liveOffers.js";

// All items, boards and values are made up.
const { items } = makePageData();

const option = (id: string | null, quality: string, quantity: number, tag = "none"): LiveJobOption => ({
  item: { id, quality, tag },
  quantity,
});

const job = (goal: LiveJobOption, part: Partial<LiveJob> = {}, alternatives: LiveJobOption[] = []): LiveJob => ({
  id: 1,
  board: "crater",
  difficulty: "easy",
  bonus: false,
  goals: [{ ...goal, alternatives }],
  ...part,
});

describe("liveOffers", () => {
  it("has the real amount, also if the calculated one differs", () => {
    expect(liveOffers([job(option("pebble", "common", 77))], items)).toEqual({
      offers: [
        {
          board: "crater",
          difficulty: "easy",
          bonus: false,
          item: "pebble",
          quality: null,
          fine: false,
          chance: 1,
          amount: 77,
          alternatives: [],
        },
      ],
      leftOutJobs: [],
    });
  });

  it("has the quality of crafted items only, and the fine tag", () => {
    const { offers } = liveOffers(
      [
        job(option("lamp", "common", 2), {}, [option("lamp", "uncommon", 1)]),
        job(option("star_hat", "epic", 1), { board: "dune" }),
        job(option("pebble", "common", 5, "fine"), { bonus: true }),
      ],
      items,
    );
    expect(offers).toMatchObject([
      { item: "lamp", quality: "common", fine: false, alternatives: [{ quality: "uncommon", amount: 1 }] },
      { item: "star_hat", quality: null, fine: false },
      { item: "pebble", quality: null, fine: true, bonus: true },
    ]);
  });

  it("has one offer for each goal", () => {
    const goals = [option("pebble", "common", 1), option("star_hat", "epic", 2)];
    const live = job(goals[0]!, { goals: goals.map((goal) => ({ ...goal, alternatives: [] })) });
    expect(liveOffers([live], items).offers.map(({ item }) => item)).toEqual(["pebble", "star_hat"]);
  });

  it("names the jobs that cannot be shown", () => {
    const pebble = option("pebble", "common", 1);
    const result = liveOffers(
      [
        job(option(null, "common", 1), { id: 1 }),
        job(option("other", "common", 1), { id: 2 }),
        job(pebble, { id: 3, board: null }),
        job(pebble, { id: 4, difficulty: "extreme" }),
        job(option("lamp", "shiny", 1), { id: 5 }),
        job(pebble, { id: 6, goals: [] }),
        job(pebble, { id: 7 }),
      ],
      items,
    );
    expect(result.leftOutJobs).toEqual([1, 2, 3, 4, 5, 6]);
    expect(result.offers).toHaveLength(1);
  });
});

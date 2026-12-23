import { describe, expect, it } from "vitest";
import { mismatchedJobs } from "./jobCheck.js";
import type { CalculatedItem, LiveJob, LiveJobOption } from "./jobCheck.js";
import type { Offer } from "./offers.js";

// All items, boards and values are made up.
const offer = (item: string, part: Partial<Offer> = {}): Offer => ({
  board: "crater",
  difficulty: "easy",
  bonus: false,
  item,
  quality: null,
  fine: false,
  chance: 1,
  amount: 10,
  alternatives: [],
  ...part,
});

const items: CalculatedItem[] = [
  { quality: null, offers: [offer("pebble"), offer("pebble", { fine: true, amount: 5 })] },
  { quality: "epic", offers: [offer("star_hat", { amount: 1 })] },
  {
    quality: null,
    offers: [
      offer("lamp", {
        quality: "common",
        amount: 4,
        alternatives: [
          { quality: "uncommon", amount: 2 },
          { quality: "rare", amount: 1 },
        ],
      }),
    ],
  },
];

const option = (id: string | null, quantity: number, quality = "common", tag: string | null = "none"): LiveJobOption => ({
  item: { id, quality, tag },
  quantity,
});

const job = (goal: LiveJobOption, part: Partial<LiveJob> = {}, alternatives: LiveJobOption[] = []): LiveJob => ({
  id: 7,
  board: "crater",
  difficulty: "easy",
  bonus: false,
  goals: [{ ...goal, alternatives }],
  ...part,
});

const lampAlternatives = [option("lamp", 1, "rare"), option("lamp", 2, "uncommon")];

describe("mismatchedJobs", () => {
  it.each([
    ["a normal item", job(option("pebble", 10))],
    ["an item without a tag", job(option("pebble", 10, "common", null))],
    ["a fine item", job(option("pebble", 5, "common", "fine"))],
    ["loot gear with its fixed quality", job(option("star_hat", 1, "epic"))],
    ["a crafted item, with the alternatives in any order", job(option("lamp", 4), {}, lampAlternatives)],
  ])("matches %s", (_, live) => {
    expect(mismatchedJobs([live], items)).toEqual([]);
  });

  it.each([
    ["board", job(option("pebble", 10), { board: "dune" })],
    ["unknown board", job(option("pebble", 10), { board: null })],
    ["difficulty", job(option("pebble", 10), { difficulty: "hard" })],
    ["bonus", job(option("pebble", 10), { bonus: true })],
    ["item", job(option("soup", 10))],
    ["unknown item", job(option(null, 10))],
    ["quality", job(option("star_hat", 1, "rare"))],
    ["fine", job(option("pebble", 10, "common", "fine"))],
    ["unknown tag", job(option("pebble", 10, "common", "shiny"))],
    ["amount", job(option("pebble", 11))],
    ["missing alternatives", job(option("lamp", 4))],
    ["alternative amount", job(option("lamp", 4), {}, [option("lamp", 1, "rare"), option("lamp", 3, "uncommon")])],
    ["no goals", job(option("pebble", 10), { goals: [] })],
  ])("reports a job with another value: %s", (_, live) => {
    expect(mismatchedJobs([live], items)).toEqual([7]);
  });

  it("reports only the jobs that differ", () => {
    const jobs = [job(option("pebble", 10), { id: 1 }), job(option("pebble", 9), { id: 2 })];
    expect(mismatchedJobs(jobs, items)).toEqual([2]);
  });

  it("needs a match for each goal", () => {
    const goals = [option("pebble", 10), option("pebble", 9)].map((goal) => ({ ...goal, alternatives: [] }));
    expect(mismatchedJobs([job(option("pebble", 10), { goals })], items)).toEqual([7]);
  });
});

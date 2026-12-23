import { describe, expect, it } from "vitest";
import { alternativeAmount, boardOffers, jobAmount } from "./offers.js";
import type { JobBoard, JobBoardDifficulty, JobBoardGoal } from "./types.js";

// All items, boards and values are made up.
const difficulty = (
  part: Partial<JobBoardDifficulty> = {},
): JobBoardDifficulty => ({
  id: "calm",
  requiredLevel: 0,
  targetValue: 90,
  guaranteedValue: 10,
  bonusValue: 50,
  jobsPerWeek: 4,
  bonusJobsPerWeek: 0,
  qualityChances: { common: 1 },
  ...part,
});

const goal = (part: Partial<JobBoardGoal> = {}): JobBoardGoal => ({
  item: "moon_pebble",
  value: 10,
  difficulties: ["calm"],
  qualityValueMultipliers: null,
  fineChance: 0,
  fineValueMultiplier: null,
  ...part,
});

const board = (part: Partial<JobBoard> = {}): JobBoard => ({
  id: "test_board",
  difficulties: [difficulty()],
  goals: [goal()],
  ...part,
});

describe("jobAmount", () => {
  it("rounds to the nearest whole number, and a half up", () => {
    expect(jobAmount(104, 10)).toBe(10);
    expect(jobAmount(105, 10)).toBe(11);
  });

  it("is at least 1", () => {
    expect(jobAmount(100, 5000)).toBe(1);
  });
});

describe("alternativeAmount", () => {
  it("rounds up", () => {
    expect(alternativeAmount(10, 1, 3)).toBe(4);
  });

  it("does not go up because of a rounding error", () => {
    // The exact result is 11, but floating point gives a little more.
    expect((12 * 1.1) / 1.2).toBeGreaterThan(11);
    expect(alternativeAmount(12, 1.1, 1.2)).toBe(11);
  });

  it("is at least 1", () => {
    expect(alternativeAmount(1, 1, 100)).toBe(1);
  });
});

describe("boardOffers", () => {
  it("uses the target value and the guaranteed value", () => {
    expect(boardOffers(board())).toEqual([
      {
        board: "test_board",
        difficulty: "calm",
        bonus: false,
        item: "moon_pebble",
        quality: null,
        fine: false,
        chance: 1,
        amount: 10,
        alternatives: [],
      },
    ]);
  });

  it.each([
    { bonusJobsPerWeek: 0, expected: [[false, 10]] },
    { bonusJobsPerWeek: 1, expected: [[false, 10], [true, 15]] },
    { bonusJobsPerWeek: 4, expected: [[true, 15]] },
  ])(
    "has the right kinds with $bonusJobsPerWeek of 4 bonus jobs",
    ({ bonusJobsPerWeek, expected }) => {
      const offers = boardOffers(
        board({ difficulties: [difficulty({ bonusJobsPerWeek })] }),
      );
      expect(offers.map((o) => [o.bonus, o.amount])).toEqual(expected);
    },
  );

  it("has no offers for a difficulty without jobs", () => {
    const difficulties = [difficulty({ jobsPerWeek: 0 })];
    expect(boardOffers(board({ difficulties }))).toEqual([]);
  });

  it.each([
    { fineChance: 0, expected: [[false, 1, 10]] },
    { fineChance: 0.25, expected: [[false, 0.75, 10], [true, 0.25, 4]] },
    { fineChance: 1, expected: [[true, 1, 4]] },
  ])("handles a fine chance of $fineChance", ({ fineChance, expected }) => {
    const fineValueMultiplier = fineChance ? 2.5 : null;
    const offers = boardOffers(
      board({ goals: [goal({ fineChance, fineValueMultiplier })] }),
    );
    expect(offers.map((o) => [o.fine, o.chance, o.amount])).toEqual(expected);
  });

  it("gives each quality of a crafted item its amount and alternatives", () => {
    const offers = boardOffers(
      board({
        difficulties: [difficulty({ qualityChances: { rare: 1, common: 3 } })],
        goals: [
          goal({
            qualityValueMultipliers: {
              common: 1,
              uncommon: 1.5,
              rare: 3,
              epic: 6,
              legendary: 20,
            },
          }),
        ],
      }),
    );
    expect(offers).toMatchObject([
      {
        quality: "common",
        chance: 0.75,
        amount: 10,
        alternatives: [
          { quality: "uncommon", amount: 7 },
          { quality: "rare", amount: 4 },
          { quality: "epic", amount: 2 },
          { quality: "legendary", amount: 1 },
        ],
      },
      {
        quality: "rare",
        chance: 0.25,
        amount: 3,
        alternatives: [
          { quality: "epic", amount: 2 },
          { quality: "legendary", amount: 1 },
        ],
      },
    ]);
  });

  it("uses the board's own difficulties, and only those of the goal", () => {
    const offers = boardOffers(
      board({
        difficulties: [
          difficulty({ id: "own-calm", targetValue: 40 }),
          difficulty({ id: "own-wild", targetValue: 290 }),
        ],
        goals: [
          goal({ item: "a", difficulties: ["own-calm", "own-wild"] }),
          goal({ item: "b", difficulties: ["own-wild"] }),
        ],
      }),
    );
    expect(offers.map((o) => [o.item, o.difficulty, o.amount])).toEqual([
      ["a", "own-calm", 5],
      ["a", "own-wild", 30],
      ["b", "own-wild", 30],
    ]);
  });

  it("keeps both goals that have the same item", () => {
    const goals = [goal({ value: 10 }), goal({ value: 20 })];
    const offers = boardOffers(board({ goals }));
    expect(offers.map((o) => [o.item, o.amount])).toEqual([
      ["moon_pebble", 10],
      ["moon_pebble", 5],
    ]);
  });

  it("stops if a multiplier is missing", () => {
    const crafted = goal({ qualityValueMultipliers: { rare: 2 } });
    expect(() => boardOffers(board({ goals: [crafted] }))).toThrow(
      "no multiplier for common",
    );
    expect(() =>
      boardOffers(board({ goals: [goal({ fineChance: 1 })] })),
    ).toThrow("no multiplier for fine");
  });
});

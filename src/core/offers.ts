import { QUALITIES } from "./types.js";
import type {
  JobBoard,
  JobBoardDifficulty,
  JobBoardGoal,
  Quality,
} from "./types.js";

export interface Alternative {
  quality: Quality;
  amount: number;
}

/** One version of a job that a board can have. */
export interface Offer {
  board: string;
  difficulty: string;
  bonus: boolean;
  item: string;
  /** Null for items that are not crafted. */
  quality: Quality | null;
  fine: boolean;
  /** Chance of this quality or fine version when the goal is picked, 0 to 1. */
  chance: number;
  amount: number;
  /** Higher qualities that can be handed in instead. */
  alternatives: Alternative[];
}

type Version = Pick<
  Offer,
  "quality" | "fine" | "chance" | "amount" | "alternatives"
>;

export const jobBudget = (
  difficulty: JobBoardDifficulty,
  bonus: boolean,
): number =>
  difficulty.targetValue +
  difficulty.guaranteedValue +
  (bonus ? difficulty.bonusValue : 0);

export const jobAmount = (budget: number, unitValue: number): number =>
  Math.max(1, Math.round(budget / unitValue));

/** Amount of a higher quality that replaces `amount` of the asked quality. */
export const alternativeAmount = (
  amount: number,
  multiplier: number,
  higherMultiplier: number,
): number =>
  // 1e-9: a whole number must not go up by one because of a rounding error.
  Math.max(1, Math.ceil((amount * multiplier) / higherMultiplier - 1e-9));

const craftedVersions = (
  goal: JobBoardGoal,
  multipliers: Partial<Record<Quality, number>>,
  difficulty: JobBoardDifficulty,
  budget: number,
): Version[] => {
  const chances = QUALITIES.map((quality) => ({
    quality,
    chance: difficulty.qualityChances[quality] ?? 0,
  })).filter(({ chance }) => chance > 0);
  const total = chances.reduce((sum, { chance }) => sum + chance, 0);

  return chances.map(({ quality, chance }) => {
    const multiplier = multipliers[quality];
    if (multiplier === undefined) {
      throw new Error(`Goal ${goal.item} has no multiplier for ${quality}`);
    }
    const amount = jobAmount(budget, goal.value * multiplier);
    const alternatives = QUALITIES.slice(
      QUALITIES.indexOf(quality) + 1,
    ).flatMap((higher) => {
      const higherMultiplier = multipliers[higher];
      return higherMultiplier === undefined
        ? []
        : [
          {
            quality: higher,
            amount: alternativeAmount(amount, multiplier, higherMultiplier),
          },
        ];
    });
    return { quality, fine: false, chance: chance / total, amount, alternatives };
  });
};

const otherVersions = (goal: JobBoardGoal, budget: number): Version[] => {
  const version = (fine: boolean, chance: number, multiplier: number) => ({
    quality: null,
    fine,
    chance,
    amount: jobAmount(budget, goal.value * multiplier),
    alternatives: [],
  });
  const versions: Version[] = [];
  if (goal.fineChance < 1) versions.push(version(false, 1 - goal.fineChance, 1));
  if (goal.fineChance > 0) {
    if (goal.fineValueMultiplier === null) {
      throw new Error(`Goal ${goal.item} has no multiplier for fine items`);
    }
    versions.push(version(true, goal.fineChance, goal.fineValueMultiplier));
  }
  return versions;
};

/**
 * Everything that a board can ask for. An item that is in two goals of the
 * board has the offers of both.
 */
export const boardOffers = (board: JobBoard): Offer[] =>
  board.goals.flatMap((goal) =>
    board.difficulties
      .filter(({ id }) => goal.difficulties.includes(id))
      .flatMap((difficulty) => {
        const { jobsPerWeek, bonusJobsPerWeek } = difficulty;
        const kinds: boolean[] = [];
        if (bonusJobsPerWeek < jobsPerWeek) kinds.push(false);
        if (bonusJobsPerWeek > 0) kinds.push(true);

        return kinds.flatMap((bonus) => {
          const budget = jobBudget(difficulty, bonus);
          const versions = goal.qualityValueMultipliers
            ? craftedVersions(
              goal,
              goal.qualityValueMultipliers,
              difficulty,
              budget,
            )
            : otherVersions(goal, budget);
          return versions.map((version) => ({
            board: board.id,
            difficulty: difficulty.id,
            bonus,
            item: goal.item,
            ...version,
          }));
        });
      }),
  );

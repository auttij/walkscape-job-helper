import type { CalculatedItem, LiveJob } from "./jobCheck.js";
import type { Offer } from "./offers.js";
import { QUALITIES } from "./types.js";
import type { Quality } from "./types.js";

export interface LiveOffers {
  /** One offer for each goal of a job, with the amount of the real job. */
  offers: Offer[];
  /** Ids of the jobs with a board, difficulty, item or quality that is not known. */
  leftOutJobs: number[];
}

const placeKey = (board: string | null, difficulty: string | null): string => JSON.stringify([board, difficulty]);

const readQuality = (value: string | null): Quality | undefined => QUALITIES.find((quality) => quality === value);

/** The real jobs in the shape of the calculated offers of `items`. */
export const liveOffers = (jobs: LiveJob[], items: CalculatedItem[]): LiveOffers => {
  const calculated = items.flatMap(({ offers }) => offers);
  const places = new Set(calculated.map(({ board, difficulty }) => placeKey(board, difficulty)));
  const known = new Set(calculated.map(({ item }) => item));
  const crafted = new Set(calculated.filter(({ quality }) => quality !== null).map(({ item }) => item));

  const goalOffer = (job: LiveJob, goal: LiveJob["goals"][number]): Offer | null => {
    const { board, difficulty, bonus } = job;
    const { id, tag } = goal.item;
    if (board === null || difficulty === null || !places.has(placeKey(board, difficulty))) return null;
    if (id === null || !known.has(id)) return null;
    // Other items have a quality in the live data too, but the player cannot choose it.
    const quality = crafted.has(id) ? readQuality(goal.item.quality) : null;
    if (quality === undefined) return null;
    return {
      board,
      difficulty,
      bonus,
      item: id,
      quality,
      fine: tag === "fine",
      chance: 1,
      amount: goal.quantity,
      alternatives: goal.alternatives.flatMap(({ item, quantity }) => {
        const higher = readQuality(item.quality);
        return higher ? [{ quality: higher, amount: quantity }] : [];
      }),
    };
  };

  const result: LiveOffers = { offers: [], leftOutJobs: [] };
  for (const job of jobs) {
    const offers = job.goals.map((goal) => goalOffer(job, goal));
    if (!offers.length || offers.includes(null)) result.leftOutJobs.push(job.id);
    else result.offers.push(...offers.filter((offer) => offer !== null));
  }
  return result;
};

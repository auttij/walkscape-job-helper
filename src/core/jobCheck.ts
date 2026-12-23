import type { Offer } from "./offers.js";
import type { Quality } from "./types.js";

/** `item` of a goal or an alternative of `/jobs`. */
export interface LiveJobItem {
  /** Null for an item that the API does not know. */
  id: string | null;
  quality: string | null;
  /** "fine" for the fine version, "none" for other items. */
  tag: string | null;
}

export interface LiveJobOption {
  item: LiveJobItem;
  quantity: number;
}

/** `jobs[]` of `/jobs`. */
export interface LiveJob {
  id: number;
  board: string | null;
  difficulty: string | null;
  bonus: boolean;
  goals: (LiveJobOption & { alternatives: LiveJobOption[] })[];
}

export interface CalculatedItem {
  /** The fixed quality of loot gear. Null for other items. */
  quality: Quality | null;
  offers: Offer[];
}

type Place = Pick<LiveJob, "board" | "difficulty" | "bonus">;

const optionKey = ({ item, quantity }: LiveJobOption): string =>
  JSON.stringify([item.id, item.quality, item.tag ?? "none", quantity]);

const goalKey = ({ board, difficulty, bonus }: Place, goal: LiveJob["goals"][number]): string =>
  JSON.stringify([board, difficulty, bonus, optionKey(goal), goal.alternatives.map(optionKey).sort()]);

/** The key of the live goal that an offer predicts. */
const offerKey = (offer: Offer, fixedQuality: Quality | null): string => {
  const option = (quality: Quality, quantity: number): LiveJobOption => ({
    item: { id: offer.item, quality, tag: offer.fine ? "fine" : "none" },
    quantity,
  });
  return goalKey(offer, {
    ...option(offer.quality ?? fixedQuality ?? "common", offer.amount),
    alternatives: offer.alternatives.map(({ quality, amount }) => option(quality, amount)),
  });
};

/** The ids of the live jobs that no offer predicts. */
export const mismatchedJobs = (jobs: LiveJob[], items: CalculatedItem[]): number[] => {
  const known = new Set(items.flatMap(({ quality, offers }) => offers.map((offer) => offerKey(offer, quality))));
  return jobs
    .filter((job) => !job.goals.length || !job.goals.every((goal) => known.has(goalKey(job, goal))))
    .map(({ id }) => id);
};

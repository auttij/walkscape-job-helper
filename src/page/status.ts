import { itemStatus } from "../core/index.js";
import type { Offer, Owned, Status } from "../core/index.js";

/** From worst to best. The index is in the class names and the saved filter. */
export const STATUSES: readonly Status[] = ["needMore", "someJobs", "barelyEnough", "plenty"];

/** What the player has, and the number of times that counts as plenty. */
export interface Comparison {
  owned: Owned;
  /** `owned` without the gear that the player keeps. Jobs can use only these. */
  spare: Owned;
  plenty: number;
}

export interface StatusText {
  mark: string;
  name: string;
  meaning: string;
}

export const statusTexts = (plenty: number): StatusText[] => [
  { mark: "✕", name: "Need more", meaning: "not enough for any job" },
  { mark: "◐", name: "Some jobs", meaning: "enough for some jobs, not all" },
  {
    mark: "✓",
    name: "Barely enough",
    meaning: plenty > 2 ? `every job 1 to ${plenty - 1} times` : "every job 1 time",
  },
  { mark: "★", name: "Plenty", meaning: `every job ${plenty} times or more` },
];

/** Index in `STATUSES`. There must be at least one offer. */
export const statusIndex = ({ spare, plenty }: Comparison, id: string, offers: Offer[]): number =>
  STATUSES.indexOf(itemStatus(spare, id, offers, plenty)!);

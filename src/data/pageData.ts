import type { ItemSource, Offer, Quality } from "../core/index.js";

/** `out/data.json`: all that the page needs. It is game data, never commit it. */
export interface PageData {
  /** Data version of the tools API. */
  version: string;
  /** ISO 8601. */
  builtAt: string;
  /** Skill id to name. */
  skills: Record<string, string>;
  /** Only factions that have a job board. */
  factions: PageFaction[];
  boards: PageBoard[];
  /** Activity id to name, for the activities in `items`. */
  activities: Record<string, string>;
  /** Chest id to name, for the chests in `items`. */
  chests: Record<string, string>;
  items: PageItem[];
  /** Null if the check was not done. */
  jobCheck: JobCheck | null;
  /** The real jobs of the week of the build. Null if there were none. */
  week: PageWeek | null;
}

export interface PageWeek {
  /** ISO 8601. The jobs are out of date from this time. */
  endsAt: string;
  offers: Offer[];
}

/** The result of the comparison with the real jobs of one week. */
export interface JobCheck {
  /** Week number of `/jobs`. */
  week: number;
  matches: number;
  mismatches: number;
  /** ISO 8601. */
  checkedAt: string;
}

export interface PageFaction {
  id: string;
  name: string;
  /** Data URI. */
  icon: string;
  /** Reputation that each level needs, from level 1. */
  breakpoints: number[];
}

export interface PageBoard {
  id: string;
  name: string;
  faction: string;
  difficulties: { id: string; requiredLevel: number }[];
}

export interface PageItem {
  id: string;
  name: string;
  type: string;
  gearType: string | null;
  keywords: string[];
  /** The fixed quality of loot gear. Null for other items. */
  quality: Quality | null;
  /** Data URI. */
  icon: string;
  source: ItemSource;
  offers: Offer[];
}

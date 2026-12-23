import type { Logger } from "pino";
import { liveOffers, mismatchedJobs } from "../core/index.js";
import type { CalculatedItem } from "../core/index.js";
import type { GameDataSource } from "../source/GameDataSource.js";
import { jobsWeekSchema, parseResponse } from "./apiRows.js";
import type { JobCheck, PageWeek } from "./pageData.js";

export interface LiveJobs {
  jobCheck: JobCheck | null;
  week: PageWeek | null;
}

const NO_JOBS: LiveJobs = { jobCheck: null, week: null };

/**
 * Reads the real jobs of this week and compares them with the calculated
 * offers. Both results are null if there are no jobs of this week. The log has
 * job ids only, because item names and amounts are game data.
 */
export const readLiveJobs = async (
  source: GameDataSource,
  items: CalculatedItem[],
  logger: Logger,
  now: Date,
): Promise<LiveJobs> => {
  const json = await source.getJobs();
  const week = json === null ? null : parseResponse(json, jobsWeekSchema, "/jobs");
  if (!week?.jobs.length) {
    logger.warn("there are no live jobs, the amounts are not checked");
    return NO_JOBS;
  }

  // The API can send its last known week if it cannot get the new one.
  if (Date.parse(week.endsAt) <= now.getTime()) {
    logger.warn({ week: week.weekIndex }, "the live jobs are from a week that has ended, the amounts are not checked");
    return NO_JOBS;
  }

  const jobIds = mismatchedJobs(week.jobs, items);
  const check: JobCheck = {
    week: week.weekIndex,
    matches: week.jobs.length - jobIds.length,
    mismatches: jobIds.length,
    checkedAt: now.toISOString(),
  };
  const { matches, mismatches } = check;
  if (mismatches) {
    logger.warn({ week: check.week, matches, mismatches, jobIds }, "live jobs differ from the calculated amounts");
  } else {
    logger.info({ week: check.week, matches, mismatches }, "all live jobs match the calculated amounts");
  }

  const { offers, leftOutJobs } = liveOffers(week.jobs, items);
  if (leftOutJobs.length) {
    logger.warn({ week: check.week, jobIds: leftOutJobs }, "live jobs with unknown parts are not on the page");
  }
  return { jobCheck: check, week: { endsAt: new Date(week.endsAt).toISOString(), offers } };
};

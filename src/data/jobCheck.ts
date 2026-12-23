import type { Logger } from "pino";
import { mismatchedJobs } from "../core/index.js";
import type { CalculatedItem } from "../core/index.js";
import type { GameDataSource } from "../source/GameDataSource.js";
import { jobsWeekSchema, parseResponse } from "./apiRows.js";
import type { JobCheck } from "./pageData.js";

/**
 * Compares the real jobs of this week with the calculated offers. Gives null
 * if there are no jobs of this week to compare. The log has job ids only, because item
 * names and amounts are game data.
 */
export const checkLiveJobs = async (
  source: GameDataSource,
  items: CalculatedItem[],
  logger: Logger,
  now: Date,
): Promise<JobCheck | null> => {
  const json = await source.getJobs();
  const week = json === null ? null : parseResponse(json, jobsWeekSchema, "/jobs");
  if (!week?.jobs.length) {
    logger.warn("there are no live jobs, the amounts are not checked");
    return null;
  }

  // The API can send its last known week if it cannot get the new one.
  if (Date.parse(week.endsAt) <= now.getTime()) {
    logger.warn({ week: week.weekIndex }, "the live jobs are from a week that has ended, the amounts are not checked");
    return null;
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
  return check;
};

import { readFile } from "node:fs/promises";
import type { Logger } from "pino";
import { z } from "zod";
import type { Offer } from "../core/index.js";
import { ApiShapeError } from "../data/apiRows.js";
import { buildPageData, DataBuildError } from "../data/buildPageData.js";
import { checkLiveJobs, type LiveJobs } from "../data/jobCheck.js";
import type { PageData } from "../data/pageData.js";
import { renderPage } from "../data/renderPage.js";
import { ToolsApiError, type GameDataSource } from "../source/GameDataSource.js";
import { writeFileAtomic } from "../writeFileAtomic.js";
import { makeServedPage, type ServedPage } from "./servedPage.js";

/**
 * Bump when the content of `PageData` changes. The data is then built again
 * without a new version of the tools API. A change of only the page needs no
 * bump: the saved data goes into the new page at the start.
 */
export const PAGE_FORMAT_VERSION = 1;

/** The saved file, in one piece so that one rename swaps all of it. It is game data. */
const savedSchema = z.object({
  format: z.number(),
  html: z.string().min(1),
  data: z.looseObject({ version: z.string(), builtAt: z.iso.datetime() }),
});

interface Saved {
  format: number;
  html: string;
  data: PageData;
}

export interface PageSyncOptions {
  source: GameDataSource;
  /** The page without data. */
  shell: string;
  /** Where the last good page is kept. */
  file: string;
  logger: Logger;
  now?: () => Date;
  format?: number;
}

export type SyncOutcome = "unchanged" | "new jobs" | "new data";

/** For the comparison: the date of the check changes each time. */
const withoutDate = ({ jobCheck, week }: LiveJobs): string =>
  JSON.stringify([jobCheck && { ...jobCheck, checkedAt: null }, week]);

/**
 * New data without jobs gets the running week of the old data, without the jobs
 * that the new data does not know. They are not checked against the new amounts.
 */
const keepWeek = (data: PageData, old: PageData, now: Date): PageData => {
  if (data.week || !old.week || Date.parse(old.week.endsAt) <= now.getTime()) return data;
  const key = ({ board, difficulty, item, quality }: Offer) => JSON.stringify([board, difficulty, item, quality === null]);
  const known = new Set(data.items.flatMap(({ offers }) => offers.map(key)));
  const offers = old.week.offers.filter((offer) => known.has(key(offer)));
  return offers.length ? { ...data, week: { ...old.week, offers } } : data;
};

/** Keeps the page up to date with the tools API. After any failure, the last good page stays. */
export class PageSync {
  readonly #options: Required<PageSyncOptions>;
  #saved: Saved | null = null;
  #page: ServedPage | null = null;
  /** The last response of `/jobs` that is on the page, so that each one is checked and logged once. */
  #lastJobs: string | null = null;

  constructor(options: PageSyncOptions) {
    this.#options = { now: () => new Date(), format: PAGE_FORMAT_VERSION, ...options };
  }

  /** The page to serve. Null until the first one is ready. */
  get page(): ServedPage | null {
    return this.#page;
  }

  /** Reads the page of an earlier run. It does not use the API. */
  async load(): Promise<void> {
    const { file, format, logger, shell } = this.#options;
    let text: string;
    try {
      text = await readFile(file, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      logger.info("there is no saved page yet");
      return;
    }
    let saved: Saved;
    try {
      saved = savedSchema.parse(JSON.parse(text)) as unknown as Saved;
    } catch {
      // The reason is not logged: it can hold a part of the file.
      logger.warn({ file }, "the saved page cannot be read, a new one will be built");
      return;
    }
    // Data of another format may not work in this page, so that page stays as it was.
    const html = saved.format === format ? renderPage(shell, saved.data) : saved.html;
    this.#use({ ...saved, html });
    logger.info({ version: saved.data.version, builtAt: saved.data.builtAt }, "serving the saved page");
  }

  /** One check of the API. Logs a failure and throws it. */
  async sync(): Promise<SyncOutcome> {
    const { logger } = this.#options;
    try {
      return await this.#sync();
    } catch (error) {
      if (error instanceof DataBuildError) {
        logger.error({ problems: error.problems }, "sync failed: the data is not complete");
      } else if (error instanceof ToolsApiError || error instanceof ApiShapeError) {
        logger.error({ reason: error.message }, "sync failed");
      } else {
        logger.error({ err: error }, "sync failed");
      }
      throw error;
    }
  }

  async #sync(): Promise<SyncOutcome> {
    const { source, format, logger, now } = this.#options;
    const { version } = await source.getVersion();
    const saved = this.#saved;
    if (saved?.data.version === version && saved.format === format) return this.#syncJobs(saved.data);

    logger.info({ version, served: saved?.data.version ?? null }, "building the page");
    const built = await buildPageData(source, logger, now());
    // Data of another format may have another shape, so nothing is taken from it.
    const data = saved?.format === format ? keepWeek(built, saved.data, now()) : built;
    await this.#save(data);
    // The next /jobs is compared with the new data, also if its response is the same as before.
    this.#lastJobs = null;
    logger.info({ version: data.version, items: data.items.length }, "new page is ready");
    return "new data";
  }

  async #syncJobs(data: PageData): Promise<SyncOutcome> {
    const { source, logger, now } = this.#options;
    const json = await source.getJobs();
    const response = JSON.stringify(json);
    if (response === this.#lastJobs) return "unchanged";

    const live = checkLiveJobs(json, data.items, logger, now());
    // Without new jobs, the page keeps the week that it has. It hides a week that has ended.
    const isNew = live.week !== null && withoutDate(live) !== withoutDate(data);
    if (isNew) {
      await this.#save({ ...data, ...live });
      logger.info({ week: live.jobCheck?.week }, "new jobs are on the page");
    }
    this.#lastJobs = response;
    return isNew ? "new jobs" : "unchanged";
  }

  /** Saves first: if that fails, the old page stays in the file and in memory. */
  async #save(data: PageData): Promise<void> {
    const { file, format, shell } = this.#options;
    const saved = { format, html: renderPage(shell, data), data };
    await writeFileAtomic(file, JSON.stringify(saved));
    this.#use(saved);
  }

  #use(saved: Saved): void {
    this.#saved = saved;
    this.#page = makeServedPage(saved.html, saved.data);
  }
}

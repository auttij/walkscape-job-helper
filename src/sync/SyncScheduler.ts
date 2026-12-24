// Based on walkscape-map, apps/server/src/sync/SyncScheduler.ts (2026-12-23).
import type { Logger } from "pino";

const MAX_BACKOFF_MS = 60 * 60 * 1000;

/** The interval, doubled for each failure in a row after the first, up to 1 hour or the interval. */
export const nextDelayMs = (intervalMs: number, failures: number): number =>
  Math.min(Math.max(intervalMs, MAX_BACKOFF_MS), intervalMs * 2 ** Math.max(0, failures - 1));

export interface SyncSchedulerOptions {
  /** Logs its own failures. */
  sync: () => Promise<unknown>;
  intervalMs: number;
  logger: Logger;
}

/** Runs the sync at the start and then after each wait. The wait starts when a sync ends, so two never overlap. */
export class SyncScheduler {
  readonly #options: SyncSchedulerOptions;
  #timer: NodeJS.Timeout | undefined;
  #stopped = false;
  #failures = 0;

  constructor(options: SyncSchedulerOptions) {
    this.#options = options;
  }

  /** Resolves when the first sync ends, also if it fails. */
  start(): Promise<void> {
    return this.#run();
  }

  /** Does not wait for a sync that is running. */
  stop(): void {
    this.#stopped = true;
    clearTimeout(this.#timer);
  }

  async #run(): Promise<void> {
    const { sync, intervalMs, logger } = this.#options;
    try {
      await sync();
      this.#failures = 0;
    } catch {
      this.#failures++;
    }
    if (this.#stopped) return;
    const delay = nextDelayMs(intervalMs, this.#failures);
    if (this.#failures) {
      logger.warn({ failures: this.#failures, retryInSeconds: Math.round(delay / 1000) }, "sync will run again");
    }
    this.#timer = setTimeout(() => void this.#run(), delay);
  }
}

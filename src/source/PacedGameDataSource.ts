// Copied from walkscape-map, apps/server/src/source/PacedGameDataSource.ts (2026-12-23), without the
// parts for map images.
import type { ApiVersion, GameDataSource } from "./GameDataSource.js";

export interface PacingOptions {
  /** Calls in flight at once. */
  concurrency: number;
  /** Calls started in any 60 s window. Retries inside the client are not counted. */
  requestsPerMinute: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

const WINDOW_MS = 60_000;

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Keeps a full build inside the API key's rate limit: at most `concurrency`
 * calls at once and `requestsPerMinute` calls started per minute. The tools
 * API answers 429 when the limit is hit, and the client does not retry that.
 */
export class PacedGameDataSource implements GameDataSource {
  readonly #inner: GameDataSource;
  readonly #concurrency: number;
  readonly #perMinute: number;
  readonly #now: () => number;
  readonly #sleep: (ms: number) => Promise<void>;
  #active = 0;
  readonly #waiting: (() => void)[] = [];
  readonly #starts: number[] = [];

  constructor(inner: GameDataSource, options: PacingOptions) {
    if (!(options.concurrency >= 1) || !(options.requestsPerMinute >= 1)) {
      throw new RangeError("concurrency and requestsPerMinute must be at least 1");
    }
    this.#inner = inner;
    this.#concurrency = Math.floor(options.concurrency);
    this.#perMinute = Math.floor(options.requestsPerMinute);
    this.#now = options.now ?? Date.now;
    this.#sleep = options.sleep ?? defaultSleep;
  }

  getVersion(): Promise<ApiVersion> {
    return this.#paced(() => this.#inner.getVersion());
  }

  getList(resource: string): Promise<unknown> {
    return this.#paced(() => this.#inner.getList(resource));
  }

  getDetail(resource: string, id: string): Promise<unknown> {
    return this.#paced(() => this.#inner.getDetail(resource, id));
  }

  searchDetailed(resource: string, field: string, value: string): Promise<unknown> {
    return this.#paced(() => this.#inner.searchDetailed(resource, field, value));
  }

  getJobs(): Promise<unknown> {
    return this.#paced(() => this.#inner.getJobs());
  }

  getOpenApiDocument(): Promise<unknown> {
    return this.#paced(() => this.#inner.getOpenApiDocument());
  }

  getIcons(paths: readonly string[]): Promise<Map<string, string>> {
    return this.#paced(() => this.#inner.getIcons(paths));
  }

  async #paced<T>(call: () => Promise<T>): Promise<T> {
    await this.#acquire();
    try {
      await this.#waitForWindow();
      return await call();
    } finally {
      this.#release();
    }
  }

  async #acquire(): Promise<void> {
    if (this.#active < this.#concurrency) {
      this.#active++;
      return;
    }
    // The slot is handed over by #release, so #active stays the same.
    await new Promise<void>((resolve) => this.#waiting.push(resolve));
  }

  #release(): void {
    const next = this.#waiting.shift();
    if (next) next();
    else this.#active--;
  }

  async #waitForWindow(): Promise<void> {
    for (;;) {
      const now = this.#now();
      while (this.#starts.length > 0 && this.#starts[0]! <= now - WINDOW_MS) this.#starts.shift();
      if (this.#starts.length < this.#perMinute) {
        this.#starts.push(now);
        return;
      }
      await this.#sleep(this.#starts[0]! + WINDOW_MS - now);
    }
  }
}

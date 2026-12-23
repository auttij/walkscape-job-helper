// Copied from walkscape-map, apps/server/src/source/ToolsApiClient.ts (2026-12-23), without the
// parts for map images.
import type { Logger } from "pino";
import { apiVersionSchema, iconBatchSchema, ToolsApiError, type ApiVersion, type GameDataSource } from "./GameDataSource.js";

export interface ToolsApiClientOptions {
  /** Base URL without a trailing slash. */
  baseUrl: string;
  /** Sent as `Authorization: Bearer <key>`. Never logged, never in a URL. */
  apiKey: string;
  logger: Logger;
  /** Per attempt, body included. Default 30 s. */
  timeoutMs?: number;
  /** Retries after the first attempt, on network errors, timeouts and 5xx. Default 3. */
  retries?: number;
  /** First backoff; it doubles per retry, with jitter. Default 500 ms. */
  retryBaseMs?: number;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

const RESOURCE_PATTERN = /^[a-z][a-z_]*$/;
/** An image as `/icons/batch` sends it. */
const DATA_URI_PATTERN = /^data:image\/[^;,]+;base64,.+$/;
const FIELD_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/;

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** GameDataSource over HTTP, for walkscape-tools-server. */
export class ToolsApiClient implements GameDataSource {
  readonly #apiKey: string;
  readonly #baseUrl: string;
  readonly #logger: Logger;
  readonly #timeoutMs: number;
  readonly #retries: number;
  readonly #retryBaseMs: number;
  readonly #fetch: typeof fetch;
  readonly #sleep: (ms: number) => Promise<void>;
  readonly #random: () => number;

  constructor(options: ToolsApiClientOptions) {
    this.#apiKey = options.apiKey;
    this.#baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.#logger = options.logger.child({ component: "tools-api" });
    this.#timeoutMs = options.timeoutMs ?? 30_000;
    this.#retries = options.retries ?? 3;
    this.#retryBaseMs = options.retryBaseMs ?? 500;
    this.#fetch = options.fetch ?? globalThis.fetch;
    this.#sleep = options.sleep ?? defaultSleep;
    this.#random = options.random ?? Math.random;
  }

  async getVersion(): Promise<ApiVersion> {
    const path = "/version";
    const result = apiVersionSchema.safeParse(await this.#json(path));
    if (!result.success) {
      throw new ToolsApiError(`tools API ${path} returned an unexpected shape`, "invalid-response", path);
    }
    return result.data;
  }

  async getList(resource: string): Promise<unknown> {
    return this.#json(`/${checkResource(resource)}`);
  }

  async getDetail(resource: string, id: string): Promise<unknown> {
    return this.#json(`/${checkResource(resource)}/${encodeSegment(id, "id")}`);
  }

  async searchDetailed(resource: string, field: string, value: string): Promise<unknown> {
    if (!FIELD_PATTERN.test(field)) {
      throw new ToolsApiError("search field must be letters, digits and underscores", "invalid-argument", field);
    }
    if (value === "") {
      throw new ToolsApiError("search value is empty", "invalid-argument", field);
    }
    const query = new URLSearchParams({ detailed: "true", [field]: value });
    return this.#json(`/${checkResource(resource)}/search?${query}`);
  }

  async getJobs(): Promise<unknown> {
    try {
      return await this.#json("/jobs");
    } catch (error) {
      if (error instanceof ToolsApiError && error.status === 503) return null;
      throw error;
    }
  }

  async getOpenApiDocument(): Promise<unknown> {
    return this.#json("/docs/openapi.json");
  }

  async getIcons(paths: readonly string[]): Promise<Map<string, string>> {
    for (const icon of paths) icon.split("/").forEach((segment) => encodeSegment(segment, "icon path"));
    const path = "/icons/batch";
    const result = iconBatchSchema.safeParse(await this.#json(path, { iconPaths: paths }));
    if (!result.success) {
      throw new ToolsApiError(`tools API ${path} returned an unexpected shape`, "invalid-response", path);
    }
    return new Map(
      paths.map((icon) => {
        const uri = result.data[icon] ?? "";
        if (!DATA_URI_PATTERN.test(uri)) throw new ToolsApiError(`tools API ${path} returned no image for ${icon}`, "invalid-response", path);
        return [icon, uri];
      }),
    );
  }

  /** GET, or POST when there is a body. Every call only reads, so both are retried. */
  async #json(path: string, postBody?: unknown): Promise<unknown> {
    const body = await this.#request(path, postBody);
    try {
      return JSON.parse(body);
    } catch {
      throw new ToolsApiError(`tools API ${path} returned invalid JSON`, "invalid-response", path);
    }
  }

  async #request(path: string, postBody?: unknown): Promise<string> {
    const headers = { Authorization: `Bearer ${this.#apiKey}`, Accept: "application/json" };
    const init: RequestInit =
      postBody === undefined
        ? { headers }
        : { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(postBody) };
    const url = `${this.#baseUrl}${path}`;
    for (let attempt = 1; ; attempt++) {
      const isLast = attempt > this.#retries;
      let error: ToolsApiError;
      try {
        const response = await this.#fetch(url, {
          ...init,
          signal: AbortSignal.timeout(this.#timeoutMs),
        });
        if (response.ok) return await response.text();
        // Drop the body unread: the status says enough, and the body is not logged.
        await response.body?.cancel().catch(() => undefined);
        error = this.#httpError(path, response.status);
        if (response.status < 500) throw error;
      } catch (caught) {
        if (caught instanceof ToolsApiError) throw caught;
        error = toNetworkError(caught, path);
      }
      if (isLast) {
        this.#logger.error({ path, status: error.status, kind: error.kind, attempts: attempt }, "tools API call failed");
        throw error;
      }
      const delay = Math.round(this.#retryBaseMs * 2 ** (attempt - 1) * (0.5 + this.#random() / 2));
      this.#logger.warn({ path, status: error.status, kind: error.kind, attempt, delayMs: delay }, "tools API call failed, retrying");
      await this.#sleep(delay);
    }
  }

  #httpError(path: string, status: number): ToolsApiError {
    if (status === 401) {
      this.#logger.error({ path, status }, "tools API rejected the API key (401)");
    } else if (status === 429) {
      this.#logger.warn({ path, status }, "tools API rate limit hit (429)");
    } else if (status < 500) {
      this.#logger.warn({ path, status }, "tools API returned a client error");
    }
    return new ToolsApiError(`tools API ${path} returned ${status}`, "http", path, status);
  }
}

function toNetworkError(caught: unknown, path: string): ToolsApiError {
  const name = caught instanceof Error ? caught.name : "";
  if (name === "TimeoutError" || name === "AbortError") {
    return new ToolsApiError(`tools API ${path} timed out`, "timeout", path);
  }
  // The cause's message is not passed on: it may hold the request URL or headers.
  return new ToolsApiError(`tools API ${path} could not be reached`, "network", path);
}

function checkResource(resource: string): string {
  if (!RESOURCE_PATTERN.test(resource)) {
    throw new ToolsApiError("resource must be lower case letters and underscores", "invalid-argument", resource);
  }
  return resource;
}

function encodeSegment(value: string, what: string): string {
  if (value === "" || value === "." || value === "..") {
    throw new ToolsApiError(`${what} has an empty or relative segment`, "invalid-argument", value);
  }
  return encodeURIComponent(value);
}

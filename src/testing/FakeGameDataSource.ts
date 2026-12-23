// Copied from walkscape-map, apps/server/src/testing/FakeGameDataSource.ts (2026-12-23), without the
// parts for map images.
import { ToolsApiError, type ApiVersion, type GameDataSource } from "../source/GameDataSource.js";

type Row = { id: string } & Record<string, unknown>;

export interface FakeData {
  version?: string;
  /** Full rows per resource. Lists, details and searches all read these. */
  rows?: Record<string, Row[]>;
  /** The response of `/jobs`. Without it, the jobs are not available. */
  jobs?: unknown;
  /** Search field values per resource, written into the OpenAPI document. */
  searchFields?: Record<string, Record<string, string[]>>;
  /** Search results to leave out, by resource and row id, to test the fallback. */
  hideFromSearch?: Record<string, string[]>;
  /**
   * Data URIs of icons by tools API path, such as `assets/icons/a.png`. Like the real
   * API, an unknown icon gives the fallback icon when there is one.
   */
  icons?: Record<string, string>;
}

export const FAKE_FALLBACK_ICON = "assets/icons/locations/unknown_1.png";

/** A GameDataSource over made-up data, for tests. Records every call. */
export class FakeGameDataSource implements GameDataSource {
  readonly calls: string[] = [];
  readonly #data: FakeData;

  constructor(data: FakeData) {
    this.#data = data;
  }

  async getVersion(): Promise<ApiVersion> {
    this.calls.push("version");
    return { version: this.#data.version ?? "test-1", details: {} };
  }

  async getList(resource: string): Promise<unknown> {
    this.calls.push(`list ${resource}`);
    return this.#rows(resource);
  }

  async getDetail(resource: string, id: string): Promise<unknown> {
    this.calls.push(`detail ${resource} ${id}`);
    const row = this.#rows(resource).find((r) => r.id === id);
    if (!row) throw new ToolsApiError(`/${resource}/${id} returned 404`, "http", `/${resource}/${id}`, 404);
    return row;
  }

  async searchDetailed(resource: string, field: string, value: string): Promise<unknown> {
    this.calls.push(`search ${resource} ${field}=${value}`);
    const hidden = new Set(this.#data.hideFromSearch?.[resource] ?? []);
    return this.#rows(resource).filter((row) => {
      if (hidden.has(row.id)) return false;
      const v = row[field];
      return v === value || (Array.isArray(v) && v.includes(value));
    });
  }

  async getJobs(): Promise<unknown> {
    this.calls.push("jobs");
    return this.#data.jobs ?? null;
  }

  async getOpenApiDocument(): Promise<unknown> {
    this.calls.push("openapi");
    const paths: Record<string, unknown> = {};
    for (const [resource, fields] of Object.entries(this.#data.searchFields ?? {})) {
      paths[`/${resource}/search`] = {
        get: {
          parameters: [
            { name: "detailed", in: "query", schema: { type: "string", enum: ["true", "false"] } },
            ...Object.entries(fields).map(([name, values]) => ({
              name,
              in: "query",
              schema: { type: "string", enum: values },
            })),
          ],
        },
      };
    }
    return { openapi: "3.0.0", paths };
  }

  async getIcons(paths: readonly string[]): Promise<Map<string, string>> {
    this.calls.push(`icons ${paths.join(" ")}`);
    return new Map(paths.map((path) => [path, this.#icon(path)]));
  }

  #icon(path: string): string {
    const icons = this.#data.icons;
    if (!icons) return `data:image/png;base64,${Buffer.from(path).toString("base64")}`;
    const icon = icons[path] ?? icons[FAKE_FALLBACK_ICON];
    if (!icon) throw new ToolsApiError(`/icons/batch returned no image for ${path}`, "invalid-response", "/icons/batch");
    return icon;
  }

  #rows(resource: string): Row[] {
    const rows = this.#data.rows?.[resource];
    if (!rows) throw new ToolsApiError(`/${resource} returned 404`, "http", `/${resource}`, 404);
    return rows;
  }
}

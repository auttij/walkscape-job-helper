// Copied from walkscape-map, apps/server/src/source/GameDataSource.ts (2026-12-23), without the
// parts for map images.
import { z } from "zod";

/** `GET /version` of the tools API. */
export const apiVersionSchema = z.object({
  /** Short hash of the API, assets and locales commits. */
  version: z.string().min(1),
  /** The commits the hash is made of. */
  details: z.record(z.string(), z.unknown()),
});

/** `POST /icons/batch`: icon path to a base64 data URI, or null when the API cannot read it. */
export const iconBatchSchema = z.record(z.string(), z.string().nullable());

export type ApiVersion = z.infer<typeof apiVersionSchema>;

/**
 * Where the game data comes from. The data builder
 * depends on this port only, so tests can give them a fake source with
 * made-up data. ToolsApiClient is the real adapter.
 */
export interface GameDataSource {
  getVersion(): Promise<ApiVersion>;
  /** `GET /<resource>`, such as `locations`. The builder validates the JSON. */
  getList(resource: string): Promise<unknown>;
  /** `GET /<resource>/<id>`. The builder validates the JSON. */
  getDetail(resource: string, id: string): Promise<unknown>;
  /**
   * `GET /<resource>/search?detailed=true&<field>=<value>`: the full rows
   * whose field equals the value or, for a list field, holds it.
   */
  searchDetailed(resource: string, field: string, value: string): Promise<unknown>;
  /**
   * `GET /jobs`: the real jobs of this week. Null if the API does not have
   * them now (503). The builder validates the JSON.
   */
  getJobs(): Promise<unknown>;
  /** `GET /docs/openapi.json`. It lists the values of each search field. */
  getOpenApiDocument(): Promise<unknown>;
  /**
   * Many icons as data URIs in one call, `POST /icons/batch`, by the paths
   * asked for. An icon the API does not have comes back as its fallback icon.
   */
  getIcons(paths: readonly string[]): Promise<Map<string, string>>;
}

export type ToolsApiErrorKind = "network" | "timeout" | "http" | "invalid-response" | "invalid-argument";

/** A failed call. The message holds the path and status only, never the key. */
export class ToolsApiError extends Error {
  constructor(
    message: string,
    readonly kind: ToolsApiErrorKind,
    readonly path: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ToolsApiError";
  }
}

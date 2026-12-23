// Based on walkscape-map, apps/server/src/data/fetchRows.ts (2026-12-23).
// Here the caller names the search field: the field with the fewest values,
// which the map picks, can leave out most of the rows.
import type { z } from "zod";
import type { GameDataSource } from "../source/GameDataSource.js";
import { ApiShapeError, listRowSchema, parseRows } from "./apiRows.js";

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * The values of a search field, from the OpenAPI document. Empty if the
 * document does not list them.
 */
export const searchValues = (document: unknown, resource: string, field: string): string[] => {
  let node = document;
  for (const key of ["paths", `/${resource}/search`, "get", "parameters"]) {
    node = isObject(node) ? node[key] : undefined;
  }
  const parameters: unknown[] = Array.isArray(node) ? node : [];
  const parameter = parameters.filter(isObject).find((p) => p.name === field && (p.in ?? "query") === "query");
  const values = isObject(parameter?.schema) ? parameter.schema.enum : undefined;
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter((v): v is string => typeof v === "string" && v !== ""))];
};

/** The full rows of the searches for each value, without duplicates. */
export const searchRows = async <T extends { id: string }>(
  source: GameDataSource,
  resource: string,
  field: string,
  values: readonly string[],
  schema: z.ZodType<T>,
): Promise<T[]> => {
  const results = await Promise.all(values.map((value) => source.searchDetailed(resource, field, value)));
  const rows = results.flatMap((json) => parseRows(json, schema, `/${resource}/search`));
  return [...new Map(rows.map((row) => [row.id, row])).values()];
};

/**
 * Every listed row of a resource with its detail fields, in list order: one
 * search for each value of the field, then a call by id for each listed row
 * that no search returned.
 */
export const fetchDetailedRows = async <T extends { id: string }>(
  source: GameDataSource,
  document: unknown,
  resource: string,
  field: string,
  schema: z.ZodType<T>,
): Promise<T[]> => {
  const values = searchValues(document, resource, field);
  // Without values, each row would need its own call and pass the rate limit.
  if (!values.length) {
    throw new ApiShapeError(`tools API /${resource}/search lists no values for ${field}`);
  }
  const [list, searched] = await Promise.all([
    source.getList(resource),
    searchRows(source, resource, field, values, schema),
  ]);
  const listed = parseRows(list, listRowSchema, `/${resource}`);
  const found = new Map(searched.map((row) => [row.id, row]));
  return Promise.all(
    listed.map(async ({ id }) => {
      const row = found.get(id);
      if (row) return row;
      const [detail] = parseRows([await source.getDetail(resource, id)], schema, `/${resource}/<id>`);
      return detail!;
    }),
  );
};

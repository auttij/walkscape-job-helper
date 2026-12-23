// Copied from walkscape-map, apps/server/src/contract/contract.ts (2026-12-23),
// with this tool's schemas and with unions that differ in their fields.
import { z } from "zod";
import {
  activityRowSchema,
  factionRowSchema,
  itemRowSchema,
  jobBoardRowSchema,
  jobsWeekSchema,
  listRowSchema,
  lootTableRowSchema,
  recipeRowSchema,
  reputationRowSchema,
  skillRowSchema,
} from "../data/apiRows.js";
import { searchValues } from "../data/fetchRows.js";
import { apiVersionSchema, iconBatchSchema } from "../source/GameDataSource.js";

/**
 * Checks the tools API's OpenAPI document against the fields this tool reads:
 * the zod schemas in data/apiRows.ts and GameDataSource.ts, so the list has
 * one source. Reports field paths and type names only. The document holds
 * examples and search values that are game data: never print it.
 */

/** Which response a schema is read from. */
export type Endpoint = "list" | "search" | "detail" | "version" | "jobs" | "icon batch";

export interface ContractEntry {
  /** The resource, such as `locations`; empty for `/version`, `/jobs` and `/icons/batch`. */
  resource: string;
  endpoint: Endpoint;
  schema: z.ZodType;
  /** The field that the builder searches by. Only for `search`. */
  searchField?: string;
}

/** The three responses that fetchDetailedRows reads. */
const detailedRows = (resource: string, searchField: string, schema: z.ZodType): ContractEntry[] => [
  { resource, endpoint: "list", schema: listRowSchema },
  { resource, endpoint: "search", schema, searchField },
  { resource, endpoint: "detail", schema },
];

/** Every response the builder reads, and the schema it reads it with. */
export const CONTRACT: readonly ContractEntry[] = [
  { resource: "", endpoint: "version", schema: apiVersionSchema },
  { resource: "", endpoint: "jobs", schema: jobsWeekSchema },
  { resource: "", endpoint: "icon batch", schema: iconBatchSchema },
  ...detailedRows("job_boards", "faction", jobBoardRowSchema),
  ...detailedRows("recipes", "relatedSkills", recipeRowSchema),
  ...detailedRows("activities", "relatedSkillsList", activityRowSchema),
  ...detailedRows("loot_tables", "category", lootTableRowSchema),
  { resource: "factions", endpoint: "list", schema: factionRowSchema },
  { resource: "skills", endpoint: "list", schema: skillRowSchema },
  { resource: "rewards", endpoint: "search", schema: reputationRowSchema, searchField: "type" },
  { resource: "items", endpoint: "search", schema: itemRowSchema, searchField: "type" },
];

type JsonSchema = {
  $ref?: string;
  type?: string | string[];
  nullable?: boolean;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema | JsonSchema[];
  /** The values of a record. */
  additionalProperties?: JsonSchema | boolean;
  prefixItems?: JsonSchema[];
  allOf?: JsonSchema[];
  anyOf?: JsonSchema[];
  oneOf?: JsonSchema[];
  /** Set by resolve for a `$ref` that points nowhere. */
  dangling?: boolean;
};

/** The endpoints whose response is an array of rows. */
const ARRAY_ENDPOINTS: readonly Endpoint[] = ["list", "search"];

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The OpenAPI path of an endpoint, with or without the trailing slash. */
function operationSchema(document: Record<string, unknown>, entry: ContractEntry): JsonSchema | undefined {
  const paths = isObject(document.paths) ? document.paths : {};
  const batch = entry.endpoint === "icon batch";
  const base = batch ? "/icons/batch" : entry.resource ? `/${entry.resource}` : `/${entry.endpoint}`;
  const candidates =
    entry.endpoint === "detail" ? [`${base}/{id}`] : entry.endpoint === "search" ? [`${base}/search`] : [`${base}/`, base];
  for (const candidate of candidates) {
    const methods = paths[candidate] as Partial<Record<"get" | "post", { responses?: Record<string, unknown> }>> | undefined;
    const operation = batch ? methods?.post : methods?.get;
    const ok = operation?.responses?.["200"] as { content?: Record<string, { schema?: JsonSchema }> } | undefined;
    const schema = ok?.content?.["application/json"]?.schema;
    if (schema) return schema;
  }
  return undefined;
}

function endpointName(entry: ContractEntry): string {
  if (entry.endpoint === "icon batch") return "/icons/batch";
  if (!entry.resource) return `/${entry.endpoint}`;
  if (entry.endpoint === "search") return `/${entry.resource}/search`;
  return entry.endpoint === "list" ? `/${entry.resource}` : `/${entry.resource}/{id}`;
}

class Walker {
  readonly problems: string[] = [];
  readonly #document: Record<string, unknown>;

  constructor(document: Record<string, unknown>) {
    this.#document = document;
  }

  /**
   * Follows `$ref` and merges `allOf`. A ref that points nowhere becomes
   * `{ dangling: true }`; a ref back into its own chain becomes `{}`.
   */
  resolve(schema: JsonSchema, seen: ReadonlySet<string> = new Set()): JsonSchema {
    if (schema.$ref) {
      if (seen.has(schema.$ref)) return {};
      const target = schema.$ref
        .replace(/^#\//, "")
        .split("/")
        .reduce<unknown>((node, key) => (isObject(node) ? node[key] : undefined), this.#document);
      if (!isObject(target)) return { dangling: true };
      return this.resolve(target as JsonSchema, new Set([...seen, schema.$ref]));
    }
    if (schema.allOf) {
      // Each part gets its own copy of `seen`, so siblings may share a ref.
      const parts = [...schema.allOf.map((part) => this.resolve(part, seen)), { ...schema, allOf: undefined }];
      const merged: JsonSchema = { properties: {} };
      for (const part of parts) {
        Object.assign(merged.properties!, part.properties ?? {});
        merged.type ??= part.type;
        merged.items ??= part.items;
        merged.prefixItems ??= part.prefixItems;
        merged.oneOf ??= part.oneOf;
        merged.anyOf ??= part.anyOf;
        if (part.nullable) merged.nullable = true;
        if (part.dangling) merged.dangling = true;
      }
      if (Object.keys(merged.properties!).length === 0) delete merged.properties;
      return merged;
    }
    return schema;
  }

  /** The schema allows null: `nullable`, a `null` type, or a union with a null branch. */
  acceptsNull(schema: JsonSchema): boolean {
    const resolved = this.resolve(schema);
    if (resolved.nullable || resolved.type === "null" || (Array.isArray(resolved.type) && resolved.type.includes("null"))) return true;
    return (resolved.oneOf ?? resolved.anyOf ?? []).some((branch) => this.acceptsNull(branch));
  }

  /** The branches of a union, without null; one branch for a plain schema. */
  branches(schema: JsonSchema): JsonSchema[] {
    const resolved = this.resolve(schema);
    const union = resolved.oneOf ?? resolved.anyOf;
    if (!union) return [resolved];
    return union.flatMap((branch) => this.branches(branch)).filter((b) => b.type !== "null");
  }

  compare(ours: JsonSchema, theirs: JsonSchema, path: string): void {
    if (this.acceptsNull(theirs) && !this.acceptsNull(ours) && this.branches(ours).some((b) => typeName(b))) {
      this.#problem(`${path}: the API may send null, the tool does not accept it`);
    }
    for (const ourBranch of this.branches(ours)) {
      const ourType = typeName(ourBranch);
      if (!ourType) continue;
      // Every row the API sends must have what the tool reads, so every branch of theirs is checked.
      const theirBranches = this.branches(theirs);
      const known = new Set(theirBranches.flatMap((b) => Object.keys(b.properties ?? {})));
      for (const theirBranch of theirBranches) this.#compareOne(ourBranch, ourType, theirBranch, path, known);
    }
  }

  /** @param known the fields of all branches of their union */
  #compareOne(
    ours: JsonSchema,
    ourType: string,
    theirs: JsonSchema,
    path: string,
    known: ReadonlySet<string>,
  ): void {
    if (theirs.dangling) {
      this.#problem(`${path}: the API schema is a $ref that does not resolve`);
      return;
    }
    const theirType = typeName(theirs);
    if (!theirType) {
      if (hasShape(ours)) this.#problem(`${path}: the API schema has no type to check against`);
      return;
    }
    if (!compatible(ourType, theirType)) {
      this.#problem(`${path}: the tool reads ${article(ourType)}, the API has ${article(theirType)}`);
      return;
    }
    if (ourType === "object" && ours.properties) {
      if (!theirs.properties) {
        this.#problem(`${path}: the API lists no fields to check against`);
        return;
      }
      for (const [key, ourField] of Object.entries(ours.properties)) {
        const theirField = theirs.properties[key];
        const fieldPath = path ? `${path}.${key}` : key;
        if (!theirField) {
          // An optional field, such as gearType, can be in some types of a union only.
          const optional = !ours.required?.includes(key) && known.has(key);
          if (!optional) this.#problem(`${fieldPath}: missing`);
        } else this.compare(ourField, theirField, fieldPath);
      }
    } else if (ourType === "object" && isTypedRecord(ours)) {
      if (!isTypedRecord(theirs)) this.#problem(`${path}{}: the API has no value schema to check against`);
      else this.compare(ours.additionalProperties, theirs.additionalProperties, `${path}{}`);
    } else if (ourType === "array") {
      const ourItems = ours.prefixItems ?? (Array.isArray(ours.items) ? ours.items : ours.items ? [ours.items] : []);
      const theirItems = (Array.isArray(theirs.items) ? theirs.items[0] : theirs.items) ?? theirs.prefixItems?.[0];
      if (!theirItems) {
        if (ourItems.length > 0) this.#problem(`${path}[]: the API has no item schema to check against`);
        return;
      }
      for (const item of ourItems) this.compare(item, theirItems, `${path}[]`);
    }
  }

  #problem(message: string): void {
    if (!this.problems.includes(message)) this.problems.push(message);
  }
}

function typeName(schema: JsonSchema): string | undefined {
  const type = Array.isArray(schema.type) ? schema.type.find((t) => t !== "null") : schema.type;
  if (type) return type;
  if (schema.properties) return "object";
  if (schema.items || schema.prefixItems) return "array";
  return undefined;
}

/** A record whose values have a schema; `{}` and `true` allow anything. */
function isTypedRecord(schema: JsonSchema): schema is JsonSchema & { additionalProperties: JsonSchema } {
  return isObject(schema.additionalProperties) && Object.keys(schema.additionalProperties).length > 0;
}

/** Our schema has fields or items to check. */
function hasShape(schema: JsonSchema): boolean {
  return Boolean(schema.properties || schema.items || schema.prefixItems);
}

function compatible(ours: string, theirs: string): boolean {
  if (ours === theirs) return true;
  return ours === "number" && theirs === "integer";
}

function article(type: string): string {
  return /^[aeiou]/.test(type) ? `an ${type}` : `a ${type}`;
}

/**
 * Compares the OpenAPI document with what the tool reads. Returns the fields
 * that the API does not have, has with another type, may send as null, or
 * describes too loosely to check. It does not report fields that the API
 * marks as optional: it does that for fields that every row has.
 */
export function checkContract(document: unknown, contract: readonly ContractEntry[] = CONTRACT): string[] {
  const problems: string[] = [];
  if (!isObject(document) || !isObject(document.paths)) {
    return ["the OpenAPI document has no paths"];
  }
  for (const entry of contract) {
    const name = endpointName(entry);
    const response = operationSchema(document, entry);
    if (!response) {
      problems.push(`${name}: no JSON response schema`);
      continue;
    }
    const ours = z.toJSONSchema(entry.schema, { io: "input", unrepresentable: "any" }) as JsonSchema;
    const walker = new Walker(document);
    if (ARRAY_ENDPOINTS.includes(entry.endpoint)) {
      const list = walker.resolve(response);
      const items = Array.isArray(list.items) ? list.items[0] : list.items;
      if (typeName(list) !== "array" || !items) {
        problems.push(`${name}: the tool reads an array, the API has ${article(typeName(list) ?? "unknown type")}`);
        continue;
      }
      walker.compare(ours, items, "");
    } else {
      walker.compare(ours, response, "");
    }
    problems.push(...walker.problems.map((p) => (p.startsWith(":") ? `${name}${p}` : `${name} ${p}`)));

    if (entry.searchField && !searchValues(document, entry.resource, entry.searchField).length) {
      problems.push(`/${entry.resource}/search: lists no values for ${entry.searchField}`);
    }
  }
  return problems;
}

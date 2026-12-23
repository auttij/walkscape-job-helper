// Based on walkscape-map, apps/server/src/contract/contract.test.ts (2026-12-23).
import { describe, expect, it } from "vitest";
import { checkContract } from "./contract.js";

// A made-up OpenAPI document with the structure of the tools API: schemas in
// components, referenced from the paths. Never copy the real document.
type Schema = Record<string, unknown>;
type Fields = Record<string, Schema>;

const str = { type: "string" };
const num = { type: "number" };
const nullable = (schema: Schema): Schema => ({ ...schema, nullable: true });
const arr = (items: Schema): Schema => ({ type: "array", items });
const obj = (properties: Fields): Schema => ({ type: "object", properties });
const record = { type: "object", additionalProperties: num };
const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });

const lootRows = nullable(
  arr(obj({ rowItemID: nullable(str), rowWeight: num, rowMinimumAmount: num, rowMaximumAmount: num })),
);

const jobOption = { item: obj({ id: nullable(str), quality: nullable(str), tag: nullable(str) }), quantity: num };

const makeFields = () => ({
  Job: {
    id: num,
    board: nullable(str),
    difficulty: nullable(str),
    bonus: { type: "boolean" },
    goals: arr(obj({ ...jobOption, alternatives: arr(obj(jobOption)) })),
  } as Fields,
  Named: { id: str, name: str } as Fields,
  Board: {
    faction: str,
    difficulties: arr(
      obj({
        id: nullable(str),
        requiredLevel: num,
        targetValue: num,
        guaranteedValue: num,
        bonusValue: num,
        jobsPerWeek: num,
        bonusJobsPerWeek: num,
        qualityChances: record,
      }),
    ),
    goals: arr(
      obj({
        item: str,
        value: { type: "integer" },
        difficulties: arr(nullable(str)),
        qualityValueMultipliers: nullable(record),
        fineChance: num,
        fineValueMultiplier: nullable(num),
      }),
    ),
  } as Fields,
  Recipe: { id: str, relatedSkills: arr(str), itemRewards: record } as Fields,
  Activity: {
    id: str,
    name: str,
    relatedSkillsList: arr(str),
    workRequired: nullable(num),
    tables: nullable(arr(ref("Roll"))),
  } as Fields,
  Roll: { rollAmount: num, tables: arr(str) } as Fields,
  LootTable: { id: str, noDropChance: num, tableRows: lootRows, subTables: nullable(arr(obj({ tableRows: lootRows }))) } as Fields,
  Faction: { id: str, name: str, smallIcon: str } as Fields,
  Reward: { id: str, faction: str, requiredReputation: num } as Fields,
  Material: { id: str, name: str, icon: str, type: str, quality: str, keywords: arr(str) } as Fields,
  Tool: { id: str, name: str, icon: str, type: str, quality: str, gearType: str } as Fields,
  Chest: { id: str, name: str, icon: str, type: str, quality: str, tables: arr(ref("Roll")) } as Fields,
});

type SchemaFields = ReturnType<typeof makeFields>;

const response = (schema: Schema) => ({ responses: { 200: { content: { "application/json": { schema } } } } });

const makeDocument = (change: (fields: SchemaFields) => void = () => {}) => {
  const fields = makeFields();
  change(fields);
  const search = (field: string, schema: Schema) => ({
    get: {
      parameters: [{ name: field, in: "query", schema: { type: "string", enum: ["made_up_a", "made_up_b"] } }],
      ...response(arr(schema)),
    },
  });
  const detailed = (resource: string, field: string, schema: Schema) => ({
    [`/${resource}/`]: { get: response(arr(ref("Named"))) },
    [`/${resource}/search`]: search(field, schema),
    [`/${resource}/{id}`]: { get: response(schema) },
  });
  const paths: Record<string, unknown> = {
    "/version/": { get: response(obj({ version: str, details: { type: "object" } })) },
    "/jobs/": { get: response(obj({ weekIndex: num, endsAt: str, jobs: arr(ref("Job")) })) },
    "/icons/batch": { post: response({ type: "object", additionalProperties: nullable(str) }) },
    ...detailed("job_boards", "faction", { allOf: [ref("Named"), ref("Board")] }),
    ...detailed("recipes", "relatedSkills", ref("Recipe")),
    ...detailed("activities", "relatedSkillsList", ref("Activity")),
    ...detailed("loot_tables", "category", ref("LootTable")),
    "/factions/": { get: response(arr(ref("Faction"))) },
    "/skills/": { get: response(arr(ref("Named"))) },
    "/rewards/search": search("type", ref("Reward")),
    "/items/search": search("type", { oneOf: [ref("Material"), ref("Tool"), ref("Chest")] }),
  };
  const schemas = Object.fromEntries(Object.entries(fields).map(([name, f]) => [name, obj(f)]));
  return { openapi: "3.0.0", paths, components: { schemas } };
};

describe("checkContract", () => {
  it("passes a document that has every field", () => {
    expect(checkContract(makeDocument())).toEqual([]);
  });

  it("reports a missing field by its path, in each response that has it", () => {
    const document = makeDocument(({ Board, Faction }) => {
      delete Board.faction;
      delete Faction.smallIcon;
    });
    expect(checkContract(document)).toEqual([
      "/job_boards/search faction: missing",
      "/job_boards/{id} faction: missing",
      "/factions smallIcon: missing",
    ]);
  });

  it("reports another type, also in a list or a record", () => {
    const document = makeDocument(({ Recipe, Reward }) => {
      Reward.requiredReputation = str;
      Recipe.relatedSkills = arr(num);
      Recipe.itemRewards = { type: "object", additionalProperties: str };
    });
    expect(checkContract(document)).toEqual([
      "/recipes/search relatedSkills[]: the tool reads a string, the API has a number",
      "/recipes/search itemRewards{}: the tool reads a number, the API has a string",
      "/recipes/{id} relatedSkills[]: the tool reads a string, the API has a number",
      "/recipes/{id} itemRewards{}: the tool reads a number, the API has a string",
      "/rewards/search requiredReputation: the tool reads a number, the API has a string",
    ]);
  });

  it("reports a missing field of the live jobs", () => {
    const document = makeDocument(({ Job }) => delete Job.bonus);
    expect(checkContract(document)).toEqual(["/jobs jobs[].bonus: missing"]);
  });

  it("reports a field that can be null, unless the tool accepts null", () => {
    const document = makeDocument(({ Faction, Material }) => {
      Faction.name = nullable(str);
      Material.quality = nullable(str);
    });
    expect(checkContract(document)).toEqual([
      "/factions name: the API may send null, the tool does not accept it",
    ]);
  });

  it("needs a required field in every type of a union", () => {
    const document = makeDocument(({ Tool }) => delete Tool.icon);
    expect(checkContract(document)).toEqual(["/items/search icon: missing"]);
  });

  it("needs an optional field in at least one type of a union", () => {
    const document = makeDocument(({ Tool }) => delete Tool.gearType);
    expect(checkContract(document)).toEqual(["/items/search gearType: missing"]);
  });

  it("reports a search field without values", () => {
    const document = makeDocument();
    const search = document.paths["/recipes/search"] as { get: { parameters: unknown[] } };
    search.get.parameters = [];
    expect(checkContract(document)).toEqual(["/recipes/search: lists no values for relatedSkills"]);
  });

  it("reports what it cannot check", () => {
    const document = makeDocument(({ Reward }) => {
      Reward.id = ref("Gone");
    });
    delete document.paths["/skills/"];
    document.paths["/icons/batch"] = { post: response({ type: "object" }) };
    expect(checkContract(document)).toEqual([
      "/icons/batch {}: the API has no value schema to check against",
      "/skills: no JSON response schema",
      "/rewards/search id: the API schema is a $ref that does not resolve",
    ]);
    expect(checkContract(null)).toEqual(["the OpenAPI document has no paths"]);
  });
});

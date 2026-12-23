import { describe, expect, it } from "vitest";
import { z } from "zod";
import { FakeGameDataSource, type FakeData } from "../testing/FakeGameDataSource.js";
import { ApiShapeError } from "./apiRows.js";
import { fetchDetailedRows, searchRows, searchValues } from "./fetchRows.js";

// Made-up data only: never copy game data into tests.
const schema = z.object({ id: z.string(), size: z.string() });
const boxes = [
  { id: "b1", size: "s", colours: ["red"] },
  { id: "b2", size: "m", colours: ["red", "blue"] },
  { id: "b3", size: "l", colours: ["blue"] },
];
const searchFields = { boxes: { size: ["s", "m", "l"], colours: ["red", "blue"] } };

describe("searchValues", () => {
  it("reads the values of the field", async () => {
    const document = await new FakeGameDataSource({ searchFields }).getOpenApiDocument();
    expect(searchValues(document, "boxes", "colours")).toEqual(["red", "blue"]);
  });

  it("skips parameters of another shape and those that are not in the query", () => {
    const parameters = [
      { $ref: "#/components/parameters/Page" },
      { name: "size", in: "header", schema: { enum: ["x"] } },
      { name: "size", in: "query", schema: { enum: ["s", "s", "", null] } },
      { name: "free", in: "query", schema: { type: "string" } },
    ];
    const document = { paths: { "/boxes/search": { get: { parameters } } } };
    expect(searchValues(document, "boxes", "size")).toEqual(["s"]);
    expect(searchValues(document, "boxes", "free")).toEqual([]);
  });

  it("gives nothing for an unknown resource or a document of another shape", () => {
    expect(searchValues({ paths: {} }, "boxes", "size")).toEqual([]);
    expect(searchValues("not a document", "boxes", "size")).toEqual([]);
  });
});

describe("fetchDetailedRows", () => {
  const fetchBoxes = async (data: Partial<FakeData>, field = "colours") => {
    const source = new FakeGameDataSource({ rows: { boxes }, searchFields, ...data });
    const document = await source.getOpenApiDocument();
    source.calls.length = 0;
    return { source, rows: await fetchDetailedRows(source, document, "boxes", field, schema) };
  };

  it("searches by the field that the caller names, and keeps the list order", async () => {
    const { source, rows } = await fetchBoxes({});
    expect(rows.map((row) => row.id)).toEqual(["b1", "b2", "b3"]);
    expect(source.calls.sort()).toEqual([
      "list boxes",
      "search boxes colours=blue",
      "search boxes colours=red",
    ]);
  });

  it("gets a listed row that no search returned by its id", async () => {
    const { source, rows } = await fetchBoxes({ hideFromSearch: { boxes: ["b2"] } });
    expect(rows.map((row) => row.id)).toEqual(["b1", "b2", "b3"]);
    expect(source.calls.filter((call) => call.startsWith("detail"))).toEqual(["detail boxes b2"]);
  });

  it("stops if the API lists no values, and does not get every row by id", async () => {
    await expect(fetchBoxes({}, "weight")).rejects.toThrow("lists no values for weight");
  });

  it("fails on a row of the wrong shape without printing values", async () => {
    const rows = { boxes: [{ id: "b1", size: 42, colours: ["red"] }] };
    const error = await fetchBoxes({ rows }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiShapeError);
    expect((error as Error).message).toContain("size");
    expect((error as Error).message).not.toContain("42");
  });
});

it("searchRows returns a row that two searches find only once", async () => {
  const source = new FakeGameDataSource({ rows: { boxes } });
  const rows = await searchRows(source, "boxes", "colours", ["red", "blue"], schema);
  expect(rows.map((row) => row.id)).toEqual(["b1", "b2", "b3"]);
});

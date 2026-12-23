import { describe, expect, it, vi } from "vitest";
import { createLogger } from "../logger.js";
import { ToolsApiError } from "./GameDataSource.js";
import { ToolsApiClient, type ToolsApiClientOptions } from "./ToolsApiClient.js";

// Made-up values only: never copy game data into tests.
const KEY = "test-key-7f3a-not-real";
const BASE = "https://tools.example.test";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function setup(responses: Array<Response | Error>, options: Partial<ToolsApiClientOptions> = {}) {
  const lines: string[] = [];
  const logger = createLogger("trace", { write: (line: string) => void lines.push(line) });
  const fetchMock = vi.fn<typeof fetch>(async () => {
    const next = responses.shift();
    if (!next) throw new Error("no more responses");
    if (next instanceof Error) throw next;
    return next;
  });
  const sleep = vi.fn(async () => undefined);
  const client = new ToolsApiClient({
    baseUrl: `${BASE}/`,
    apiKey: KEY,
    logger,
    fetch: fetchMock,
    sleep,
    random: () => 1,
    ...options,
  });
  const log = () => lines.map((line) => JSON.parse(line) as Record<string, unknown>);
  return { client, fetchMock, sleep, lines, log };
}

function headersOf(call: Parameters<typeof fetch>): Headers {
  return new Headers(call[1]?.headers);
}

describe("ToolsApiClient requests", () => {
  it("sends the key as a Bearer header and not in the URL", async () => {
    const { client, fetchMock } = setup([jsonResponse({ version: "abc12345", details: { api: "x" } })]);
    await expect(client.getVersion()).resolves.toEqual({ version: "abc12345", details: { api: "x" } });

    const call = fetchMock.mock.calls[0]!;
    expect(call[0]).toBe(`${BASE}/version`);
    expect(headersOf(call).get("authorization")).toBe(`Bearer ${KEY}`);
    expect(String(call[0])).not.toContain(KEY);
    expect(call[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("builds list and detail URLs", async () => {
    const { client, fetchMock } = setup([
      jsonResponse([{ id: "a" }]),
      jsonResponse({ id: "made up/id" }),
    ]);
    await expect(client.getList("loot_tables")).resolves.toEqual([{ id: "a" }]);
    await expect(client.getDetail("locations", "made up/id")).resolves.toEqual({ id: "made up/id" });

    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
      `${BASE}/loot_tables`,
      `${BASE}/locations/made%20up%2Fid`,
    ]);
  });

  it("gets the jobs of this week", async () => {
    const { client, fetchMock } = setup([jsonResponse({ weekIndex: 1, jobs: [] })]);
    await expect(client.getJobs()).resolves.toEqual({ weekIndex: 1, jobs: [] });
    expect(fetchMock.mock.calls[0]![0]).toBe(`${BASE}/jobs`);
  });

  it("gives null if the jobs are not available, and an error for other problems", async () => {
    const answer = (status: number) => setup([jsonResponse({}, status)], { retries: 0 }).client.getJobs();
    await expect(answer(503)).resolves.toBeNull();
    await expect(answer(500)).rejects.toMatchObject({ status: 500 });
    await expect(answer(404)).rejects.toMatchObject({ status: 404 });
  });

  it("asks for many icons in one POST", async () => {
    const paths = ["assets/icons/a.png", "assets/icons/b.png"];
    const { client, fetchMock } = setup([
      jsonResponse({ [paths[1]!]: "data:image/png;base64,BAU=", [paths[0]!]: "data:image/png;base64,AQID" }),
    ]);
    const icons = await client.getIcons(paths);
    expect([...icons]).toEqual([
      [paths[0], "data:image/png;base64,AQID"],
      [paths[1], "data:image/png;base64,BAU="],
    ]);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`${BASE}/icons/batch`);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ iconPaths: paths });
    expect(headersOf(fetchMock.mock.calls[0]!).get("content-type")).toBe("application/json");
    expect(headersOf(fetchMock.mock.calls[0]!).get("authorization")).toBe(`Bearer ${KEY}`);
  });

  it.each([[{}], [{ "a.png": null }], [{ "a.png": "not a data URI" }], [["a.png"]]])(
    "rejects an icon batch without the image: %j",
    async (body) => {
      const { client } = setup([jsonResponse(body)]);
      await expect(client.getIcons(["a.png"])).rejects.toMatchObject({ kind: "invalid-response" });
    },
  );

  it("rejects resources and paths that could change the URL", async () => {
    const { client, fetchMock } = setup([]);
    await expect(client.getList("../admin")).rejects.toMatchObject({ kind: "invalid-argument" });
    await expect(client.getList("Items")).rejects.toMatchObject({ kind: "invalid-argument" });
    await expect(client.getIcons(["assets/../../admin"])).rejects.toMatchObject({ kind: "invalid-argument" });
    await expect(client.getDetail("items", "..")).rejects.toMatchObject({ kind: "invalid-argument" });
    await expect(client.searchDetailed("items", "a&b", "x")).rejects.toMatchObject({ kind: "invalid-argument" });
    await expect(client.searchDetailed("items", "tier", "")).rejects.toMatchObject({ kind: "invalid-argument" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("searches with detailed rows and an encoded value, and reads the OpenAPI document", async () => {
    const { client, fetchMock } = setup([jsonResponse([{ id: "a" }]), jsonResponse({ openapi: "3.0.0" })]);
    await expect(client.searchDetailed("buildings", "type", "made up&x=1")).resolves.toEqual([{ id: "a" }]);
    await expect(client.getOpenApiDocument()).resolves.toEqual({ openapi: "3.0.0" });
    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
      `${BASE}/buildings/search?detailed=true&type=made+up%26x%3D1`,
      `${BASE}/docs/openapi.json`,
    ]);
  });

  it("fails on a version response with the wrong shape", async () => {
    const { client } = setup([jsonResponse({ version: "" })]);
    await expect(client.getVersion()).rejects.toMatchObject({ kind: "invalid-response", path: "/version" });
  });

  it("fails on invalid JSON without retrying", async () => {
    const { client, fetchMock } = setup([new Response("not json")]);
    await expect(client.getList("items")).rejects.toMatchObject({ kind: "invalid-response" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("ToolsApiClient retries", () => {
  it("retries 5xx with a doubling backoff, then succeeds", async () => {
    const { client, fetchMock, sleep } = setup([
      jsonResponse({}, 500),
      jsonResponse({}, 503),
      jsonResponse([]),
    ]);
    await expect(client.getList("items")).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls).toEqual([[500], [1000]]);
  });

  it("retries network errors and timeouts", async () => {
    const timeout = new DOMException("The operation timed out", "TimeoutError");
    const { client, fetchMock } = setup([new TypeError("fetch failed"), timeout, jsonResponse([])]);
    await expect(client.getList("items")).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("gives up after the last retry", async () => {
    const { client, fetchMock, log } = setup(
      [jsonResponse({}, 502), jsonResponse({}, 502), jsonResponse({}, 502)],
      { retries: 2 },
    );
    const error = await client.getList("items").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ToolsApiError);
    expect(error).toMatchObject({ kind: "http", status: 502, path: "/items" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(log().at(-1)).toMatchObject({ msg: "tools API call failed", status: 502, attempts: 3 });
  });

  it("reports a timeout after the last retry", async () => {
    const timeout = () => new DOMException("The operation timed out", "TimeoutError");
    const { client } = setup([timeout(), timeout()], { retries: 1 });
    await expect(client.getList("items")).rejects.toMatchObject({ kind: "timeout" });
  });

  it.each([400, 403, 404])("does not retry %i", async (status) => {
    const { client, fetchMock } = setup([jsonResponse({ error: "made up" }, status)]);
    await expect(client.getList("items")).rejects.toMatchObject({ kind: "http", status });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("logs 401 as a rejected key, with the status only", async () => {
    const { client, fetchMock, log } = setup([jsonResponse({ error: "Unauthorized access" }, 401)]);
    await expect(client.getVersion()).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const line = log().find((entry) => entry.status === 401);
    expect(line).toMatchObject({ level: 50, msg: "tools API rejected the API key (401)", path: "/version" });
    expect(JSON.stringify(log())).not.toContain("Unauthorized access");
  });

  it("logs 429 as a rate limit and does not retry", async () => {
    const { client, fetchMock, log } = setup([jsonResponse({ error: "Too many requests" }, 429)]);
    await expect(client.getList("items")).rejects.toMatchObject({ status: 429 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(log()).toContainEqual(expect.objectContaining({ msg: "tools API rate limit hit (429)", status: 429 }));
  });
});

describe("ToolsApiClient and the key", () => {
  it("never writes the key to the log or to error messages", async () => {
    const { client, lines } = setup(
      [
        new TypeError(`fetch failed for ${BASE} with Bearer ${KEY}`),
        jsonResponse({}, 500),
        jsonResponse({}, 401),
        jsonResponse({}, 429),
        jsonResponse({}, 500),
        jsonResponse({}, 500),
      ],
      { retries: 1 },
    );
    const errors = [
      await client.getList("items").catch((e: unknown) => e),
      await client.getVersion().catch((e: unknown) => e),
      await client.getList("items").catch((e: unknown) => e),
      await client.getList("items").catch((e: unknown) => e),
    ];
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join("\n")).not.toContain(KEY);
    for (const error of errors) {
      expect(error).toBeInstanceOf(ToolsApiError);
      expect(JSON.stringify({ ...(error as object), message: (error as Error).message })).not.toContain(KEY);
    }
  });

  it("removes a key that a caller logs by mistake", () => {
    const lines: string[] = [];
    const logger = createLogger("info", { write: (line: string) => void lines.push(line) });
    logger.info({ toolsApiKey: KEY, headers: { authorization: `Bearer ${KEY}` } }, "oops");
    expect(lines.join("\n")).not.toContain(KEY);
  });
});

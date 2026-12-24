import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { createLogger } from "./logger.js";
import { startService } from "./service.js";
import { createSource } from "./source/createSource.js";
import { makeRows, searchFields } from "./testing/apiRows.js";
import { FakeGameDataSource } from "./testing/FakeGameDataSource.js";

// Made-up values only.
const KEY = "test-key-7f3a-not-real";

/** A tools API over HTTP with made-up data. It refuses calls without the key. */
const startApi = async () => {
  const fake = new FakeGameDataSource({ version: "v1", rows: makeRows(), searchFields });
  const answer = async (url: URL, body: string): Promise<unknown> => {
    const [resource, id] = url.pathname.slice(1).split("/") as [string, string?];
    if (resource === "version") return fake.getVersion();
    if (resource === "docs") return fake.getOpenApiDocument();
    if (resource === "jobs") return { weekIndex: 1, endsAt: "2999-01-01T00:00:00Z", jobs: [] };
    if (resource === "icons") {
      return Object.fromEntries(await fake.getIcons((JSON.parse(body) as { iconPaths: string[] }).iconPaths));
    }
    if (id === "search") {
      const [field, value] = [...url.searchParams].find(([name]) => name !== "detailed")!;
      return fake.searchDetailed(resource, field, value);
    }
    return id ? fake.getDetail(resource, id) : fake.getList(resource);
  };
  const server = createServer(async (request, response) => {
    if (request.headers.authorization !== `Bearer ${KEY}`) return response.writeHead(401).end();
    let body = "";
    for await (const chunk of request) body += chunk;
    response.end(JSON.stringify(await answer(new URL(request.url!, "http://api"), body)));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
};

it("serves a page from the API, never the key, and the same page after a restart without the API", async () => {
  const dataDir = await mkdtemp(path.join(tmpdir(), "job-helper-"));
  const api = await startApi();
  const lines: string[] = [];
  const logger = createLogger("trace", { write: (line: string) => void lines.push(line) });
  const config = {
    toolsApiUrl: api.url,
    toolsApiKey: KEY,
    toolsApiRequestsPerMinute: 1000,
    logLevel: "trace" as const,
    dataDir,
    host: "127.0.0.1",
    port: 0,
    syncIntervalSeconds: 600,
  };
  const shell = "<script>__PAGE_DATA__</script>";
  try {
    const service = await startService(config, createSource(config, logger), shell, logger);
    await service.firstSync;
    const base = `http://127.0.0.1:${service.port}`;
    const response = await fetch(base);
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).toContain("Name of pebble");
    const health = await (await fetch(`${base}/health`)).text();
    expect(health).toContain('"dataVersion":"v1"');
    const seen = [page, health, JSON.stringify([...response.headers]), ...lines].join("\n");
    expect(seen).not.toContain(KEY);
    await service.stop();

    api.server.closeAllConnections();
    await new Promise((resolve) => api.server.close(resolve));
    const down = new FakeGameDataSource({});
    down.getVersion = () => Promise.reject(new Error("down"));
    const restarted = await startService(config, down, shell, logger);
    await restarted.firstSync;
    expect(await (await fetch(`http://127.0.0.1:${restarted.port}`)).text()).toBe(page);
    await restarted.stop();
  } finally {
    api.server.close();
    await rm(dataDir, { recursive: true });
  }
});

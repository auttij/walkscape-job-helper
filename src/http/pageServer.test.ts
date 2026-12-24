import { once } from "node:events";
import { request, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeServedPage, type ServedPage } from "../sync/servedPage.js";
import { createPageServer } from "./pageServer.js";

const HTML = "<p>Made-up page ✓</p>";

let page: ServedPage | null;
let server: Server;

beforeEach(async () => {
  page = makeServedPage(HTML, { version: "v1", builtAt: "2000-01-02T03:04:05.000Z" });
  server = createPageServer({ getPage: () => page, now: () => new Date("2000-01-02T03:05:06.900Z") });
  // Always 127.0.0.1: on all addresses, macOS can give a port that another program uses.
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
});
afterEach(() => void server.close());

/** Not fetch, which adds its own Accept-Encoding and unpacks the body. */
const call = (path: string, headers: Record<string, string> = {}, method = "GET") =>
  new Promise<{ status: number; headers: IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
    const { port } = server.address() as AddressInfo;
    request({ host: "127.0.0.1", port, path, headers, method, agent: false }, async (response) => {
      const chunks: Buffer[] = [];
      for await (const chunk of response) chunks.push(chunk as Buffer);
      resolve({ status: response.statusCode!, headers: response.headers, body: Buffer.concat(chunks) });
    })
      .on("error", reject)
      .end();
  });

describe("the page", () => {
  it("has an ETag and is checked on each load", async () => {
    const { status, headers, body } = await call("/?from=test");
    expect(status).toBe(200);
    expect(headers).toMatchObject({ "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" });
    expect(body.toString()).toBe(HTML);

    const etag = headers.etag!;
    for (const value of [etag, `W/${etag}`, `"other", ${etag}`, "*"]) {
      const same = await call("/", { "If-None-Match": value });
      expect(same.status).toBe(304);
      expect(same.body).toHaveLength(0);
      expect(same.headers).toMatchObject({ etag, "cache-control": "no-cache" });
    }

    page = makeServedPage("<p>New</p>", page!);
    const changed = await call("/", { "If-None-Match": etag });
    expect(changed.status).toBe(200);
    expect(changed.body.toString()).toBe("<p>New</p>");
  });

  it("is sent with gzip if the browser accepts it", async () => {
    const plain = await call("/");
    const zipped = await call("/", { "Accept-Encoding": "br, gzip;q=0.8" });
    expect(zipped.headers).toMatchObject({ "content-encoding": "gzip", vary: "Accept-Encoding" });
    expect(gunzipSync(zipped.body).toString()).toBe(HTML);
    expect(zipped.headers.etag).not.toBe(plain.headers.etag);
    for (const value of ["br", "gzip;q=0", "gzip; q=0.0"]) {
      expect((await call("/", { "Accept-Encoding": value })).headers["content-encoding"]).toBeUndefined();
    }
  });

  it("answers HEAD without a body", async () => {
    const { status, headers, body } = await call("/", {}, "HEAD");
    expect(status).toBe(200);
    expect(headers["content-length"]).toBe(String(Buffer.byteLength(HTML)));
    expect(body).toHaveLength(0);
  });

  it("is 503 until the first one is ready", async () => {
    page = null;
    const { status, headers } = await call("/");
    expect(status).toBe(503);
    expect(headers["cache-control"]).toBe("no-store");
  });
});

it("gives the data version and its age in /health, and 503 without a page", async () => {
  const health = async () => {
    const { status, body } = await call("/health");
    return { status, body: JSON.parse(body.toString()) as unknown };
  };
  expect(await health()).toEqual({ status: 200, body: { status: "ok", dataVersion: "v1", dataAge: 61 } });
  page = null;
  expect(await health()).toEqual({ status: 503, body: { status: "no-data", dataVersion: null, dataAge: null } });
});

it("has no other paths or methods", async () => {
  expect((await call("/served.json")).status).toBe(404);
  expect((await call("/../package.json")).status).toBe(404);
  expect(await call("/", {}, "POST")).toMatchObject({ status: 405, headers: { allow: "GET, HEAD" } });
});

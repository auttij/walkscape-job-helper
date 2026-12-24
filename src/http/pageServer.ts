import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { ServedPage } from "../sync/servedPage.js";

export interface PageServerOptions {
  /** The page to serve now. Null until the first one is ready. */
  getPage: () => ServedPage | null;
  now?: () => Date;
}

const acceptsGzip = (header: string | string[] | undefined): boolean =>
  String(header ?? "")
    .split(",")
    .some((part) => /^\s*gzip\s*(;\s*q=(?!0(\.0*)?\s*$).*)?$/i.test(part));

/** `If-None-Match` can hold a list, and a proxy can make an ETag weak (`W/`). */
const matchesEtag = (header: string | undefined, etag: string): boolean =>
  (header ?? "").split(",").some((part) => part.trim() === "*" || part.trim().replace(/^W\//, "") === etag);

const send = (response: ServerResponse, status: number, type: string, body: string | Buffer): void => {
  // Node leaves out the body of an answer to HEAD.
  response.writeHead(status, { "Content-Type": type, "Content-Length": Buffer.byteLength(body) }).end(body);
};

const sendText = (response: ServerResponse, status: number, text: string): void => {
  response.setHeader("Cache-Control", "no-store");
  send(response, status, "text/plain; charset=utf-8", `${text}\n`);
};

const sendPage = (request: IncomingMessage, response: ServerResponse, page: ServedPage): void => {
  const gzip = acceptsGzip(request.headers["accept-encoding"]);
  const etag = gzip ? `"${page.hash}-gzip"` : `"${page.hash}"`;
  // The browser keeps the page, but asks each time if it is still the same.
  response.setHeader("Cache-Control", "no-cache");
  response.setHeader("ETag", etag);
  response.setHeader("Vary", "Accept-Encoding");
  if (matchesEtag(request.headers["if-none-match"], etag)) {
    response.writeHead(304).end();
    return;
  }
  if (gzip) response.setHeader("Content-Encoding", "gzip");
  send(response, 200, "text/html; charset=utf-8", gzip ? page.gzip : page.html);
};

const sendHealth = (response: ServerResponse, page: ServedPage | null, now: Date): void => {
  const health = page
    ? {
      status: "ok",
      dataVersion: page.version,
      /** Seconds since the last full build. */
      dataAge: Math.max(0, Math.floor((now.getTime() - Date.parse(page.builtAt)) / 1000)),
    }
    : { status: "no-data", dataVersion: null, dataAge: null };
  response.setHeader("Cache-Control", "no-store");
  send(response, page ? 200 : 503, "application/json; charset=utf-8", JSON.stringify(health));
};

/** Serves the page at `/`, and `/health`. It never calls the tools API. */
export const createPageServer = ({ getPage, now = () => new Date() }: PageServerOptions): Server =>
  createServer((request, response) => {
    const path = (request.url ?? "/").split("?", 1)[0];
    if (path !== "/" && path !== "/health") return sendText(response, 404, "Not found");
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.setHeader("Allow", "GET, HEAD");
      return sendText(response, 405, "Method not allowed");
    }
    const page = getPage();
    if (path === "/health") return sendHealth(response, page, now());
    if (!page) {
      response.setHeader("Retry-After", "60");
      return sendText(response, 503, "The page is not ready yet. Try again in a minute.");
    }
    sendPage(request, response, page);
  });

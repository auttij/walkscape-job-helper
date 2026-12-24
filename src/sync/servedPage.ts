import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import type { PageData } from "../data/pageData.js";

/** A page in memory, ready to send. */
export interface ServedPage {
  html: Buffer;
  gzip: Buffer;
  /** Hash of the page. */
  hash: string;
  /** Version of the game data. */
  version: string;
  /** ISO 8601. */
  builtAt: string;
}

export const makeServedPage = (text: string, { version, builtAt }: Pick<PageData, "version" | "builtAt">): ServedPage => {
  const html = Buffer.from(text);
  const hash = createHash("sha256").update(html).digest("hex").slice(0, 32);
  return { html, gzip: gzipSync(html), hash, version, builtAt };
};

// Part of npm run build.
//
// Bundles src/page/ into dist/page/shell.html: the page with its styles and
// code inside, but without data. It has no game data.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { build } from "esbuild";

const PAGE = "src/page";
const OUT = "dist/page";

const bundle = async (file: string): Promise<string> => {
  const { outputFiles } = await build({
    entryPoints: [`${PAGE}/${file}`],
    bundle: true,
    minify: true,
    write: false,
    platform: "browser",
    format: "iife",
    target: "es2022",
    charset: "utf8",
    loader: { ".woff2": "dataurl" },
    legalComments: "none",
  });
  return outputFiles[0]!.text.trim();
};

const hash = (text: string): string => `'sha256-${createHash("sha256").update(text).digest("base64")}'`;

const [html, script, style] = await Promise.all([
  readFile(`${PAGE}/index.html`, "utf8"),
  bundle("main.ts"),
  bundle("style.css"),
]);

// The browser runs only this code, and blocks all network calls.
const policy = [
  "default-src 'none'",
  "img-src data:",
  "font-src data:",
  `style-src ${hash(style)}`,
  `script-src ${hash(script)}`,
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

const parts: Record<string, string> = {
  __PAGE_POLICY__: policy,
  __PAGE_STYLE__: style,
  __PAGE_SCRIPT__: script,
};
const shell = html.replace(/__PAGE_(POLICY|STYLE|SCRIPT)__/g, (name) => parts[name]!);

await mkdir(OUT, { recursive: true });
await writeFile(`${OUT}/shell.html`, shell);

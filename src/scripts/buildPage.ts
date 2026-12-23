// npm run build:page [-- <data file> <page file>]
//
// Puts the data from npm run build:data into the page, by default from
// out/data.json to out/job-helper.html. It does not use the tools API. The
// page holds game data and icons: never commit it.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PageData } from "../data/pageData.js";
import { renderPage } from "../data/renderPage.js";

const dataFile = path.resolve(process.argv[2] ?? "out/data.json");
const pageFile = path.resolve(process.argv[3] ?? "out/job-helper.html");

const readData = async (): Promise<PageData> => {
  let text: string;
  try {
    text = await readFile(dataFile, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    console.error(`There is no data in ${dataFile}. Run npm run build:data first.`);
    process.exit(1);
  }
  return JSON.parse(text) as PageData;
};

const data = await readData();
const shell = await readFile(new URL("../page/shell.html", import.meta.url), "utf8");

// Written next to the target and renamed, so that a crash leaves no half file.
await mkdir(path.dirname(pageFile), { recursive: true });
await writeFile(`${pageFile}.tmp`, renderPage(shell, data));
await rename(`${pageFile}.tmp`, pageFile);
console.log(`Page written to ${pageFile} (game data version ${data.version}).`);

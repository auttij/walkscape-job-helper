// npm run build:data [-- [--strict] <file>]
//
// Reads the tools API and writes the data of the page, by default to
// out/data.json. Settings come from env or .env, see .env_template. The file
// holds game data: never commit it.
//
// It also compares the calculated amounts with this week's live jobs. With
// --strict, a job that differs stops the command and no file is written.
import path from "node:path";
import { parseArgs } from "node:util";
import { ConfigError, loadConfig, type Config } from "../config.js";
import { ApiShapeError } from "../data/apiRows.js";
import { buildPageData, DataBuildError } from "../data/buildPageData.js";
import { createLogger } from "../logger.js";
import { ToolsApiError } from "../source/GameDataSource.js";
import { createSource } from "../source/createSource.js";
import { writeFileAtomic } from "../writeFileAtomic.js";

/** With --strict: live jobs differ from the calculated amounts. */
class JobMismatchError extends Error {}

const build = async (config: Config, file: string, strict: boolean): Promise<void> => {
  const logger = createLogger(config.logLevel);
  const data = await buildPageData(createSource(config, logger), logger);
  if (strict && data.jobCheck?.mismatches) {
    throw new JobMismatchError(`Live jobs that differ: ${data.jobCheck.mismatches}. No file is written (--strict).`);
  }

  await writeFileAtomic(file, JSON.stringify(data));
  logger.info({ version: data.version, boards: data.boards.length, items: data.items.length, file }, "data written");
};

try {
  const { values, positionals } = parseArgs({
    options: { strict: { type: "boolean", default: false } },
    allowPositionals: true,
  });
  await build(loadConfig(process.env), path.resolve(positionals[0] ?? "out/data.json"), values.strict);
} catch (error) {
  // These errors say enough without a stack, and never hold the key.
  const known = [ConfigError, DataBuildError, ApiShapeError, ToolsApiError, JobMismatchError].some((type) => error instanceof type);
  console.error(known ? (error as Error).message : error);
  // Exit now: calls that wait in the queue would still be sent.
  process.exit(1);
}

// npm run serve
//
// Serves the page and keeps it up to date with the tools API. Settings come
// from env or .env, see .env_template. DATA_DIR holds game data: never commit it.
import { readFile } from "node:fs/promises";
import { ConfigError, loadServerConfig, type ServerConfig } from "../config.js";
import { createLogger } from "../logger.js";
import { startService } from "../service.js";
import { createSource } from "../source/createSource.js";

const STOP_TIMEOUT_MS = 5_000;

const readConfig = (): ServerConfig => {
  try {
    return loadServerConfig(process.env);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    console.error(error.message);
    process.exit(1);
  }
};

const config = readConfig();
const logger = createLogger(config.logLevel);
const shell = await readFile(new URL("../page/shell.html", import.meta.url), "utf8");
const service = await startService(config, createSource(config, logger), shell, logger);

const stop = async (signal: string): Promise<void> => {
  logger.info({ signal }, "stopping");
  // An open download must not hold the process.
  setTimeout(() => process.exit(1), STOP_TIMEOUT_MS).unref();
  await service.stop();
  // Exit now: a sync can still be running. It is safe to stop it, because the page is swapped with a rename.
  process.exit(0);
};
process.once("SIGTERM", (signal) => void stop(signal));
process.once("SIGINT", (signal) => void stop(signal));

import type { Logger } from "pino";
import type { Config } from "../config.js";
import type { GameDataSource } from "./GameDataSource.js";
import { PacedGameDataSource } from "./PacedGameDataSource.js";
import { ToolsApiClient } from "./ToolsApiClient.js";

const CONCURRENCY = 4;

/** The tools API of the config, within the rate limit of its key. */
export const createSource = (config: Config, logger: Logger): GameDataSource =>
  new PacedGameDataSource(
    new ToolsApiClient({ baseUrl: config.toolsApiUrl, apiKey: config.toolsApiKey, logger }),
    { concurrency: CONCURRENCY, requestsPerMinute: config.toolsApiRequestsPerMinute },
  );

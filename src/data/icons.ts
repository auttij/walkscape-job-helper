import type { Logger } from "pino";
import type { GameDataSource } from "../source/GameDataSource.js";

/** The API sends this icon in place of one that it does not have. */
export const FALLBACK_ICON = "assets/icons/locations/unknown_1.png";

/** Icons per call, about 200 KB. */
const BATCH_SIZE = 50;

/** Icon path to data URI. Logs a warning for icons that the API does not have. */
export const fetchIcons = async (
  source: GameDataSource,
  paths: readonly string[],
  logger: Logger,
): Promise<Map<string, string>> => {
  const wanted = [...new Set([...paths, FALLBACK_ICON])];
  const batches: string[][] = [];
  for (let start = 0; start < wanted.length; start += BATCH_SIZE) {
    batches.push(wanted.slice(start, start + BATCH_SIZE));
  }
  const results = await Promise.all(batches.map((batch) => source.getIcons(batch)));
  const icons = new Map(results.flatMap((result) => [...result]));

  const fallback = icons.get(FALLBACK_ICON);
  const missing = wanted.filter((path) => path !== FALLBACK_ICON && icons.get(path) === fallback);
  if (missing.length) {
    logger.warn({ icons: missing }, "the tools API does not have these icons and sent its fallback icon");
  }
  return icons;
};

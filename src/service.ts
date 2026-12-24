import { once } from "node:events";
import type { AddressInfo } from "node:net";
import path from "node:path";
import type { Logger } from "pino";
import type { ServerConfig } from "./config.js";
import { createPageServer } from "./http/pageServer.js";
import type { GameDataSource } from "./source/GameDataSource.js";
import { PageSync } from "./sync/PageSync.js";
import { SyncScheduler } from "./sync/SyncScheduler.js";

export interface Service {
  /** Port of the server. */
  port: number;
  /** Resolves when the first sync ends, also if it fails. */
  firstSync: Promise<void>;
  /** Does not wait for a sync that is running. */
  stop(): Promise<void>;
}

/**
 * Serves the saved page, if there is one, and starts the sync.
 * @param shell the page without data, `dist/page/shell.html`
 */
export const startService = async (
  config: Pick<ServerConfig, "dataDir" | "host" | "port" | "syncIntervalSeconds">,
  source: GameDataSource,
  shell: string,
  logger: Logger,
): Promise<Service> => {
  const pageSync = new PageSync({ source, shell, file: path.join(config.dataDir, "served.json"), logger });
  await pageSync.load();

  const server = createPageServer({ getPage: () => pageSync.page });
  server.listen(config.port, config.host);
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  logger.info({ host: config.host, port }, "listening");

  const scheduler = new SyncScheduler({
    sync: () => pageSync.sync(),
    intervalMs: config.syncIntervalSeconds * 1000,
    logger,
  });
  return {
    port,
    firstSync: scheduler.start(),
    async stop() {
      scheduler.stop();
      const closed = once(server, "close");
      server.close();
      await closed;
    },
  };
};

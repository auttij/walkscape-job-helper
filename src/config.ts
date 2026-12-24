import { z } from "zod";

const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;

const required = (name: string) =>
  z.string({ error: `${name} is missing` }).trim().min(1, `${name} is missing`);

const contractCheckEnvSchema = z.object({
  TOOLS_API_URL: required("TOOLS_API_URL").pipe(
    z.url({ protocol: /^https?$/, error: "TOOLS_API_URL must be an http or https URL" }),
  ),
  TOOLS_API_KEY: z.string().trim().min(1).optional(),
});

const envSchema = contractCheckEnvSchema.extend({
  TOOLS_API_KEY: required("TOOLS_API_KEY"),
  TOOLS_API_REQUESTS_PER_MINUTE: z.coerce
    .number({ error: "TOOLS_API_REQUESTS_PER_MINUTE must be a number" })
    .int("TOOLS_API_REQUESTS_PER_MINUTE must be a whole number")
    .min(1, "TOOLS_API_REQUESTS_PER_MINUTE must be at least 1")
    .default(100),
  LOG_LEVEL: z
    .enum(LOG_LEVELS, { error: `LOG_LEVEL must be one of ${LOG_LEVELS.join(", ")}` })
    .default("info"),
});

const serverEnvSchema = envSchema.extend({
  DATA_DIR: z.string().trim().min(1).default("data"),
  HOST: z.string().trim().min(1).default("127.0.0.1"),
  PORT: z.coerce
    .number({ error: "PORT must be a number" })
    .int("PORT must be a whole number")
    .min(1, "PORT must be 1 to 65535")
    .max(65535, "PORT must be 1 to 65535")
    .default(8080),
  SYNC_INTERVAL_SECONDS: z.coerce
    .number({ error: "SYNC_INTERVAL_SECONDS must be a number" })
    .int("SYNC_INTERVAL_SECONDS must be a whole number")
    .min(10, "SYNC_INTERVAL_SECONDS must be 10 to 86400")
    .max(86400, "SYNC_INTERVAL_SECONDS must be 10 to 86400")
    .default(600),
});

export interface ContractCheckConfig {
  /** Without a trailing slash. */
  toolsApiUrl: string;
  /** Optional: the OpenAPI document needs no key. Never log it. */
  toolsApiKey?: string;
}

export interface Config extends ContractCheckConfig {
  /** Only ToolsApiClient reads this. Never log it. */
  toolsApiKey: string;
  /** Calls per minute of a build. Keep it under the key's rate limit. */
  toolsApiRequestsPerMinute: number;
  logLevel: (typeof LOG_LEVELS)[number];
}

export interface ServerConfig extends Config {
  /** Folder of the saved page. */
  dataDir: string;
  host: string;
  port: number;
  syncIntervalSeconds: number;
}

type Env = Record<string, string | undefined>;

export class ConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid configuration:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    this.name = "ConfigError";
  }
}

const parseEnv = <T>(schema: z.ZodType<T>, env: Env): T => {
  // Empty strings count as missing, so a blank line in .env does not pass.
  const filled = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ""));
  const result = schema.safeParse(filled);
  // Messages only: zod's issue objects can hold the input value.
  if (!result.success) throw new ConfigError(result.error.issues.map((issue) => issue.message));
  return result.data;
};

const withoutSlash = (url: string): string => url.replace(/\/+$/, "");

const toConfig = (e: z.infer<typeof envSchema>): Config => ({
  toolsApiUrl: withoutSlash(e.TOOLS_API_URL),
  toolsApiKey: e.TOOLS_API_KEY,
  toolsApiRequestsPerMinute: e.TOOLS_API_REQUESTS_PER_MINUTE,
  logLevel: e.LOG_LEVEL,
});

/** What a build needs. Throws a ConfigError that names every bad variable. */
export const loadConfig = (env: Env): Config => toConfig(parseEnv(envSchema, env));

/** What `npm run serve` needs. Throws a ConfigError like loadConfig. */
export const loadServerConfig = (env: Env): ServerConfig => {
  const e = parseEnv(serverEnvSchema, env);
  return {
    ...toConfig(e),
    dataDir: e.DATA_DIR,
    host: e.HOST,
    port: e.PORT,
    syncIntervalSeconds: e.SYNC_INTERVAL_SECONDS,
  };
};

/** What `npm run contract:check` needs. Throws a ConfigError like loadConfig. */
export const loadContractCheckConfig = (env: Env): ContractCheckConfig => {
  const e = parseEnv(contractCheckEnvSchema, env);
  return { toolsApiUrl: withoutSlash(e.TOOLS_API_URL), toolsApiKey: e.TOOLS_API_KEY };
};

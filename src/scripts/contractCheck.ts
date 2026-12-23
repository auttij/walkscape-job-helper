// npm run contract:check
//
// Copied from walkscape-map, apps/server/src/scripts/contractCheck.ts
// (2026-12-23).
//
// Downloads the tools API's OpenAPI document and checks that every field the
// data builder reads is there with the type it expects. Prints field paths
// and type names only: the document holds examples and search values that
// are game data. Exits 1 when a field is missing or has another type.
//
// Reads TOOLS_API_URL from env or .env. The document needs no key;
// TOOLS_API_KEY is sent as a Bearer header only if it is set.
import { ConfigError, loadContractCheckConfig, type ContractCheckConfig } from "../config.js";
import { checkContract, CONTRACT } from "../contract/contract.js";

const TIMEOUT_MS = 30_000;

let config: ContractCheckConfig;
try {
  config = loadContractCheckConfig(process.env);
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(error.message);
    process.exit(1);
  }
  throw error;
}

async function download(): Promise<unknown> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (config.toolsApiKey) headers.Authorization = `Bearer ${config.toolsApiKey}`;
  let response: Response;
  try {
    response = await fetch(`${config.toolsApiUrl}/docs/openapi.json`, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    // The cause is not printed: it may hold the request headers.
    throw new Error("could not reach the tools API");
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error(`the tools API answered ${response.status} for /docs/openapi.json`);
  }
  try {
    return await response.json();
  } catch {
    throw new Error("/docs/openapi.json is not valid JSON");
  }
}

let document: unknown;
try {
  document = await download();
} catch (error) {
  console.error(`contract check failed: ${(error as Error).message}`);
  process.exit(1);
}

const problems = checkContract(document);
if (problems.length > 0) {
  console.error(`The tools API does not match what the tool reads (${problems.length}):`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exitCode = 1;
} else {
  console.log(`Contract OK: ${CONTRACT.length} responses checked.`);
}

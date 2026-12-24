import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig, loadContractCheckConfig, loadServerConfig } from "./config.js";

// Made-up values only.
const valid = { TOOLS_API_URL: "https://tools.example.test/", TOOLS_API_KEY: "test-key-not-real" };

const problems = (env: Record<string, string | undefined>): string[] => {
  try {
    loadConfig(env);
  } catch (error) {
    if (error instanceof ConfigError) return error.problems;
    throw error;
  }
  throw new Error("loadConfig did not throw");
};

describe("loadConfig", () => {
  it("reads a valid env and fills the defaults", () => {
    expect(loadConfig(valid)).toEqual({
      toolsApiUrl: "https://tools.example.test",
      toolsApiKey: "test-key-not-real",
      toolsApiRequestsPerMinute: 100,
      logLevel: "info",
    });
  });

  it("names every bad variable", () => {
    expect(problems({ TOOLS_API_KEY: " ", TOOLS_API_REQUESTS_PER_MINUTE: "0" })).toEqual([
      "TOOLS_API_URL is missing",
      "TOOLS_API_KEY is missing",
      "TOOLS_API_REQUESTS_PER_MINUTE must be at least 1",
    ]);
  });

  it("treats an empty value as missing", () => {
    expect(loadConfig({ ...valid, TOOLS_API_REQUESTS_PER_MINUTE: "" }).toolsApiRequestsPerMinute).toBe(100);
    expect(problems({ ...valid, TOOLS_API_KEY: "" })).toEqual(["TOOLS_API_KEY is missing"]);
  });

  it("does not put a bad value in the message", () => {
    expect(problems({ ...valid, TOOLS_API_URL: "secret-by-mistake" })).toEqual([
      "TOOLS_API_URL must be an http or https URL",
    ]);
  });
});

describe("loadServerConfig", () => {
  it("fills the defaults", () => {
    expect(loadServerConfig(valid)).toEqual({
      ...loadConfig(valid),
      dataDir: "data",
      host: "127.0.0.1",
      port: 8080,
      syncIntervalSeconds: 600,
    });
  });

  it("names every bad variable", () => {
    const bad = () => loadServerConfig({ ...valid, TOOLS_API_KEY: "", PORT: "70000", SYNC_INTERVAL_SECONDS: "1" });
    expect(bad).toThrow(/TOOLS_API_KEY is missing[^]*PORT must be 1 to 65535[^]*SYNC_INTERVAL_SECONDS must be 10 to 86400/);
  });
});

it("needs no key for the contract check", () => {
  expect(loadContractCheckConfig({ ...valid, TOOLS_API_KEY: "" })).toEqual({
    toolsApiUrl: "https://tools.example.test",
    toolsApiKey: undefined,
  });
});

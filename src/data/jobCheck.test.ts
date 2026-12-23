import { describe, expect, it } from "vitest";
import { createLogger } from "../logger.js";
import { FakeGameDataSource } from "../testing/FakeGameDataSource.js";
import { makePageData } from "../testing/pageData.js";
import { readLiveJobs } from "./jobCheck.js";

// All items, boards and values are made up.
const { items } = makePageData();

const job = (id: number, item: string, quantity: number) => ({
  id,
  board: "crater",
  difficulty: "easy",
  bonus: false,
  goals: [{ item: { id: item, quality: "common", tag: "none" }, quantity, alternatives: [] }],
});

const endsAt = "2000-01-03T00:00:00.000Z";

const check = async (jobs?: unknown) => {
  const lines: string[] = [];
  const logger = createLogger("info", { write: (line: string) => void lines.push(line) });
  const source = new FakeGameDataSource({ jobs });
  const result = await readLiveJobs(source, items, logger, new Date("2000-01-02T03:04:05Z"));
  return { result, lines };
};

const checkedAt = "2000-01-02T03:04:05.000Z";

describe("readLiveJobs", () => {
  it("counts the jobs that match", async () => {
    const { result, lines } = await check({ weekIndex: 9, endsAt, jobs: [job(1, "pebble", 10), job(2, "pebble", 10)] });
    expect(result.jobCheck).toEqual({ week: 9, matches: 2, mismatches: 0, checkedAt });
    expect(JSON.parse(lines[0]!)).toMatchObject({ level: 30, week: 9, matches: 2, mismatches: 0 });
  });

  it("warns about a job with another amount, by its id only", async () => {
    const { result, lines } = await check({ weekIndex: 9, endsAt, jobs: [job(1, "pebble", 10), job(2, "pebble", 9876)] });
    expect(result.jobCheck).toEqual({ week: 9, matches: 1, mismatches: 1, checkedAt });
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]!)).toMatchObject({ level: 40, week: 9, matches: 1, mismatches: 1, jobIds: [2] });
    expect(lines[0]).not.toMatch(/pebble|9876/);
  });

  it("gives the real jobs, and names those that it leaves out", async () => {
    const { result, lines } = await check({
      weekIndex: 9,
      endsAt: "2000-01-03T02:00:00+02:00",
      jobs: [job(1, "pebble", 987654321), job(2, "unknown_thing", 1)],
    });
    expect(result.week).toMatchObject({ endsAt, offers: [{ item: "pebble", board: "crater", amount: 987654321 }] });
    expect(JSON.parse(lines[1]!)).toMatchObject({ level: 40, week: 9, jobIds: [2] });
    expect(lines.join()).not.toMatch(/pebble|unknown_thing|987654321/);
  });

  it.each([
    ["the jobs are not available", undefined],
    ["the week has no jobs", { weekIndex: 9, endsAt, jobs: [] }],
  ])("is not done if %s", async (_, jobs) => {
    const { result, lines } = await check(jobs);
    expect(result).toEqual({ jobCheck: null, week: null });
    expect(JSON.parse(lines[0]!)).toMatchObject({ level: 40, msg: "there are no live jobs, the amounts are not checked" });
  });

  it("is not done if the week has ended", async () => {
    const old = { weekIndex: 8, endsAt: "2000-01-02T00:00:00.000Z", jobs: [job(1, "pebble", 10)] };
    const { result, lines } = await check(old);
    expect(result).toEqual({ jobCheck: null, week: null });
    expect(JSON.parse(lines[0]!)).toMatchObject({ level: 40, week: 8 });
  });

  it("stops if the response has another shape", async () => {
    await expect(check({ weekIndex: 9, endsAt, jobs: [{ id: 1 }] })).rejects.toThrow("tools API /jobs has an unexpected shape");
  });
});

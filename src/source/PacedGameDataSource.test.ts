import { describe, expect, it } from "vitest";
import { FakeGameDataSource } from "../testing/FakeGameDataSource.js";
import type { GameDataSource } from "./GameDataSource.js";
import { PacedGameDataSource } from "./PacedGameDataSource.js";

// Made-up data only: never copy game data into tests.
const rows = { things: [{ id: "a" }, { id: "b" }, { id: "c" }] };

function clock() {
  let now = 1_000_000;
  const sleeps: number[] = [];
  return {
    now: () => now,
    sleep: async (ms: number) => {
      sleeps.push(ms);
      now += ms;
    },
    sleeps,
  };
}

describe("PacedGameDataSource", () => {
  it("never runs more calls at once than the concurrency", async () => {
    let active = 0;
    let peak = 0;
    const slow: GameDataSource = Object.assign(new FakeGameDataSource({ rows }), {
      async getDetail(_resource: string, id: string) {
        active++;
        peak = Math.max(peak, active);
        await new Promise((resolve) => setTimeout(resolve, 5));
        active--;
        return { id };
      },
    });
    const paced = new PacedGameDataSource(slow, { concurrency: 2, requestsPerMinute: 1000 });
    const ids = ["a", "b", "c", "d", "e", "f"];
    await expect(Promise.all(ids.map((id) => paced.getDetail("things", id)))).resolves.toHaveLength(6);
    expect(peak).toBe(2);
  });

  it("waits for the window when the per-minute budget is used up", async () => {
    const c = clock();
    const fake = new FakeGameDataSource({ rows });
    const paced = new PacedGameDataSource(fake, { concurrency: 1, requestsPerMinute: 2, now: c.now, sleep: c.sleep });
    await paced.getList("things");
    await paced.getDetail("things", "a");
    expect(c.sleeps).toEqual([]);
    await paced.getDetail("things", "b");
    expect(c.sleeps).toEqual([60_000]);
    expect(fake.calls).toEqual(["list things", "detail things a", "detail things b"]);
  });

  it("frees the slot when a call fails", async () => {
    const paced = new PacedGameDataSource(new FakeGameDataSource({ rows }), { concurrency: 1, requestsPerMinute: 10 });
    await expect(paced.getDetail("things", "missing")).rejects.toMatchObject({ status: 404 });
    await expect(paced.getDetail("things", "a")).resolves.toEqual({ id: "a" });
  });

  it("rejects a zero limit", () => {
    const fake = new FakeGameDataSource({ rows });
    expect(() => new PacedGameDataSource(fake, { concurrency: 0, requestsPerMinute: 10 })).toThrow(RangeError);
    expect(() => new PacedGameDataSource(fake, { concurrency: 1, requestsPerMinute: 0 })).toThrow(RangeError);
  });
});

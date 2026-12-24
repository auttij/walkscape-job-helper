import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLogger } from "../logger.js";
import { nextDelayMs, SyncScheduler } from "./SyncScheduler.js";

const MINUTE = 60_000;

describe("nextDelayMs", () => {
  it.each([
    [0, 10],
    [1, 10],
    [2, 20],
    [3, 40],
    [4, 60],
    [2000, 60],
  ])("after %i failures waits %i minutes", (failures, minutes) => {
    expect(nextDelayMs(10 * MINUTE, failures)).toBe(minutes * MINUTE);
  });

  it("is never shorter than the interval", () => {
    expect(nextDelayMs(120 * MINUTE, 5)).toBe(120 * MINUTE);
  });
});

describe("SyncScheduler", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const make = (sync: () => Promise<unknown>) =>
    new SyncScheduler({ sync, intervalMs: 10 * MINUTE, logger: createLogger("silent") });

  it("runs at the start and after each interval, and waits longer after failures", async () => {
    const sync = vi.fn<() => Promise<void>>().mockResolvedValue();
    const scheduler = make(sync);
    await scheduler.start();
    expect(sync).toHaveBeenCalledTimes(1);

    sync.mockRejectedValue(new Error("down"));
    await vi.advanceTimersByTimeAsync(10 * MINUTE);
    await vi.advanceTimersByTimeAsync(10 * MINUTE);
    expect(sync).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(20 * MINUTE - 1);
    expect(sync).toHaveBeenCalledTimes(3);

    sync.mockResolvedValue();
    await vi.advanceTimersByTimeAsync(1);
    expect(sync).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(10 * MINUTE);
    expect(sync).toHaveBeenCalledTimes(5);
    scheduler.stop();
  });

  it("does not run again after a stop, also if a sync was running", async () => {
    let finish = () => {};
    const sync = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const scheduler = make(sync);
    const first = scheduler.start();
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    scheduler.stop();
    finish();
    await first;
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(sync).toHaveBeenCalledTimes(1);
  });
});

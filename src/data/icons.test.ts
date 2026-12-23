import { expect, it } from "vitest";
import { createLogger } from "../logger.js";
import { FakeGameDataSource } from "../testing/FakeGameDataSource.js";
import { fetchIcons } from "./icons.js";

it("splits a long list of icons into calls of 50", async () => {
  const source = new FakeGameDataSource({});
  const paths = Array.from({ length: 120 }, (_, i) => `assets/icons/made_up_${i}.png`);
  const icons = await fetchIcons(source, paths, createLogger("silent"));
  expect(paths.every((path) => icons.has(path))).toBe(true);
  expect(source.calls.map((call) => call.split(" ").length - 1)).toEqual([50, 50, 21]);
});

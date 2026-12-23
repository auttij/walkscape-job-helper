import { expect, it } from "vitest";
import { formatAmounts, formatNumber, formatOwned, jobCheckText, weekText } from "./format.js";

it("puts spaces in large numbers", () => {
  expect(formatNumber(1234567)).toBe("1\u00a0234\u00a0567");
});

it("shows one or two amounts, and a range for more", () => {
  expect(formatAmounts([7, 7])).toBe("7");
  expect(formatAmounts([108, 43])).toBe("43 or 108");
  expect(formatAmounts([10, 3, 5])).toBe("3 to 10");
});

it("names what the player has", () => {
  expect(formatOwned([])).toBe("You have none");
  expect(
    formatOwned([
      { quality: null, fine: false, amount: 1200 },
      { quality: null, fine: true, amount: 3 },
      { quality: "uncommon", fine: false, amount: 2 },
    ]),
  ).toBe("You have 1\u00a0200, 3 fine, 2 good");
});

it("warns only if live jobs differ", () => {
  const check = { week: 9, matches: 12, mismatches: 0, checkedAt: "2000-01-02T03:04:05.000Z" };
  expect(jobCheckText(check)).toBeNull();
  expect(jobCheckText(null)).toBeNull();
  expect(jobCheckText({ ...check, mismatches: 3 })).toContain("can be out of date");
});

it("says when the new jobs come, in local time", () => {
  const week = { endsAt: new Date(2000, 0, 3, 2, 5).toISOString() };
  expect(weekText(week, true)).toBe("New jobs on 2000-01-03 at 02:05");
  expect(weekText(week, false)).toBe("The jobs of the new week are not here yet.");
  expect(weekText(null, false)).toBe("This week's jobs are not available right now.");
});

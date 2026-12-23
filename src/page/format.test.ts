import { expect, it } from "vitest";
import { formatAmounts, formatNumber, formatOwned, jobCheckText } from "./format.js";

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

it("says if the live jobs match", () => {
  const check = { week: 9, matches: 12, mismatches: 0, checkedAt: "2000-01-02T03:04:05.000Z" };
  expect(jobCheckText(check)).toBe("Checked on 2000-01-02: the amounts match all 12 live jobs of that week.");
  expect(jobCheckText({ ...check, matches: 9, mismatches: 3 })).toBe(
    "3 of 12 live jobs had other amounts or qualities on 2000-01-02. The amounts on this page can be out of date.",
  );
  expect(jobCheckText(null)).toBe("The amounts were not checked against live jobs.");
});

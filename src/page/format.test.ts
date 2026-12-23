import { expect, it } from "vitest";
import { formatAmounts, formatNumber, formatOwned } from "./format.js";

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

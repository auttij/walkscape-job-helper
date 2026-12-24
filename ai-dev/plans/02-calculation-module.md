# 02: Calculation module

## Context

In the prototype, the rules are mixed with file reading (`build.js`, `sources.js`) and with page code (`template.html`). This ticket moves them to pure TypeScript functions in `src/core/`, with tests. The build script and the page both use them.

## Depends on

- 01 (required).

## Rules to implement

**Amounts**

- Budget = `targetValue` + `guaranteedValue` + `bonusValue` if it is a bonus job.
- Amount = max(1, round(budget / (goal value x multiplier))).
- Multiplier: by quality for crafted items, the fine multiplier for fine items, 1 for the rest.
- Alternatives for crafted items: each higher quality up to legendary, max(1, ceil(amount x own multiplier / higher multiplier)). Subtract 1e-9 before the ceil, because of rounding errors.
- Loot gear always has its own fixed quality.
- A difficulty can have normal jobs, bonus jobs or both, by `jobsPerWeek` and `bonusJobsPerWeek`.

**Where an item comes from**

- If there is a recipe, the item belongs to the skill of the recipe.
- Otherwise, a skill counts if its best activity gives at least 25 % of the best yield per step, or if at least 3 of its activities give the item. The item can be in more than one skill.
- Loot gear is listed by the chest or activity that gives it.
- Yield uses the loot table weights, the no-drop chance, the roll amount, sub-tables and `workRequired`.

**Player data**

- Export ids are the name in lower case, with spaces and `-` as `_` and without `()'"`, plus a suffix: `_common` to `_ethereal` for crafted items, `_fine` for fine items.
- Bank and inventory count. Equipped gear does not.
- One of the best owned quality of each crafted or loot gear item is kept for the player and does not count for jobs. Lower qualities all count. The page still shows the full owned amounts.
- "How many times" compares the owned amount with the amount of each job that is switched on. The results are: Need more (not enough for any job), Some jobs (enough for some, not all), Barely enough (every job, but fewer than N times) and Plenty (every job N times or more). N is 5 by default. An item that no switched-on job asks for has no result.
- Faction level = the number of breakpoints that the reputation has reached.
- Fine items are shown and counted only where a job asks for them, and follow the fine filter.

**Names**

- Crafted qualities: Normal, Good, Great, Excellent, Perfect, Eternal.
- Loot qualities: Common, Uncommon, Rare, Epic, Legendary, Ethereal.
- The version that is not fine is called Normal.

## Tasks

1. Define the input types, with the shape of the tools API responses (tools-server tickets 13 and 14).
2. Write the functions, and check the exact rules in the prototype code when this list is not precise enough.
3. Write unit tests with made-up items and boards. Cover: amount of at least 1, rounding, alternatives, bonus jobs, only fine, no fine, a board with its own difficulties, the same item in two goals of one board, and reputation just below and exactly at a level.

## Out of scope

- API calls (03) and page code (04).

## Acceptance criteria

- `src/core/` imports nothing from Node, the DOM or the rest of the code.
- All rules above have at least one test.
- No test has real item names or values.

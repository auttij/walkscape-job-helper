# 04: Standalone page

**Status:** Done (2026-12-23)

## Context

`npm run build:page` makes one HTML file that works without a server: all data, icons, styles and code are inside. It replaces the prototype page, with the same features.

## Depends on

- 03 (required).

## Features to keep

- Two groupings: by source skill and by item type.
- Items by the skill that gives them. An item with more than one skill is in each of them. Consumables are under Cooking. Loot gear is separate from crafted gear and is listed by chest or activity.
- For each item: the boards and difficulties that ask for it, with amounts, qualities, chances and alternatives.
- Paste the in-game export to see Need more, Some jobs, Barely enough or Plenty for each item, with the number of items in each. The "Plenty" number can be changed. A button removes the pasted items and reputation. The colour fills the cell, and "Not asked" stays blank.
- Filters: search, skill, fine (normal and fine, fine only, no fines) and status, including "Every job at least once".
- The faction table: reputation and level for each faction, filled from the export and still editable. It has a checkbox for each difficulty and a separate one for each board.
- Light and dark theme, and wide and narrow screens.
- The page remembers everything in the browser.

## Tasks

1. Move the page code to TypeScript modules in `src/page/`, and use the functions from `src/core/`. Bundle it with esbuild into one inline script.
2. Keep the storage keys of the prototype (`jobItems`, `jobOwn`, `jobRep`, `jobPick`, `jobTab`). Put a version number in new formats. If a saved value cannot be read, use the default for that value only.
3. Read `out/data.json` (ticket 03) and write the file to `out/job-helper.html`. Escape `<` in the inline data.
4. Show the game data version and the build date on the page.
5. Replace Google Fonts with system fonts, so that the page needs no network at all.
6. Insert text from the data and from the export as text, never as HTML.
7. Browser tests (Playwright) on a page built from made-up data: import an export, switch a board off and on, change a difficulty, change reputation across a level, reload and find the same state.

## Decisions

Checked against the code and `out/data.json` on 2026-12-23.

- **Two steps.** `build:data` calls the API, `build:page` only reads `out/data.json`. So the page can be built again without the API, and the tests can use made-up data.
- **esbuild runs in `npm run build`.** It writes the page without data to `dist/page/shell.html`. `build:page` only puts the data in. So the hosted service (06) does not need esbuild when it runs.
- **`jobPick` gets a new format with a version number.** The prototype saves board numbers, and the API gives the boards in another order, so an old value would switch off the wrong boards. The new format has board and difficulty ids. Old values are not used.
- **The other keys keep their format**, so items, reputation and filters from the prototype still load.
- **Difficulties:** the API gives ids, not names. The names and the column of each id are in `src/core/names.ts`. `herberts-easy` is in the Easy column. A difficulty that is not in that list stops the data build with an error, so that no jobs are left out silently.
- **Item types:** the keywords of the API are in snake case (`cooked_fish`), not as in the game files. The groups are the same as in the prototype.
- **No `innerHTML`.** The page is made with DOM functions, and ESLint does not permit HTML strings in `src/page/`.
- **Content Security Policy** in the page: it blocks all network calls.
- **Theme:** from the browser setting, as in the prototype. There is no theme button.
- **Private prototype files** (`weeks/`, `hidden-loot-tables.json`) are not in git. They stay on the laptop, and `.gitignore` still covers them, because ticket 05 can use the weeks.

## Acceptance criteria

- The file works when it is opened from an empty folder with no network.
- Switching one board off does not change the other boards, also after a reload.
- The built file has no player data and no API key.
- The prototype is deleted from the repo.

## Out of scope

- Loading data from a server (06).

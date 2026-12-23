# 04: Standalone page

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

1. Move the page code to TypeScript modules in `src/page/`, and use the functions from `src/core/`. Bundle it with esbuild or Vite into one inline script.
2. Keep the storage keys of the prototype (`jobItems`, `jobOwn`, `jobRep`, `jobPick`, `jobTab`). Put a version number in new formats. If a saved value cannot be read, use the default.
3. Write the file to `out/job-helper.html`. Escape `<` in the inline data.
4. Show the game data version and the build date on the page.
5. Replace Google Fonts with system fonts, or put the font in the file, so that the page needs no network at all.
6. Insert text from the data and from the export as text, never as HTML.
7. Browser tests (Playwright) on a page built from made-up data: import an export, switch a board off and on, change a difficulty, change reputation across a level, reload and find the same state.

## Acceptance criteria

- The file works when it is opened from an empty folder with no network.
- Switching one board off does not change the other boards, also after a reload.
- The built file has no player data and no API key.
- The prototype is deleted from the repo.

## Out of scope

- Loading data from a server (06).

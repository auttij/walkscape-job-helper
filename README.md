# WalkScape Job Helper

This tool makes one HTML page that shows which items the WalkScape job boards can ask for, in which amounts and qualities. You can paste your in-game export into the page to compare the jobs with your own items. The export stays in your browser.

The tool is in development. The plan is in [ai-dev/plans/README.md](ai-dev/plans/README.md).

## Game data is IP

The game data and icons belong to the game developers.

- Do not commit game data, a built page or an export.
- Do not print game data in CI logs, and do not upload a built page from CI.
- Use made-up data in tests.

`.gitignore` covers the usual files. Look at `git status` before each commit.

## Build the data

`npm run build:data` reads the tools API and writes `out/data.json`, which has all that the page needs. The file is game data, so do not commit it.

1. Start the API: run `npm run serve` in walkscape-tools-server. It must have the new job board fields, which are on its `dev` branch.
2. Copy `.env_template` to `.env` and fill in the values.
3. Run `npm ci`, then `npm run build:data`.

If the data has a gap, for example a job with an unknown item, the command stops with an error and writes no file.

## Build the page

`npm run build:page` puts the data from `out/data.json` into `out/job-helper.html`. It does not use the API, so build the data first.

Open the file in a browser. It has all data, icons, styles and code inside, and it works without a network. It holds game data, so do not commit it.

## Development

Run `npm ci` first.

| Command | What it does |
|---|---|
| `npm run typecheck` | Checks the types |
| `npm run lint` | Runs ESLint |
| `npm test` | Runs the unit tests |
| `npm run build` | Compiles `src/` to `dist/`, and bundles the page without data to `dist/page/shell.html` |
| `npm run test:e2e` | Builds the page with made-up data and tests it in Chromium. Run `npx playwright install chromium` once before |
| `npm run contract:check` | Checks that the tools API has the fields that the tool reads. It needs a running API |

CI runs the first five on each pull request.

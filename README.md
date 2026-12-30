# WalkScape Job Helper

This tool makes one HTML page that shows which items the WalkScape job boards can ask for, in which amounts and qualities. You can paste your in-game export into the page to compare the jobs with your own items. The export stays in your browser.

The tool is in development. The tickets are [GitHub issues](https://github.com/auttij/walkscape-job-helper/issues?q=is%3Aissue+label%3Aticket) with the label `ticket`.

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

The command also compares the calculated amounts with this week's live jobs (`/jobs` of the API). It logs the week, the number of matches and mismatches, and the ids of the jobs that differ. The page shows a warning if jobs differ. A job from before a game update can keep its old amount until the week ends, so a mismatch does not stop the command. Add `--strict` to stop on a mismatch: `npm run build:data -- --strict`.

The live jobs are also saved in the data, for the tab "This week's jobs". The page stops showing them when the week ends, so build the data and the page again each week.

If the API has no jobs (503), or only jobs of a week that has ended, the data is built without the check, and the tab is disabled. A local API needs `OFFICIAL_API_BASE_URL` in its `.env` to have the jobs.

## Build the page

`npm run build:page` puts the data from `out/data.json` into `out/job-helper.html`. It does not use the API, so build the data first.

Open the file in a browser. It has all data, icons, styles and code inside, and it works without a network. It holds game data, so do not commit it.

## Run the server

`npm run serve` serves the same page at `http://127.0.0.1:8080` and keeps it up to date. It uses the same `.env` as `build:data`. The other settings are in `.env_template`.

At the start and every 10 minutes (`SYNC_INTERVAL_SECONDS`), the server asks the tools API for its version and for this week's jobs. If the version is new, it builds the data and the page again. If only the jobs are new, it updates only the jobs.

The last good page is in `DATA_DIR/served.json`. If the API is down or a build fails, the server keeps this page, also after a restart. It then waits longer between tries, up to 1 hour.

`/health` returns 503 until the first page is ready. After that it returns 200 with the data version and its age in seconds.

If you change what `PageData` holds, increase `PAGE_FORMAT_VERSION` in `src/sync/PageSync.ts`. The server then builds the data again after an update.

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

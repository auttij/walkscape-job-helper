# Job helper plans

Made on 2026-12-23. Each ticket has its own context, tasks and acceptance criteria.

The first version was a prototype: a script that read the game data files directly and wrote one HTML page. Ticket 04 deleted it, and it is in the git history. These tickets make a tool that uses walkscape-tools-server.

## Part 1: a script that makes the standalone page

| # | Ticket | Effort | Depends on | Status |
|---|---|---|---|---|
| 01 | [Repo and prototype](01-repo-and-prototype.md) | Small | None | Done (2026-12-23) |
| 02 | [Calculation module](02-calculation-module.md) | Medium | 01 | Done (2026-12-23) |
| 03 | [Data from the tools API](03-data-from-tools-api.md) | Medium | 02, and tools-server tickets 13 and 14 | Done (2026-12-23) |
| 04 | [Standalone page](04-standalone-page.md) | Medium | 03 | Done (2026-12-23) |
| 05 | [Check against live jobs](05-live-job-check.md) | Small | 03, 04 | Done (2026-12-23) |

## Part 2: hosted service

| # | Ticket | Effort | Depends on | Status |
|---|---|---|---|---|
| 06 | [Sync loop](06-sync-loop.md) | Medium | 05 | Done (2026-12-23) |
| 07 | [Docker and deploy](07-docker-and-deploy.md) | Small | 06 | Blocked: the deploy is not agreed yet |

Tools-server tickets 13 (`/job_boards`) and 14 (`/rewards`) are in `walkscape-tools-server/ai-dev/plans/`. Both are done (2026-12-23), on its `dev` branch.

## Decisions

- **Repo:** `auttij/walkscape-job-helper`. The code is public, but the tool is not hosted or shared yet. The local folder is `job-helper`.
- **Script first.** The standalone page is useful without a server. The hosted service runs the same build and serves the same page, so nothing is built twice.
- **Plain TypeScript, no UI framework.** The page is small.
- **No database.** The player's items, reputation and filters stay in the browser.
- **Hosting design:** the same as walkscape-map (its `ai-dev/adr/0001-data-delivery.md`). One Node process checks `GET /version`, builds, and swaps the files. Browsers get only static files.
- **One branch and one environment.** The repo has only `main`, and the hosted service has only production. There is no dev branch and no dev deploy.
- **Separate tool.** It is not part of Walkscape Gear, and its code is not made for use there.
- **Copy code from the map** (API client, sync). A shared package can come later, when both versions are stable.
- **The amount rule lives here, not in the API.** It is worked out from live jobs, not taken from the game's code, so ticket 05 checks it.

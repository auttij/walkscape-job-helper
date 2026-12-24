# 06: Sync loop

**Status:** Done (2026-12-23)

## Context

A hosted page must follow game updates without a new deploy. walkscape-map already does this (its ticket 08 and `apps/server/src/sync/`). This service is smaller: one page, no tiles and no separate icons.

## Depends on

- 05 (required).

## Good to know

- **Test servers:** always listen on `127.0.0.1`. On all addresses, macOS can pick a port that another program uses, and tests fail at random. See `tests/fixtures/listen.ts` in walkscape-tools-server.

## Tasks

1. A small Node server that serves the built page and `/health`.
2. On start and every `SYNC_INTERVAL_SECONDS` (default 600), call `GET /version`. If the version has changed, run the build from part 1, write the result to a temporary file and swap it in with a rename.
3. If the version is the same, read `/jobs` and run the job check (05) again. If the jobs have changed, update the page.
4. If anything fails, keep the last good page, log the error and try again later. Wait longer after repeated failures, up to 1 hour.
5. Also rebuild when the tool itself has changed (a format number, like `SET_FORMAT_VERSION` in the map).
6. Serve the page with an ETag and `Cache-Control: no-cache`, so that a reload gets the new version.
7. `/health` returns 503 until the first page is ready. After that it returns 200, with the data version and its age.
8. Tests with a fake API: first sync, no change, new version, failed build keeps the old page, new week, changed jobs in the same week.

## Decisions

Checked against the code, walkscape-map and a local API on 2026-12-23.

- **`/jobs` on every interval** (decided by the user). The page also has a tab with the real jobs of the week, and the API says that a board can get new jobs in the middle of a week. This is one more call per interval. The page changes only if the jobs change.
- **No jobs from the API (503, or an ended week):** the page keeps the week that it has. It already hides a week that has ended. A build of a new version also keeps the running week, without the jobs that the new data does not know. A new format does not.
- **One file, not a folder:** the page is one file, so `DATA_DIR/served.json` has the page, its data and the format number. One rename swaps all of it, and no symlink is needed as in the map.
- **A changed page needs no API:** at the start, the server puts the saved data in the page of the installed version. If the format number is different, it serves the saved page until the new build is ready.
- **`PAGE_FORMAT_VERSION`** must go up when the content of `PageData` changes.
- **`node:http`, not Fastify:** there are only two addresses, `/` and `/health`. The server sends the page with gzip if the browser accepts it.
- **`HOST` is `127.0.0.1` by default.** The container (07) must set it to `0.0.0.0`.
- **Before the first page is ready**, `/` also returns 503, with a short text.
- **`dataAge` in `/health`** is the number of seconds since the last full build. New jobs do not change it.
- **Wait after failures:** the interval, then twice as long for each more failure in a row, up to 1 hour. After an interval longer than 1 hour, the wait is the interval.

## Acceptance criteria

- A new API version is on the page within one interval, without a restart.
- With the API down, the last page still works, also after a restart.
- The API key is never sent to the browser.

## Out of scope

- User accounts and saving player data on the server.
- Docker (07).

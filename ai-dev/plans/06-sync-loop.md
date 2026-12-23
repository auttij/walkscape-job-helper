# 06: Sync loop

## Context

A hosted page must follow game updates without a new deploy. walkscape-map already does this (its ticket 08 and `apps/server/src/sync/`). This service is smaller: one page, no tiles and no separate icons.

## Depends on

- 05 (required).

## Good to know

- **Test servers:** always listen on `127.0.0.1`. On all addresses, macOS can pick a port that another program uses, and tests fail at random. See `tests/fixtures/listen.ts` in walkscape-tools-server.

## Tasks

1. A small Node server that serves the built page and `/health`.
2. On start and every `SYNC_INTERVAL_SECONDS` (default 600), call `GET /version`. If the version has changed, run the build from part 1 into a temporary folder and swap it in with a rename.
3. Run the job check (05) again when a new job week starts, also when the version is the same.
4. If anything fails, keep the last good page, log the error and try again later. Wait longer after repeated failures, up to 1 hour.
5. Also rebuild when the tool itself has changed (a format number, like `SET_FORMAT_VERSION` in the map).
6. Serve the page with an ETag and `Cache-Control: no-cache`, so that a reload gets the new version.
7. `/health` returns 503 until the first page is ready. After that it returns 200, with the data version and its age.
8. Tests with a fake API: first sync, no change, new version, failed build keeps the old page, new week.

## Acceptance criteria

- A new API version is on the page within one interval, without a restart.
- With the API down, the last page still works, also after a restart.
- The API key is never sent to the browser.

## Out of scope

- User accounts and saving player data on the server.
- Docker (07).

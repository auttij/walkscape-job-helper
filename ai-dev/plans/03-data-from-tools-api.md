# 03: Data from the tools API

## Context

The prototype reads the private game files. This ticket reads the same data from walkscape-tools-server, so that the tool needs only an API address and a key.

The hosted API is not a safe assumption while the Hetzner server is cleaned up (2026-12-23). The tool must also work with the API running on the laptop (`npm run serve` in walkscape-tools-server, port 3000).

## Depends on

- 02 (required).
- Tools-server tickets 13 and 14 (required), at least on a local branch.

## Calls

Search with `detailed=true` returns full rows, so few calls are needed (counts from 2026-12-23):

| Data | Call | Calls |
|---|---|---|
| Boards and goals | `/job_boards/search?faction=<id>` | 6 |
| Factions | `/factions` | 1 |
| Faction levels | `/rewards/search?type=factionReputation` | 1 |
| Skills | `/skills` | 1 |
| Recipes | `/recipes/search?relatedSkills=<id>` | 6 |
| Activities | `/activities/search?relatedSkillsList=<id>` | 12 |
| Loot tables | `/loot_tables/search?category=<id>` | 4 |
| Items and chests | `/items/search?type=<type>` for the types the page needs | about 5 |
| Icons | `POST /icons/batch` | a few |

One activity has no related skill, so no search finds it. Compare the search results with the list and get missing rows by id.

## Good to know

- **Local API:** run `npm run serve` in walkscape-tools-server on `dev`. With `NODE_ENV=development` it does not check the API key. The hosted API does not have the new fields before a deploy.
- **API fields:** the exact shapes are in `src/types/responses/job_boards.ts` and `rewards.ts` in walkscape-tools-server.
- **Hidden loot tables:** the API leaves them out already, so `prototype/hidden-loot-tables.json` is not needed after this ticket.
- **Test servers:** always listen on `127.0.0.1`. On all addresses, macOS can pick a port that another program uses, and tests fail at random. See `tests/fixtures/listen.ts` in walkscape-tools-server.

## Tasks

1. Copy `ToolsApiClient`, `PacedGameDataSource` and the fetch helper from `walkscape-map/apps/server/src/` (`source/`, `data/fetchRows.ts`), and remove the parts for map images. Note in the file where the copy came from.
2. Settings from the environment or `.env`: `TOOLS_API_URL`, `TOOLS_API_KEY` and `TOOLS_API_REQUESTS_PER_MINUTE` (default 100). Add `.env_template`.
3. Write zod schemas for only the fields that the tool uses.
4. Write the builder: fetch, validate, run the functions from ticket 02, and write `out/data.json` with the icons as data URIs.
5. Stop with a clear error if a goal has an unknown item or an item has no source at all. Do not write a file with missing parts.
6. Add `npm run contract:check`, as in the map: it compares the schemas with the API's OpenAPI document and prints only field paths and type names.
7. Tests with a fake data source and made-up data.

## Acceptance criteria

- With the same game data version, the items, amounts, sources and breakpoints are the same as in the prototype.
- A build stays under the API's rate limit.
- The key is not in any log, error message or output file.

## Out of scope

- The page (04) and the check against live jobs (05).

# 01: Repo and prototype

## Context

The prototype was made in a temporary folder and copied to `prototype/` on 2026-12-23:

- `template.html`: the page, with the placeholder `__DATA__` for the data
- `build.js`: builds the data and writes `job-board-items.html`
- `sources.js`: finds where each item comes from
- `weeks/`: live jobs of weeks 151 to 155, which `build.js` uses to check itself. Not in git, because it is game data.

Run it from the root of walkscape-tools-server with `node ../job-helper/prototype/build.js`. It reads `assets/data` and `locales` there.

## Tasks

1. `git init`, and check that `.gitignore` covers the built page, `prototype/weeks/`, exports and `.env`.
2. `sources.js` has two internal ids of hidden loot tables. Replace them before the first commit: read them from an environment variable or an ignored file.
3. Set up one npm package (no workspaces): TypeScript in strict mode, ESLint and vitest. Use the same versions and settings as walkscape-map where they fit.
4. Scripts: `build`, `typecheck`, `lint`, `test`.
5. Add a CI workflow that runs typecheck, lint, tests and build on each pull request. It needs no secrets and no game data.
6. Write a short README: what the tool does, how to run it, and that the data is IP.
7. Create the private GitHub repo `auttij/walkscape-job-helper` and push. The repo owner does this step or approves it.

## Out of scope

- Changes to what the prototype does.

## Acceptance criteria

- The prototype still builds the page and reports 760 matching jobs and 0 bad ones, as long as the game data has not changed.
- `git ls-files` shows no game data, no built page and no export.
- CI passes on an empty test suite or one simple test.

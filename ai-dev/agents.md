# WalkScape Job Helper

The job helper shows which items the WalkScape job boards can ask for, in which amounts and qualities, and compares them with the player's own items from the in-game export. The data comes from walkscape-tools-server (`~/git/personal/walkscape/walkscape-tools-server`).

First it is a script that makes one standalone HTML page. Later it is also a small hosted service that keeps the page up to date. The tickets are GitHub issues in this repo with the label `ticket`, and the decisions are in `ai-dev/decisions.md`.

Write a link to a ticket as `auttij/walkscape-job-helper#<number>`, also in this repo. The issues are public, so they must not hold game data, keys, server details, security matters or content from private repos.

## Rules

- The game data is the game developers' IP. Never commit it, copy it into tests or fixtures, or print it in CI logs. Tests use made-up data.
- The built page holds game data and icons. Never commit it or upload it from CI.
- The in-game export is the player's own data. Never commit it or put it in a page. The page reads it in the browser and does not send it anywhere.
- The tool has its own API key for the tools API. Never print or log it, never put it in a URL, and never put it in the page. It is sent only as a Bearer header.
- Code in the calculation module has no UI code, no network calls and no file access, so that the build script and the page can share it, and tests stay simple.
- Write files with LF line endings.
- Do not use the em dash character in docs.

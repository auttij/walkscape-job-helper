# Decisions

Made on 2026-12-23, when the tool was planned. Decisions about one part are in its ticket.

- **Repo:** `auttij/walkscape-job-helper`. The code is public, but the tool is not hosted or shared yet. The local folder is `job-helper`.
- **Script first.** The standalone page is useful without a server. The hosted service runs the same build and serves the same page, so nothing is built twice.
- **Plain TypeScript, no UI framework.** The page is small.
- **No database.** The player's items, reputation and filters stay in the browser.
- **Hosting design:** the same as walkscape-map. One Node process checks `GET /version`, builds, and swaps the files. Browsers get only static files.
- **One branch and one environment.** The repo has only `main`, and the hosted service will have only production. There is no dev branch and no dev deploy.
- **Separate tool.** It is not part of Walkscape Gear, and its code is not made for use there.
- **Copy code from the map** (API client, sync). A shared package can come later, when both versions are stable.
- **The amount rule lives here, not in the API.** It is worked out from live jobs, not taken from the game's code, so the build checks it against the jobs of the week (auttij/walkscape-job-helper#13).

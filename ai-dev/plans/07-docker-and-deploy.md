# 07: Docker and deploy

**Status:** Blocked

## Context

On 2026-12-23 the shared Hetzner server is being cleaned after a crypto miner was found there. Not all services are up again, and Komodo, which deploys the other WalkScape tools, is down. The Dockerfile can be made and tested locally before that, but the deploy must wait.

The setup before the cleanup is described in `ai-dev/infrastructure.md` of walkscape-tools-server and walkscape-map. Parts of it can change, so check it again and do not copy it as it is.

## Depends on

- 06 (required).
- The server cleanup is done, and the way to deploy is known again.

## Tasks

1. Check with the server's admins: how to deploy, the network and proxy setup, and which rules are new.
2. Dockerfile: multi-stage, runs as a non-root user, `HEALTHCHECK` on `/health`, no game data and no secrets in the image.
3. `docker-compose.yaml`: a named volume for the data, no published port, and the settings from the deploy tool.
4. A workflow that builds the image and pushes it to GHCR after the checks pass. The repo is under `auttij`, so check that the server can pull the image.
5. Make a new API key for this service after the cleanup, with its own rate limit. Do not reuse a key that was on the server before. Store the key in 1Password and in the deploy tool.
6. Choose the address, and decide if the page is public or behind a login.
7. Write `ai-dev/infrastructure.md` for this repo.
8. Test the container locally, then deploy to production from `main`.

Never run `docker compose down` on the shared server.

## Acceptance criteria

- The container serves the page after the first sync, and after a restart with the API down.
- The image has no game data and no key.
- The service runs with its own key.

# Brief: Phase 2, home server and database

- **Branch:** `phase-2-server` (created by Claude on top of the `codex-workflow` branch, PR #5)
- **Agent / model:** Codex, global default (`gpt-6.3-astra`)
- **Status:** Handed off (agreed with owner December 14, 2026)

## Goal

A small server that runs in Docker on the owner's Ubuntu machine. It stores the journal in SQLite, serves the app's static files to the PC browser, and offers the `/api/v1` endpoints that the phone and PC will sync through in Phase 3. The quest data also gains the two things sync depends on: change timestamps and repeat-occurrence IDs that come out the same on every device.

## Context to read first

- `CLAUDE.md` (all of it) and `AGENTS.md`.
- `docs/ARCHITECTURE.md`: §3 Decisions (D1–D8, D10, D13, D15, D17), §5 Data model, §6 Server and database, §8 Hosting.
- `src/lib/quests.ts` (`completeQuest`, `decodeQuests`, `encodeQuests`), `src/lib/ids.ts`, `src/components/QuestSection.tsx`, `tests/storage.test.mjs` (how lib code is loaded in tests).

## Decisions already made

Don't reopen these. If one turns out to be impossible, stop and report.

1. **Last write wins per quest** (owner). The incoming copy replaces the stored one when its `updatedAt` is newer than **or equal to** the stored `updatedAt`; an older copy is ignored. Equal counts as newer so that resending the same change is harmless.
2. **Repeat-occurrence IDs are `<seriesId>.<n>`** (owner). A quest whose ID has no numeric suffix is occurrence 1 of its own series. Its next occurrence is `<id>.2`, and the next after `q7f3.3` is `q7f3.4`. The suffix is the part after the **last** `.`, and only when it's all digits. Every device that completes the same occurrence therefore creates the same next ID. Existing repeating quests simply start their series from their current ID. IDs stay free-form strings; `decodeQuests` must not require this format.
3. **Timestamps:** every quest gains `createdAt` and `updatedAt` (ISO 8601 strings, UTC, e.g. `2026-12-14T09:30:00.000Z`). When old data has none, both default to `1970-01-01T00:00:00.000Z`, meaning "unknown, older than any real edit". Invalid timestamps are rejected. This is an additive change: no storage version bump.
4. **Server framework: Hono** (owner) on Node 24 via `@hono/node-server`, including its static file serving.
5. **Database: SQLite through Node's built-in `node:sqlite`** (`DatabaseSync`), with the schema in ARCHITECTURE §6. Each quest is a JSON document; migrations are numbered `.sql` files applied once at startup and recorded in `meta`.
6. **Default port 1337** (owner), configurable through `PORT`. The server listens on `0.0.0.0`.
7. **Access token** in the `QUEST_LOG_TOKEN` env var. The server refuses to start without one. Compare tokens in constant time.
8. **Backups: nightly, keep the 14 newest** (owner). Use SQLite's `VACUUM INTO`, triggered by a small CLI command in the server, so the Ubuntu host needs nothing beyond Docker.
9. **Shared validation:** the server validates quests with `decodeQuests` from `src/lib`, so client and server agree on what a valid quest is.

## Already prepared by Claude

- `hono`, `@hono/node-server`, `esbuild`, `tsx` and `@types/node` 24 (needed for the `node:sqlite` types) are installed and committed on this branch. Add no other packages; if one seems necessary, stop and report.
- The Codex sandbox may block network access, writes to `.git`, or test child processes. Don't work around it. If commits are blocked, leave the changes uncommitted; if a check is blocked, name it in your report. Claude runs every check and commits during review.

## What to build

1. **Data model** (`src/lib/quests.ts`, `src/lib/ids.ts` or a new `src/lib/occurrences.ts`):
   - Add `createdAt` and `updatedAt` to `Quest`, with defaults and validation in `decodeQuests` (decision 3). Include them in `starterQuests`.
   - Add a pure `nextOccurrenceId(id)` (decision 2). Make `completeQuest` derive the successor ID itself, removing its `nextId` parameter.
   - Every lib function that changes a quest takes a `now: string` (ISO) parameter and sets `updatedAt`. New quests also set `createdAt`. Keep lib free of `Date.now()` so tests stay deterministic.
2. **Client wiring** (`src/components/`, `src/hooks/`): pass `new Date().toISOString()` wherever a quest is created or changed: save, complete, objective toggle, archive, restore. Import keeps the timestamps from the file. Nothing visible changes in the UI.
3. **Sync rule** (`src/lib/sync.ts`): a pure function that decides whether an incoming quest replaces a stored one (decision 1). The server uses it.
4. **Server** (`server/`):
   - `server/app.ts`: builds the Hono app from a database handle and a token, so tests can create one against a temporary database.
   - `server/db.ts`: opens SQLite at `QUEST_LOG_DB` (default `./data/quest-log.db`), runs migrations from `server/migrations/`, and handles reads, writes and the revision counter.
   - `server/index.ts`: reads env vars, starts listening, and serves `out/` for every non-API path.
   - Endpoints exactly as in ARCHITECTURE §6:
     - `GET /api/v1/health` needs no token and returns `{ ok: true }` plus the server version.
     - `POST /api/v1/sync` takes `{ since, changes }` and returns `{ revision, quests }`. It returns every quest written after `since`. Each accepted write takes the next revision number, and the whole request runs in one transaction.
     - `GET /api/v1/export` returns the backup format of `encodeQuests`, so the app's Import can open it.
   - Errors: 401 for a missing or wrong token, 400 for a malformed body or an invalid quest (with a short message), 413 for a body over 5 MB.
   - **CORS** for `/api/v1/*`: the Android app calls from a different origin. Allow the origins listed in `QUEST_LOG_CORS_ORIGINS` (comma-separated), defaulting to `https://localhost,http://localhost`. Allow the `Authorization` and `Content-Type` headers.
   - **Backup command**: `node <server bundle> backup` writes `backups/quest-log-<timestamp>.db` next to the database using `VACUUM INTO`, then deletes all but the 14 newest.
5. **Build and run:**
   - Server TypeScript imports `src/lib` unchanged (its relative, extensionless imports).
   - Bundle the server with esbuild into `dist/server.mjs` (`pnpm build:server`); the runtime then needs no `node_modules`.
   - Use `tsx` for development (`pnpm server:dev`) and for server tests.
   - `pnpm test` must keep running everything without a build step first.
   - Add `dist/` and `data/` to `.gitignore`. If pnpm blocks a new package's install script, handle it as in `pnpm-workspace.yaml` and explain why in your report.
6. **Docker** (repo root):
   - A multi-stage `Dockerfile`. The build stage uses the pinned pnpm via corepack and runs `pnpm build` and `pnpm build:server`. The runtime stage is `node:24-slim` and holds only `out/` and `dist/server.mjs`.
   - `docker-compose.yml`:
     - publishes `${QUEST_LOG_PORT:-1337}:1337`
     - mounts `./data:/data` and sets `QUEST_LOG_DB=/data/quest-log.db`
     - reads `QUEST_LOG_TOKEN` from a `.env` file
     - `restart: unless-stopped`
   - `.env.example` (committed) with a comment on how to generate a long random token; `.env` is git-ignored.
7. **Docs:**
   - A "Run the home server" section in `README.md`: first setup on Ubuntu, updating, the cron line for the nightly backup (`docker compose exec -T quest-log node server.mjs backup`, adjusted to the real paths), and restoring from a backup.
   - Update ARCHITECTURE §6 and §8 wherever the result differs from the plan, and move Phase 2 to done in §10.
   - Update the `CLAUDE.md` commands table with the new scripts.

## Tests (agreed with the owner)

Write only these. Existing tests must keep passing; update their calls where signatures change (for example `completeQuest`).

1. **Repeat IDs**: `nextOccurrenceId("q7f3")` is `"q7f3.2"` and `nextOccurrenceId("q7f3.3")` is `"q7f3.4"`; a UUID without a suffix works; completing the same occurrence in two separate copies of a journal produces the same successor ID; different series never collide. *Protects:* no duplicate dailies after offline devices sync.
2. **Last-write-wins rule** (`src/lib/sync.ts`): newer replaces, equal replaces, older is ignored. *Protects:* the core rule for not losing edits.
3. **Server end-to-end** against a temporary database (delete it afterwards):
   - health answers without a token
   - sync without a token or with a wrong one gets 401
   - a malformed body and an invalid quest get 400
   - round trip: device A uploads, and device B syncing with `since: 0` receives it; B's older edit is ignored and B's newer edit is accepted and returned
   - a sync with the latest `since` returns only later changes
   - the export decodes with `decodeQuests`

   *Protects:* that the real server works, not just the logic.

The owner skipped a test for timestamp defaults on old data. Build that behavior anyway; just don't add a test for it.

## Checks before reporting done

- `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm build:server`.
- Start the server locally with a test token and a database in a temporary folder:
  - `curl` the health endpoint
  - run one authorized sync
  - confirm `http://localhost:1337/` serves the app
- If Docker is available, `docker compose build`. If not, say so.

## Out of scope

- The client sync module, IndexedDB, the outbox and sync status in the UI (Phase 3). The app keeps using `localStorage` for now.
- Android network settings for plain HTTP, and a server-address setting in the app (Phase 3).
- Tailscale and HTTPS (Phase 4).
- Any visible UI change, and any change to recurrence patterns or streaks (Phase 5).
- Pushing, merging or opening pull requests.

## Report back

What was built, the files changed, deviations from this brief and why, the check results (including anything that couldn't run), and open questions. Note anything Phase 3 must handle. For example: "Undo import" restores older copies, which last-write-wins would then lose to the server's newer ones.

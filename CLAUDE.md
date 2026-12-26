# Quest Log

A personal, all-in-one productivity tool styled after a classic fantasy-MMO quest log. One person uses it for to-dos ("Clean the room") and habits ("Meditate" daily, "Review budget" weekly) on an Android phone and a Windows PC. Data syncs through a small server on the owner's home network and stays usable offline.

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design, decisions and roadmap before any non-trivial change.

## Commands

The package manager is **pnpm** (version pinned in `package.json`). Never use npm or add a `package-lock.json`. Install scripts are off for the packages listed in `pnpm-workspace.yaml`; they ship prebuilt binaries.

| Task | Command |
|---|---|
| Develop | `pnpm dev` |
| Run the home server in development (requires `QUEST_LOG_TOKEN`, serves existing `out/`) | `pnpm server:dev` |
| Bundle the home server and migrations into `dist/server.mjs` | `pnpm build:server` |
| Production build (static files in `out/`) | `pnpm build` |
| Serve the production build locally | `pnpm start` (port 3000) |
| Android: rebuild UI and copy into the app | `pnpm android:sync` |
| Android: open the project in Android Studio | `pnpm android:open` |
| Windows: check, sign and verify the APK, then ask before publishing (README setup) | `pnpm release:android` |
| Unit tests | `pnpm test` |
| Phone UI tests (Maestro, emulator only; build the debug APK first, see README) | `pnpm test:android` |
| Type check | `pnpm typecheck` |
| Lint | `pnpm lint` |

Before calling a change done, run `pnpm test`, `pnpm typecheck`, `pnpm lint` and, for UI or framework changes, `pnpm build`. For changes to the Android app, its network use or its open/close behavior, also run `pnpm test:android` on the emulator. Check UI changes in the browser preview (`.claude/launch.json`, port 3020, which has its own separate browser storage).

## How we work

- **Tests are agreed first.** Before writing a new test, say what behavior it protects and why it is worth having, and wait for the owner's OK. Keeping existing tests passing needs no discussion.
- **Summarize every change.** End each piece of work with a short plain-language summary: what changed, why, how it was checked, anything left open.
- **Explain, don't just do.** The owner is learning the codebase; give the reason behind a design choice in a sentence.
- **Ask when a decision is theirs** (new behavior, data format, look and feel). Pick sensible defaults for purely technical details and mention them.
- **US English spelling everywhere**: code, comments, UI text, docs, commit messages and replies. Write color, behavior, organize, summarize, canceled, gray. Exception: names fixed by a standard, such as the HTML attribute `aria-labelledby`.

## Working with Codex

Work is split between two agents (owner decision, December 2026):

- **Claude** (Opus): architecture, setup, data and design questions with the owner, writing briefs, reviewing, small changes, pull requests.
- **Codex** (`gpt-6.3-astra`, the global Codex default): large, well-defined building work from a brief: the server, API, database, sync. It follows [AGENTS.md](AGENTS.md), which points back to this file.

The handoff loop:

1. **Decide first.** Claude settles the data-format and behavior questions and the tests with the owner. Codex never guesses at an owner decision.
2. **Brief.** Claude writes `docs/briefs/<topic>.md` using the template there: goal, decisions, files, steps, agreed tests, checks, out of scope. It's committed, so the reasoning stays with the code.
3. **Hand off.** Claude creates the branch, installs and commits any packages the brief needs (Codex has no internet access), and starts Codex on it, usually in the background and write-enabled. The model comes from the global Codex default (`~/.codex/config.toml`), so handoffs do not name it. While it runs, no one else edits that branch.
4. **Review.** Codex leaves its work uncommitted. Claude reads the whole diff against the brief and this file, reruns every check, does the browser and Docker checks, and either fixes small issues or sends Codex a follow-up. Claude then commits.
5. **Ship.** Claude opens the PR with a summary; the owner reviews and merges.

On Windows, Codex needs `prefer_mxc = true` under `[features]` in `~/.codex/config.toml`. The older `unelevated` sandbox blocks the tests and builds with `spawn EPERM`.

Small tasks (one or two files, a quick fix, docs) stay with Claude: a brief would cost more than the change.

## Rules for the code

1. **One source of truth.** Store what the user changes; calculate everything else (counts, filtered lists, colors, progress) during render. No duplicate state that can drift.
2. **Additive data changes need no version bump.** A new optional field gets a default when old data is read (see `decodeQuests` in `src/lib/quests.ts`) and is added to the API and database as-is. Bump a version only for a breaking change:
   - API: routes live under `/api/v1/…`. Create `/api/v2/…` only when existing clients would break (renamed or removed fields, changed meaning, changed sync rules). Keep v1 working until every device is updated.
   - See ARCHITECTURE.md D20 for the agreed exception that keeps new repeat patterns on API v1.
   - Local storage: `{ version: 1, quests }`. Same rule.
   - Database: every schema change is a numbered migration file, additive or not.
3. **Validate everything from outside.** Browser storage, imported files, API requests and API responses are untrusted input; decode and check them before use.
4. **Archive, don't delete.** Quests are archived and can be restored. No permanent deletion without an explicit decision from the owner.
5. **Pure logic lives in `src/lib/`** so it can be unit-tested without a browser and imported by the server. Components display data and call handlers.
6. **Folders say where code can run.**
   - `src/lib/`: plain TypeScript, safe on browser **and** server. No React, no `window`/`localStorage`, no `"use client"`. Import other lib files with relative paths (`./dates`) so tests can load them.
   - `src/hooks/`: React hooks, browser only.
   - `src/components/`: UI components, browser only.
   - `src/app/`: Next.js routes only (pages, layout, `globals.css`, and later `api/`).
   - Elsewhere, import across folders with the `@/` alias (`@/lib/quests`).
   - Name files by what they're about (`dates.ts`), never a catch-all like `shared.ts` or `utils.ts`.
7. **Keep the theme.** Follow the palette in `src/app/globals.css` and the quest color rules in ARCHITECTURE.md. Color never carries meaning alone: always pair it with text or an icon.
8. **Static UI only.** The UI is a static export bundled into the Android app (ARCHITECTURE D17): no server-rendered pages, no Next.js API routes, no `next/image` optimization. Data comes from `/api/v1` at a configurable address.
9. **Accessible by default.** Real labels, visible focus, keyboard support, 44px touch targets, `aria-live` announcements for actions.

## Where changes go

| Change | Where |
|---|---|
| New saved quest field | `Quest` type + default in `decodeQuests` (`lib/quests.ts`), form input in `components/QuestForm.tsx`, display in `components/QuestDetail.tsx` / `QuestIndex.tsx`; later also the DB migration and API validation |
| New quest rule (filters, recurrence, colors) | Pure function in `lib/quests.ts`, called from components |
| Date parsing, formatting or date math | `lib/dates.ts` |
| A new general topic used in several places | A new, specifically named file in `lib/` (plain functions) or `hooks/` (React hooks) |
| Something new shown about a quest | `components/QuestDetail.tsx` (right panel) or `components/QuestIndex.tsx` (left list) |
| New action on a quest (button) | Handler function in `components/QuestSection.tsx`, passed to the panel as an `on…` prop |
| Saving / loading / syncing | `hooks/useJournal.ts`, `hooks/journal.ts` (IndexedDB), `hooks/useSync.ts`, `lib/sync.ts` (pure rules) |
| Look and feel | `app/globals.css` (phone sizes and spacing are in its "Phone layout" section) |
| Phone-only bars, sheet or quest row | `components/PhoneChrome.tsx`, `components/PhoneQuestRow.tsx` |
| Server endpoints | `server/` (Hono and SQLite) |
| Android app settings (name, ID) | `capacitor.config.ts`; native code in `android/` only for native features |

## Docs

- `docs/ARCHITECTURE.md`: vision, design, decisions, roadmap. Update it when a decision changes.
- `docs/TRACKER_TESTING.md`: manual test script for the current features.
- `docs/WALKTHROUGH.md`: teaching walkthrough of the original foundation.
- `docs/briefs/`: handoff briefs for Codex, one per piece of work, plus `TEMPLATE.md`.
- `AGENTS.md`: entry point for Codex; points to this file.

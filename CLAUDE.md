# Quest Log

A personal, all-in-one productivity tool styled after a classic fantasy-MMO quest log. One person uses it for to-dos ("Clean the room") and habits ("Meditate" daily, "Review budget" weekly) on an Android phone and a Windows PC. Data syncs through a small server on the owner's home network and stays usable offline.

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design, decisions and roadmap before any non-trivial change.

## Commands

The package manager is **pnpm** (version pinned in `package.json`). Never use npm or add a `package-lock.json`. Install scripts are off for the packages listed in `pnpm-workspace.yaml`; they ship prebuilt binaries.

| Task | Command |
|---|---|
| Develop | `pnpm dev` |
| Production (what the home server runs) | `pnpm build` then `pnpm start` |
| Unit tests | `pnpm test` |
| Type check | `pnpm typecheck` |
| Lint | `pnpm lint` |

Before calling a change done, run `pnpm test`, `pnpm typecheck`, `pnpm lint` and, for UI or framework changes, `pnpm build`. Check UI changes in the browser preview (`.claude/launch.json`, port 3020, which has its own separate browser storage).

## How we work

- **Tests are agreed first.** Before writing a new test, say what behaviour it protects and why it is worth having, and wait for the owner's OK. Keeping existing tests passing needs no discussion.
- **Summarise every change.** End each piece of work with a short plain-language summary: what changed, why, how it was checked, anything left open.
- **Explain, don't just do.** The owner is learning the codebase; give the reason behind a design choice in a sentence.
- **Ask when a decision is theirs** (new behaviour, data format, look and feel). Pick sensible defaults for purely technical details and mention them.

## Rules for the code

1. **One source of truth.** Store what the user changes; calculate everything else (counts, filtered lists, colours, progress) during render. No duplicate state that can drift.
2. **Additive data changes need no version bump.** A new optional field gets a default when old data is read (see `decodeQuests` in `src/app/quests.ts`) and is added to the API and database as-is. Bump a version only for a breaking change:
   - API: routes live under `/api/v1/…`. Create `/api/v2/…` only when existing clients would break (renamed or removed fields, changed meaning, changed sync rules). Keep v1 working until every device is updated.
   - Local storage: `{ version: 1, quests }`. Same rule.
   - Database: every schema change is a numbered migration file, additive or not.
3. **Validate everything from outside.** Browser storage, imported files, API requests and API responses are untrusted input; decode and check them before use.
4. **Archive, don't delete.** Quests are archived and can be restored. No permanent deletion without an explicit decision from the owner.
5. **Pure logic lives in `src/app/quests.ts`** (or another plain `.ts` module) so it can be unit-tested without a browser. Components display data and call handlers.
6. **Keep the theme.** Follow the palette in `src/app/globals.css` and the quest colour rules in ARCHITECTURE.md. Colour never carries meaning alone: always pair it with text or an icon.
7. **Accessible by default.** Real labels, visible focus, keyboard support, 44px touch targets, `aria-live` announcements for actions.

## Where changes go

| Change | Where |
|---|---|
| New saved quest field | `Quest` type + default in `decodeQuests` (`quests.ts`), form input in `QuestForm.tsx`, display in `QuestDetail.tsx` / `QuestIndex.tsx`; later also the DB migration and API validation |
| New rule or calculation (filters, dates, recurrence, colours) | Pure function in `quests.ts`, called from components |
| Something new shown about a quest | `QuestDetail.tsx` (right panel) or `QuestIndex.tsx` (left list) |
| New action on a quest (button) | Handler function in `QuestSection.tsx`, passed to the panel as an `on…` prop |
| Saving / loading / syncing | `useQuestStorage.ts` (later the sync module, see ARCHITECTURE.md) |
| Look and feel | `globals.css` |
| Server endpoints | `src/app/api/v1/…/route.ts` (planned) |

## Docs

- `docs/ARCHITECTURE.md`: vision, design, decisions, roadmap. Update it when a decision changes.
- `docs/TRACKER_TESTING.md`: manual test script for the current features.
- `docs/WALKTHROUGH.md`: teaching walkthrough of the original foundation.

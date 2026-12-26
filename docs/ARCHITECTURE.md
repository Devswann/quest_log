# Quest Log architecture

Status key: **Built** = in the code today · **Planned** = agreed, not built yet · **Open** = still to decide.

## 1. Vision

Quest Log is one person's all-in-one productivity tool, presented as a fantasy-MMO quest journal.

- **Quests** are to-dos: "Clean the room", "Ship the parcel from the post office". Optional objectives, due date, priority and difficulty.
- **Repeatable quests** are habits: daily ("Meditate"), weekly ("Review budget"), monthly, and other repeating patterns.
- It runs on an **Android phone** and a **Windows PC**, with one shared journal.
- Data lives on a **server at home**, and each device keeps a local copy so the app **works offline** and syncs when it can reach the server.
- The look follows the classic quest-log UI: dark leather index, gold headings, parchment details, red buttons.

Non-goals for now: multiple users, sharing, public hosting, push notifications.

## 2. Big picture

```
 Android phone: Quest Log app (Capacitor)       Windows PC (browser)
 ┌──────────────────────────────┐               ┌──────────────────────┐
 │ Same React UI, bundled in    │               │ Same React UI, loaded│
 │ the APK (static files)       │               │ from the home server │
 │ Local copy + outbox (Ph. 3)  │               │ Local copy + outbox  │
 └──────────────┬───────────────┘               └──────────┬───────────┘
                │   /api/v1 over Wi-Fi (Phase 2–3), Tailscale for anywhere (Phase 4)
                ▼                                          ▼
        ┌────────────────────────────────────────────────────────┐
        │ Home server (Docker on Ubuntu)                         │
        │  ├─ serves the static UI files (`out/`) to browsers    │
        │  └─ /api/v1/*  ──►  SQLite file                        │
        └────────────────────────────────────────────────────────┘
```

The UI is built once as static files (`pnpm build` → `out/`). The Android app carries a copy of them inside the APK; browsers get them from the home server. Both talk to the same `/api/v1` and keep their own offline copy.

## 3. Decisions

| # | Decision | Why | Status |
|---|---|---|---|
| D1 | **SQLite** on the home server, one file | One user, small data. No separate database server to run. Backup = copy one file. Quests are stored as JSON documents (see §6), which gives the flexibility of a NoSQL store with none of the operating cost. | Built |
| D2 | Use Node's built-in `node:sqlite` module; fall back to `better-sqlite3` if it falls short | No extra dependency or native build on Windows. | Built |
| D3 | ~~API lives in the same Next.js app~~ **Revised by D17:** a small Node server in `server/` serves `out/` and `/api/v1`, importing `src/lib` for validation. Framework: **Hono** (owner) | A static export can't contain Next.js API routes. One server process still does both jobs, so deployment stays one container. Hono is small, typed and readable. | Built |
| D4 | **Offline-first**: every device keeps a full local copy and syncs | Tick off a daily on the bus; the app never waits for the server. | Built |
| D5 | **Last write wins per quest**, using `updatedAt`, with a server `revision` counter for "what changed since" | Simple and predictable for one person on two devices. Rare same-quest conflicts lose the older edit, which is acceptable here. | Built |
| D6 | Repeating-quest occurrence IDs are **`<seriesId>.<n>`** (owner): the next after `q7f3` is `q7f3.2`, after `q7f3.3` is `q7f3.4` | If the same daily is completed on two offline devices, both create the *same* next occurrence instead of two. The shared prefix links every occurrence of one habit, which streaks need (Phase 5). | Built |
| D7 | Access over **home Wi-Fi first**, then **Tailscale** for anywhere access and HTTPS | Wi-Fi is quickest to start. The Android app loads from `http://localhost` to avoid mixed content. Android cannot restrict HTTP to an address entered later, so the client limits HTTP to home network hosts. Android 17 also blocks the home network until the user allows it, so the app asks on Connect. Tailscale will provide private remote access. | Built for Wi-Fi, HTTPS planned |
| D8 | A single **access token** (server env var) protects the journal API | Keeps others on the network from reading or changing the journal. The owner enters it once per device. | Built |
| D9 | **Wrapped Android app with Capacitor** (instead of an installable web app) | Owner decision. A real app in the app drawer, installed from an APK; reuses all UI code; reliable on-device reminders via plugins later (Phase 5). Cost: each update means rebuilding and reinstalling the APK. | Built (project); APK build needs Android Studio |
| D10 | Storage and API versions change only for breaking changes; additive fields go straight in | Matches how the data has grown so far without migrations. | Built |
| D11 | **pnpm** is the package manager, version pinned in `package.json` | Owner preference. | Built |
| D12 | Archive instead of delete | Nothing is lost by accident; sync never has to handle deletions. | Built |
| D13 | Run on the home server (Ubuntu Server) with **Docker Compose** | Docker is already installed; one file describes the app, its port and where the database lives; restarts automatically. | Built |
| D14 | Track **streaks** for repeatable quests, as the base for a later **XP system** | Owner wants XP with streak multipliers. A missed day breaks the streak; the quest still rolls forward to one next occurrence (no backlog). | Planned |
| D15 | Code is grouped by **where it can run**: `lib/` (anywhere), `hooks/` and `components/` (browser), `app/` (routes); files are named by topic, never a catch-all `shared.ts` | The Phase 2 server imports `lib/` to validate synced data, so lib must never pull in browser-only React code. Topic names keep files findable as the app grows. | Built |
| D16 | **US English** spelling in code, UI text and docs | Owner preference; one dictionary keeps search and naming consistent. | Built |
| D17 | The UI is a **static export** (`output: "export"`) | Capacitor bundles the same files the server serves. Rule: no page may need a Next.js server to render, and the API address is configurable (the app is not served from the home server). | Built |
| D18 | **Separate phone layout**, sharing state and rules with the PC one | Owner decision after the first phone test: the list comes first, and everything else opens over it. One set of data and handlers in `QuestSection`; only the display differs. Phone dropdowns open bottom sheets that Back closes first. PC dropdowns stay native. | Built |
| D19 | **Phone UI tests with Maestro** on an Android 17 emulator sized like the owner's phone, against a throwaway local server | Owner decision, December 2026. The bugs that escaped unit tests and the browser were all where the app meets Android (local network permission, no focus event on reopening, offline detection). A few end-to-end flows cover those joins; most logic stays in fast unit tests. Maestro finds elements by their visible text and accessibility labels and can tap Android's own prompts; Espresso handles a web view less well. Samsung's own software still needs a check on the real phone before each release. | Built |
| D20 | **Keep API v1 for new repeat patterns** (owner-approved exception to D10). Update the server and both clients together. | Distinct recurrence values prevent older apps from scheduling incorrect dates. An older app rejects the entire reply containing an unknown pattern, saves none of it, keeps local edits queued and retries with "Server unreachable" until updated. Sync then resumes. | Built |
| D21 | **Offer signed Android updates from the home server** on open and return to the foreground. The owner chooses Update or Later and confirms installation with Android. | The APK is public on the LAN. HTTP can lie about availability, so the native plugin checks the package ID, higher version, match to the offer and current signing certificate before handing a private cache file to Android. The release key stays outside the project. | Built |

## 4. Code map (today)

The folder a file sits in says where it can run (D15).

| Folder / file | Role |
|---|---|
| **`src/app/`** | Next.js routes only. |
| `page.tsx`, `layout.tsx` | The single page and HTML shell. |
| `globals.css` | Theme and layout. |
| **`src/lib/`** | Plain TypeScript, safe on browser and server. Unit-tested. |
| `quests.ts` | Quest types, validation and defaults (`decodeQuests`), views, filters, sorting, recurrence, quest kind/color rule, merge. |
| `updates.ts` | Checks published update details and decides whether to offer them. Shared with the server and the release script. |
| `dates.ts` | `YYYY-MM-DD` validation, today's local date, local parsing, display formatting. |
| `ids.ts` | UUID generation and deterministic repeat IDs. |
| `sync.ts` | Last-write-wins comparison, address checks, request batching and response validation/application. |
| **`src/hooks/`** | React hooks, browser only. |
| `useJournal.ts`, `journal.ts` | Journal state, IndexedDB transactions and tab notifications. |
| `useSync.ts` | Sync scheduling, status and notices. |
| `localNetwork.ts` | Asks Android 17 and later for permission to reach the home network (native side: `LocalNetworkPlugin.java`). |
| `useAppUpdate.ts` | Checks for an offer using `lib/updates.ts`. `AppUpdatePlugin.java` downloads, verifies and opens the installer. |
| `useToday.ts` | Today's local date, kept fresh. |
| `usePhoneLayout.ts` | Whether the phone layout is in use. |
| `useBackButton.ts` | Makes Back close the screen on top before leaving the app. |
| **`server/`** | Home server: static files + `/api/v1` (Phase 2, D3). |
| **`.maestro/`** | Phone UI tests (D19): one flow per file, shared steps in `common/`, server checks in `scripts/`. The update flow is in `update/` because it needs a second build. Run by `scripts/android-ui-tests.mjs`. |
| `scripts/release-android.mjs` | Builds, checks and publishes a signed phone release (D21). |
| **`android/`** | Generated Android project (Capacitor). Change settings in `capacitor.config.ts`; edit files here only for native features. |
| **`src/components/`** | UI, browser only. |
| `QuestSection.tsx` | Top-level client component. Holds interface state (selection, filters, editor, undo) and every action handler. |
| `QuestIndex.tsx` | The grouped quest list; on a PC, also the views and filters above it. |
| `QuestFilterFields.tsx` | Search, filters and sorting, shared by the PC panel and the phone's Options sheet. |
| `QuestDropdown.tsx` | Displays the same choices in a native PC select or through a phone menu button. |
| `PhoneQuestRow.tsx` | One quest in the phone list, with the circle that completes it. |
| `PhoneChrome.tsx` | The phone layout's bars, menu and Options sheet. |
| `QuestDetail.tsx` | Quest details and actions; empty state. Right panel on a PC, full screen on a phone. |
| `QuestForm.tsx` | Create/edit form. |
| `QuestCalendar.tsx` | Date picker, month calendar, and the phone calendar with a day list. |
| `HomeServer.tsx` | Connection controls shared by desktop and phone. |
| `QuestBackup.tsx` | JSON export/import with preview. |
| `UndoNotice.tsx` | Undo banner. |

IndexedDB feeds `useJournal`. The list and details derive from its quests. Actions in `QuestSection` save changed quests and queue uploads together. Sync writes server results directly to IndexedDB and reloads the journal.

## 5. Data model

### Quest (Built, with Planned additions marked)

| Field | Type | Notes |
|---|---|---|
| `id` | string | Stable identity. New series start with a UUID. Successors increment the final numeric suffix, starting at `.2` (D6). |
| `questName` | string ≤100 | Required. |
| `description` | string ≤5000 | Optional (may be empty), so "Clean the room" needs only a name. The Description heading is hidden when empty. |
| `section` | string ≤50 | Grouping; blank becomes "Personal". |
| `icon` | one of the quest icons | Unicode emoji, no game artwork. |
| `isComplete` | boolean | |
| `objectives` | `{ id, description, isComplete }[]` ≤50 | Quest can't complete until all are done. |
| `dueDate` | `YYYY-MM-DD` \| null | Local calendar date. |
| `priority` | low \| normal \| high | What to do first. |
| `difficulty` | easy \| medium \| hard \| null | Drives the color of one-off quests. Optional; old data → null. |
| `isArchived` | boolean | |
| `recurrence` | none \| daily \| weekly \| monthly \| weekdays \| interval | All repeats require a due date. |
| `repeatDays` | number[] \| null | For weekdays, 1 to 7 unique integers in ascending order from 0 (Sunday) to 6 (Saturday). Otherwise null, including old data. |
| `repeatEvery` | number \| null | For interval, a whole number from 2 to 7 days. Otherwise null, including old data. |
| `nextOccurrenceId` | string \| null | Successor of a completed repeating quest. |
| `createdAt` | ISO timestamp | UTC with milliseconds. Old data → `1970-01-01T00:00:00.000Z` (unknown). |
| `updatedAt` | ISO timestamp | Set on every change and used by sync (last write wins, D5). Old data → `1970-01-01T00:00:00.000Z`, so any real edit beats it. |
| `importedAt` | ISO timestamp \| null | When the quest came from a backup import; shown as an "Imported" label (owner). Old data → null. |

Validation and defaults live in `decodeQuests`. The server uses the same function, so client and server agree on what a valid quest is.

### Recurrence (Built)

Completing a repeating quest keeps it as history and creates one new occurrence: same fields, unchecked objectives, next date from the later of its due date or today. Monthly dates clamp to month end. No backlog is created for missed days.

The first due date can fall on any weekday. For chosen days, take the first selected weekday strictly after the later of the due date and today. For intervals, add the selected number of days to that same starting date. Both calculations use UTC calendar dates.

### Implementation notes (Built)

- Dates: validation works in UTC; display and "today" use the device's local date. Stored dates are parsed as `YYYY-MM-DDT00:00:00` (local) for display to avoid off-by-one shifts.
- Views: Today/Upcoming/Overdue show only unfinished, unarchived quests. The calendar shows only dated, unarchived quests.
- `nextOccurrenceId` stops a reopened-then-recompleted occurrence from creating a second successor. To end a series, set the active occurrence to "Does not repeat" or archive it.
- A completed quest reopens automatically if an objective is unchecked or an unfinished one is added.
- Import merge keeps the existing quest when IDs match; replace needs explicit confirmation. Undo import remembers only affected IDs and their previous values in memory until refresh or the next import. Undo archive remembers only the last archived ID.
- Limits: 10,000 quests per journal, 5 MB import file, 50 objectives of ≤200 characters.

## 6. Server and database (Built)

The server lives in `server/` (D3, revised): it serves the static UI in `out/` and the API below.

SQLite file at the path in `QUEST_LOG_DB` (default `./data/quest-log.db`, git-ignored).

```sql
-- migrations/001_init.sql
CREATE TABLE quests (
  id          TEXT PRIMARY KEY,
  data        TEXT NOT NULL,      -- the whole quest as JSON
  updated_at  TEXT NOT NULL,      -- copy of data.updatedAt, for conflict checks
  revision    INTEGER NOT NULL    -- server counter value when last written
);
CREATE INDEX quests_revision ON quests(revision);
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL); -- e.g. current revision, schema version
```

Storing each quest as a JSON document means new optional fields need **no database migration**, only a default in `decodeQuests`. Migrations are numbered SQL files, applied once at startup and recorded in `meta`.

### API v1

Except for health, app updates and CORS preflight, requests require `Authorization: Bearer <token>`. The server requires `QUEST_LOG_TOKEN` at startup and compares fixed-length token digests in constant time. Set `QUEST_LOG_CORS_ORIGINS` to a comma-separated list of origins (default `https://localhost,http://localhost`). CORS allows `Authorization` and `Content-Type`.

| Method & path | Purpose |
|---|---|
| `GET /api/v1/health` | Returns `{ ok: true, version }` with the package version. No token needed. |
| `GET /api/v1/update` | Published phone version as `{ "version": "1.1.0" }`. No token. Returns 404 without a publication. |
| `GET /api/v1/update.apk` | Streams the APK selected by the same manifest. No token or file name parameter. Returns 404 without a publication. |
| `POST /api/v1/sync` | Body `{ since: number, changes: Quest[] }`. Server applies each change if its `updatedAt` is newer than or equal to the stored one, then returns `{ revision, journalId, quests, ignored }`. Quests include changes after `since` plus the server copy for each ignored older edit, once per ID. |
| `GET /api/v1/export` | Full journal in the existing backup format. |

Send `{ since: 0, changes: [] }` to download everything. Each accepted write advances the revision once, including equal timestamps. The writes, revision counter and response query share one transaction. Invalid JSON, revisions or quests return 400, failed authentication returns 401, and sync bodies over 5 MB return 413. Migration 002 stores a random journal ID in meta. Backup assigns the copy a fresh ID after VACUUM INTO.

## 7. Offline sync client (Built, Phase 3)

Full plan: [docs/briefs/phase-3-sync-client.md](briefs/phase-3-sync-client.md).

- The journal uses **IndexedDB**. Old localStorage data stays untouched. Each edit saves the quest and adds its ID to an **outbox** in one transaction. There were no real journals to move, so devices start fresh (owner).
- Sync runs on open, on returning to the app or window, on reconnecting, 2 seconds after edits, and every 2 minutes while visible. It sends the outbox and `lastRevision`, then applies what comes back, except for quests edited since the request was sent.
- Requests carry about 1 MB of changes at a time. Each response is validated, then committed only if the stored connection and cursor still match. Unsent and newly edited quests stay queued. BroadcastChannel tells other tabs to reload. Added order uses creation time, then ID.
- Requests time out after 10 seconds. Retries back off from 5 seconds to 5 minutes. A rejected token stops retries until changed. Disconnect forgets credentials and queues the journal. The untouched starter stays local and disappears on first success.
- Undo completion archives an untouched successor and clears the link. Completing again restores the same ID with unchecked objectives and a fresh date. Both quests share an edit time newer than either prior version, so Undo can recognize another untouched successor.
- The footer or phone Options sheet shows the state in words: "Synced", "3 changes waiting", "Offline", "Server unreachable".

How the problems found in the Phase 2 review are solved:

| Problem | Solution |
|---|---|
| A late offline completion reopens a finished daily | A generated next occurrence gets the "unknown" 1970 `updatedAt`, so any real edit beats it. |
| A slow clock makes a new edit look old | An edit's time is always later than the version it was made from. |
| The server ignores an older edit silently | It returns its own copy and lists the ignored IDs. The device shows a short notice (owner). |
| Replace and Undo import would bring back or lose quests | Nothing is removed: quests not in the file, or added by an undone import, are archived (owner). |
| Restoring a backup rewinds the revision counter | Each backup file gets a new `journal_id`. A device that sees a new one uploads everything again, and the newest copy wins. |

Known limits: when a newer edit made elsewhere replaces one that had already synced, no notice appears. Until HTTPS (Phase 4), the PC can't open the page while the server is down, though an open page keeps working.

## 8. Hosting at home (Built for home Wi-Fi, remote access planned for Phase 4)

- The home server runs **Ubuntu Server with Docker**. The build stage runs `pnpm build` and `pnpm build:server`. The Node 24 runtime contains `out/` and `dist/server.mjs`, including the SQL migrations. Hono listens on `0.0.0.0` at `PORT` (default 1337). Compose publishes host port `QUEST_LOG_PORT` (default 1337), mounts `./data:/data`, reads the token from `.env`, and restarts unless stopped. The container runs as an unprivileged user (ID 1000) with a read-only file system, no extra Linux capabilities, and write access only to `/data`. The port is published on IPv4 only. See [setup and restore instructions](../README.md#run-the-home-server).
- Phase 2–3: devices open `http://<server-ip>:1337` on home Wi-Fi.
- Phase 4: install Tailscale on the server, phone and PC. `tailscale serve` gives the server an HTTPS address that works from anywhere, privately. The Android app and the PC browser then use that address.
- Updating: pull the code on the server, then `docker compose up -d --build`.
  - Phone releases are independent of server builds. The server reads `updates/update.json` beside the database and selects `updates/<version>.apk` from its validated version. The release script stages the APK over SSH, then the container writes it as UID 1000 and replaces the manifest last. A check spanning two releases fails safely if the APK differs from the offer. See [Releasing the Android app](../README.md#releasing-the-android-app).
- Backups (owner): nightly via cron, the server's `backup` command writes a consistent copy with SQLite's `VACUUM INTO` and keeps the 14 newest; plus manual JSON export from the app. A second copy goes to the owner's PC (planned, set up at deployment).

## 9. Theme and quest colors (Built)

Palette variables live at the top of `globals.css` (`--gold #ffd100`, leather and parchment tones). Quest colors follow the classic game convention:

| Quest kind | Color | Value (`--quest-*` in `globals.css`) |
|---|---|---|
| One-off, easy | Green | `#40c040` |
| One-off, medium, or no difficulty set | Yellow | `#ffd100` |
| One-off, hard | Red | `#ff4a3a` |
| Repeatable (daily, weekly, monthly, any repeat) | Blue | `#3fa9ff` |

- Repeatable quests are blue whatever their difficulty; their difficulty still shows as a text label.
- In the index, the quest name is colored and a 3px stripe marks the left edge; the selected row keeps the stripe but uses light text for contrast on its gold highlight.
- On the parchment panel, a dark leather badge shows the color with "!" (one-off) or "↻" (repeatable) and the label, so the bright colors keep their contrast on the light background.
- Color never stands alone: difficulty and "Daily"/"Weekly" also appear as text.
- The rule is a pure function in `quests.ts`: `questKind(quest)` → `"easy" | "medium" | "hard" | "repeatable"`, mapped to a `quest-kind-*` CSS class. `questKindLabel(quest)` gives the matching text ("Daily · Hard", "Easy", "Quest").

### Phone layout (Built)

Used at 700px wide or less, and on a phone held sideways. The media query is written twice, in `globals.css` and `usePhoneLayout.ts`; keep them the same.

- **The quest list fills the screen.** The view is a dropdown in the top bar. Search, filters, sorting, backup and Home server controls are in the Options sheet, and a gold dot plus a "Filters on" line show when filters hide quests. The bottom bar has Quests, New quest and Calendar.
- **One tap on the circle completes a quest**, with Undo for 8 seconds. With unfinished objectives, the circle shows progress (1/3) and opens the quest instead. Undo also takes back the next occurrence that completion created, unless it has been changed.
- **Sizes:** names 15px, body 14px, nothing under 12px, tap areas at least 44px.
- **Less decoration:** no frames, emblem or reward text. Quest colors, gold titles, leather and parchment stay. The circle takes the place of the colored stripe.
- **Back** closes the screen on top. `useBackButton` gives each open screen a browser history entry, and `MainActivity.java` passes Android's Back button to the page.

## 10. Roadmap

Tests for each phase are proposed and agreed with the owner before they're written.

**Phase 0 — Housekeeping** (done)
- Switched to pnpm: `pnpm-lock.yaml`, version pinned, docs updated.
- Removed unused `required`, `sass`, `autoprefixer` and `tailwind.config.js`. Tailwind itself stays: `globals.css` uses its base CSS reset, and removing it would change the look.
- `eslint-config-next` aligned with `next` (15.4.3).
- Component split and these docs committed.

**Phase 1 — Quest kinds and colors** (done)
- `difficulty` field with form input, label and index filter (including "Not set").
- Color rules from §9 in the index and details.
- Optional description.

**Phase 2 — Server and database** (done)
- Brief: [docs/briefs/phase-2-server.md](briefs/phase-2-server.md), built by Codex.
- `createdAt`/`updatedAt` fields; `<seriesId>.<n>` occurrence IDs (D6).
- SQLite setup and migrations, `/api/v1/health`, `/sync`, `/export`, token check.
- `Dockerfile` and `docker-compose.yml`; run on the home server over Wi-Fi.

**Phase 3 — Offline sync client** (done)
- Brief: [docs/briefs/phase-3-sync-client.md](briefs/phase-3-sync-client.md), built by Codex.
- IndexedDB store, outbox, sync triggers, status in the footer, Home server panel, replaced-edit notice, "Imported" label.

**Android app shell** (done, ahead of Phase 2)
- Static export, Capacitor 9 Android project, `android:sync` / `android:open` scripts.
- Building the APK needs Android Studio on the PC (see README). First installed on the owner's phone in December 2026.
- Known gaps until later phases: **Export backup is expected not to work inside the app** (Android's web view ignores browser downloads; not yet tested on the phone), to be fixed with the Filesystem/Share plugins; Georgia isn't on Android, so headings use the phone's serif font.

**Phase 4 — Remote access and app polish**
- Tailscale HTTPS so the app syncs from anywhere.
- App icon and splash screen in the quest-log style; backup export via Share.

**Phase 5 — Habits**
- **Built:** Repeat every 2 to 7 days or on chosen weekdays (Mon/Wed/Fri).
- Streaks: consecutive on-time completions per habit; a missed occurrence resets it. All occurrences of one habit share the ID prefix from D6, so no extra field is needed.
- Reminders and notifications (later).

**Phase 6 — XP** (idea)
- XP per completed quest, with multipliers for daily streak milestones. Rules to be designed with the owner.

## 11. Answered questions

| Question | Answer | Where it went |
|---|---|---|
| Home server OS, Docker? | Ubuntu Server, Docker installed | D13, §8 |
| What are "repetition quests"? | Every 2 or 3 days, every Mon/Wed/Fri, etc. | §5 `recurrence`, Phase 5 |
| Optional description? | Yes | §5 `description`, Phase 1 |
| Missed daily: roll forward or break a streak? | Track streaks, leading to an XP system with streak multipliers | D14, Phases 5–6 |
| Replace import once devices sync? | Archive quests that aren't in the file, and mark imported ones | §5 `importedAt`, §7 |
| Tell the user when a newer edit replaces theirs? | Yes, a short notice | §7 |
| Existing journals to move in Phase 3? | None yet | §7 |

## 12. Open questions

None right now. Data-format questions are raised as each phase reaches them.

# Brief: Phase 3, offline sync client

- **Branch:** `phase-3-sync-client` (created by Claude from `master`)
- **Agent / model:** Codex, global default
- **Status:** Agreed with owner (December 15, 2026; undo test and decision 12 added December 18)

## Goal

The phone and the PC show the same journal. Every change saves on the device first, so the app works without a connection, and syncs with the home server when it can be reached.

## Context to read first

- `CLAUDE.md`, `AGENTS.md`, and `docs/ARCHITECTURE.md` §3 (D4–D10, D17), §5, §6, §7.
- `src/hooks/useQuestStorage.ts`, `src/components/QuestSection.tsx`, `src/components/QuestBackup.tsx`, `src/lib/quests.ts`, `src/lib/sync.ts`, `server/app.ts`, `server/db.ts`, `tests/server.test.mjs`.

## Decisions already made

Don't reopen these. If one turns out to be impossible, stop and report.

**From the owner**

1. **Replace import archives.** Quests missing from the imported file are archived, never removed. This applies whether or not the device is connected to a server.
2. **Imported quests are marked.** Quests gain an optional `importedAt` field, shown as an "Imported" label.
3. **Replaced edits get a short notice** on the device whose edit lost, for example: "Kept the newer version of “Clean the room” from another device."
4. **There are no existing journals to move.** Start with an empty IndexedDB journal plus the starter quest. Don't read, migrate or delete the old `localStorage` key.

**Technical**

5. **An edit always beats the version it was made from.** Use a pure `editTime(previous, now)`: the later of `now` and `previous + 1 ms`. This keeps a slow device clock from making a fresh edit look old.
6. **A generated next occurrence gets `updatedAt` = `1970-01-01T00:00:00.000Z`** (`createdAt` stays `now`). It's a suggestion, so any real edit or completion of that occurrence beats it. Without this, a late offline completion reopens a finished daily. Claude checked this fix against the server.
7. **The server decides conflicts.** The device applies whatever the server returns, except for a quest edited locally after the request was sent.
8. **Additive API change, still v1:** no client uses the API yet.
9. **Order:** the journal is sorted by `createdAt`, then `id`, wherever array order matters ("Added order").
10. **Android loads from `http://localhost`** (`androidScheme: "http"`). A page on `https://localhost` can't call a plain-HTTP server (mixed content). The owner's phone has only a test install with throwaway quests, so changing its storage origin loses nothing that matters.
11. **Undoing a completion must survive sync.** Today `undoCompletion` removes the untouched next occurrence, but a quest that was already uploaded can't be removed. Instead, archive that occurrence with a new edit time and clear the completed quest's `nextOccurrenceId`. When `completeQuest` then finds the next ID already in the journal and archived, it restores that quest with a fresh date and unchecked objectives. Decision 6 also changes the timestamp `undoCompletion` uses to recognize an untouched occurrence.
12. **A restored next occurrence is a real edit.** When `completeQuest` restores an archived occurrence (decision 11), it can't use the 1970 time from decision 6: the archived copy on the server would win and hide the quest again. Give the completed quest and the restored occurrence the same new edit time, later than both earlier versions. `undoCompletion` then treats the next occurrence as untouched when its `updatedAt` is the 1970 time **or** equals the completed quest's `updatedAt`, so completing and undoing can be repeated. Keep the 1970 time in one named constant.

## What to build

### 1. Quest rules (`src/lib/`)

- Add `importedAt: string | null` to `Quest`. `decodeQuests` defaults it to `null` and validates it like the other timestamps. New quests and next occurrences get `null`.
- Add `editTime` (decision 5) and use it for every change to an existing quest, including `completeQuest`. Apply decision 6 in `completeQuest`.
- Pure import functions that return only the quests that changed:
  - **Merge:** adds the file's quests whose IDs aren't in the journal, with `importedAt` = now and their own `updatedAt` kept.
  - **Replace:** quests in the file take the file's content, with `importedAt` = now and a new edit time. Quests not in the file are archived with a new edit time; ones already archived are left alone.
  - **Undo:** quests the import changed return to their earlier content with a new edit time. Quests it added are archived. Everything else stays untouched, including changes that arrived by sync.
- Keep the 10,000-quest limit, counting quests that Replace archives.

### 2. Server (`server/`)

- `POST /api/v1/sync` also returns:
  - `ignored`: the IDs of changes the server rejected as older. `quests` must include the server's copy of each, even when its revision is not after `since`. No quest appears twice.
  - `journalId`: identifies this copy of the database.
- Add `002_journal_id.sql`, which stores a random `journal_id` in `meta`.
- The `backup` command gives the backup file a **new** `journal_id` after `VACUUM INTO`. Restoring a backup then tells every device that the revision counter went back. The README restore steps don't change.

### 3. Sync rules (`src/lib/sync.ts`, or a second topic-named file if it grows)

Pure functions with no network or storage, so tests can run two simulated devices:

- **Build a request** from the quests waiting to upload and `lastRevision`. Keep each request under about 1 MB; send the rest in further rounds.
- **Validate a response**, using `decodeQuests` for the quests.
- **Apply a response:** returns the quests to save, the uploads that are finished, the new `lastRevision`, and the quests that need a notice.
  - An upload is finished only if the quest's `updatedAt` still equals the one sent.
  - A notice is needed when an ignored change differs in content from the server's copy. Never show one for a generated next occurrence (decision 6).
- **Full resync:** when `journalId` changed, or `revision` is lower than the stored `lastRevision`, set `lastRevision` to 0 and mark every quest for upload. Newest still wins.
- **Check a server address:** accept `https://` for any host. Accept `http://` only for home-network hosts: private IPv4 ranges, `100.64.0.0/10` (Tailscale), `localhost`, names without a dot, and `.local`, `.lan` or `.home.arpa`. Store only the origin.

### 4. Device storage and syncing (`src/hooks/`)

Replace `useQuestStorage.ts` with a journal hook and a sync hook, named by topic.

- **IndexedDB** through the `idb` package: quests, the outbox (IDs waiting to upload), and settings (server address, token, `journalId`, `lastRevision`).
- Components pass changed quests to one save function. It writes the quests and their outbox entries in **one transaction**. Quests that arrive by sync are saved without an outbox entry.
- Save a sync result in one transaction, and only if the stored `lastRevision` and `journalId` still match the ones the request used. Otherwise drop the result and sync again. This keeps two open tabs safe. Use `BroadcastChannel` to tell other tabs to reload the journal.
- Don't depend on browser features that need HTTPS (`navigator.locks`, `crypto.subtle`, service workers). The PC opens the app over plain HTTP.
- Keep today's safety rule: if storage can't be read or written, show the warning, stop saving, and don't sync.
- **The starter quest:** never upload it while it's untouched, and remove it from the device after the first successful sync if it's still untouched.
- **When to sync:** on open, on window focus, when the connection returns, 2 seconds after an edit, and every 2 minutes while visible. Run one sync at a time, with a 10-second timeout. After a failure, wait longer between tries, from 5 seconds up to 5 minutes. Stop retrying when the token is rejected, until it's changed.

### 5. Interface (`src/components/`, `src/app/globals.css`)

The phone has its own layout (ARCHITECTURE §9), added after this brief was first written. Everything below must work in both:

- On a phone, the Home server button and the sync status go in the Options sheet (`PhoneSheet` in `QuestSection.tsx`), because the footer is hidden. "Access token rejected" and "Server unreachable" must also be noticeable from the quest list.
- If the Home server panel covers the screen, count it in the depth passed to `useBackButton`, so Back closes it.
- "Imported" also appears in `PhoneQuestRow.tsx`.

- **Home server panel**, opened by a "Home server" button beside the backup buttons:
  - Address and access token fields, with **Connect**, **Sync now** and **Disconnect**.
  - When the app is served by the home server, fill in the address from the page. Don't do this in the Android app or in development.
  - The token uses a password field, and is never logged or shown again.
  - Connecting merges both journals. Say so in the panel.
  - Disconnect keeps the quests on the device and forgets the token. Every quest except an untouched starter is marked for upload, ready for the next connection.
- **Footer status**, always as text: "Saved on this device" (no server set), "Syncing…", "Synced", "3 changes waiting", "Offline", "Server unreachable", "Access token rejected". Announce only problems and recovery through `aria-live`, not every sync.
- **Replaced-edit notice** (decision 3), which can be dismissed and groups several quests into one message.
- **Imported label:** "Imported" in the list's detail line, and "Imported December 15, 2026" in the quest panel.
- **Import wording:** update the preview, the Replace warning and the undo notice to match the new behavior.
- **Open edit form:** a sync must not close the form or erase what's typed. On save, apply the form's fields to the quest's **current** version, not the one from when the form opened.
- Update the page note under the window, which says the journal stays in this browser. Keep the theme, 44px targets, labels and keyboard support.

### 6. Android

- `capacitor.config.ts`: `androidScheme: "http"` (decision 10), with a comment giving the reason.
- Allow plain HTTP with a `network_security_config.xml` referenced in the manifest. Android can't limit this to an address typed in later, so the address check in part 3 is the real limit. Say so in a comment.
- Set `android:allowBackup="false"`, so the access token isn't copied into the phone's cloud backup. The journal comes back from the home server.

### 7. Docs

- `README.md`: connecting a device; opening the app at the server's address on the PC; that restoring a server backup recovers lost data but doesn't undo edits devices still hold; and the `QUEST_LOG_CORS_ORIGINS` value needed for development on port 3020.
- `docs/ARCHITECTURE.md`: mark what's built, and correct anything that differs.
- `docs/TRACKER_TESTING.md`: manual steps for connecting, going offline and conflicts.
- `CLAUDE.md`: the "Saving / loading / syncing" row.

## Tests (agreed with the owner)

Write only these four. Tests 1 to 3 go in a new test file, and each simulates two devices with the pure sync functions, talking to the real Hono app and a temporary database. Test 4 goes in `tests/storage.test.mjs`, beside the other completion tests. Update existing tests only where a signature or a decided behavior changed, and list each one in your report.

1. **Finished dailies stay finished.** The PC completes a daily and its next occurrence. The phone, offline since before that, then completes the first one and syncs. The next occurrence stays completed on both. *Protects:* the bug found in the Phase 2 review.
2. **Both devices end up the same.** Edits to the same quest settle on one version on both devices; a device with a slow clock can still edit a quest it has seen; a rejected edit is replaced by the server's copy and reported for the notice. *Protects:* devices silently disagreeing.
3. **Offline edits are never lost.** Changes stay waiting after a failed sync, and sending them twice is harmless. An edit made while a sync is running survives the response and is sent next time. *Protects:* offline use.
4. **Undoing a completion puts the quest back.** Complete a repeating quest with checked objectives, then undo: everything about it matches the original except a later `updatedAt`, and its untouched next occurrence is archived. Completing it again restores that same occurrence (same ID, not archived, objectives unchecked) without a duplicate, and undoing again still works. A next occurrence that was edited stays exactly as it is when the completion is undone. *Protects:* a mistaken tap on the phone losing or duplicating quests.

The owner did not choose a test for imports and restored backups. Build that behavior, don't add tests for it, and describe in your report how you checked it.

## Checks before reporting done

- `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm build:server`.
- Start the server with a test token and a temporary database, and confirm that two sync requests and a backup work. Then stop it and delete the data.

Claude checks two browsers side by side, offline use, imports, a restored backup and Docker during review. Claude also builds the Android app and checks it on the owner's phone.

## Out of scope

- Opening the PC page while the server is down. That needs a service worker, which needs HTTPS (Phase 4). A page that's already open keeps working.
- Tailscale and HTTPS setup, the app icon, and fixing Export backup inside the Android app (Phase 4).
- A filter for imported quests, new repeat patterns, streaks and XP.
- Field-by-field merging, conflict history and permanent deletion.

## Report back

What was built, files changed, deviations and why, check results with any errors, how imports and restored backups were checked, and open questions.

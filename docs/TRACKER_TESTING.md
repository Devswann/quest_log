# Test the expanded Quest Log

Use `pnpm dev` for development, or `pnpm build` followed by `pnpm start` for production. Each origin has separate IndexedDB storage. Use separate browser profiles to simulate two devices.

## A useful testing sequence

1. Create a high-priority quest with two objectives, a compass icon and today's date. Give it a section such as Learning. Check one objective: the index should show 1/2 and a half-filled bar. Completion should remain disabled until both objectives are done.
2. Create separate quests dated yesterday and tomorrow. Today, Overdue and Upcoming should show only their unfinished, unarchived matches. Overdue uses text as well as color. Completed quests should leave all three date views.
3. Search for text found only in an objective. Combine it with section, icon and priority filters. Try each sort order and Reset search & filters. Sorting stays grouped by section.
4. Archive a quest, then use Undo archive. Archive it again, refresh, open Archive and Restore quest. Its objectives, due date, priority and completion status should survive.
5. Export a backup and inspect the downloaded JSON. Import it back: the preview should report matching IDs, and merge should leave your existing quests intact. Import `tests/fixtures/quest-backup.json` to check older-format migration; it adds one sample Testing quest.
6. Export before testing replacement. Choose Replace in the import preview. Confirm missing quests move to Archive and imported quests show an Imported label and date. Add another quest, then undo the import. The extra quest should stay, additions from the file should be archived and earlier content should return. Invalid JSON should leave the journal unchanged.
7. Create a daily quest with a date and an objective. Complete it: one completed occurrence should remain, and one future quest should appear with its objective unchecked. Reopen and recomplete the old occurrence: no extra successor should be created.
8. Try weekly and monthly repeats. January 31 advances to February 28 (29 in a leap year); subsequent monthly dates use that clamped day. Completing an overdue quest advances from today's date, producing one future occurrence rather than a backlog. To stop repeating, edit the active occurrence to Does not repeat.
9. Create quests with each difficulty and one with Daily repeat. In the index, easy is green, medium or not set is yellow, hard is red and the daily is blue, each with a text label. The detail badge shows the same color and label. A quest saved with only a name shows no Description heading. Filter by difficulty, including Not set.
10. Reload and verify content, archive status, priority, recurrence and objective progress. Filters intentionally reset after refresh. Try keyboard-only navigation, narrow mobile width and large text zoom.
11. Set a future Friday due date and select On chosen days. Friday should be selected. Clear it and try saving with no days, then select Monday, Wednesday and Friday. Save and complete the quest. The next date should be Monday.
12. Choose Every few days. Check that the choices run from 2 (the default) through 7. Pick 3 and set a future date. Save, reopen and complete the quest. The next date should be three days after the due date.

## On a phone

1. The quest list should fill the screen. Switch views with the dropdown at the top left.
2. Tap a circle to complete a quest, then tap Undo. For a daily quest, tomorrow's copy should appear and then disappear again.
3. A quest with unfinished objectives shows progress in its circle. Tapping it should open the quest, not complete it.
4. Open Options, set a filter and tap Done. A gold dot and a "Filters on" line should show, and Clear should bring every quest back.
5. Press Back from Options, an open quest, the edit form and the calendar. Each press closes one screen; from the list, Back leaves the app.
6. Add a quest. The keyboard shouldn't hide the box you're typing in.
7. Archive a quest from its ⋮ menu, then tap Undo.
8. Turn the phone sideways. The phone layout should stay.
9. Open Priority in Options. The bottom sheet should focus and check the current choice. Press Back to return to Options, then reopen Priority and choose High. Tap Done and check that only high-priority quests show. In a half-filled new quest, open Repeat and press Back. The draft should stay intact.
10. At 360px wide, check that all seven weekday buttons fit in one row and that selected days are underlined. Switch to Every few days and choose Every 3 days from the bottom sheet. Save and check the repeat label in the list and details.

## Android updates

Use an emulator and a throwaway server. Put a higher-version APK signed with the installed app's key at `updates/<version>.apk` beside the test database, then write `updates/update.json` with that version, for example `{"version":"1.1.1"}`.

1. Open the connected app. Check the version at the top, tap Later and confirm the offer stays hidden until the app returns to the foreground.
2. Tap Update, allow installs from Quest Log if asked, watch progress and confirm Android's installer. Reopen the app and check that quests and the connection survived. The same or an older version should produce no banner.
3. With a newer offer, substitute a truncated file, another package or a differently signed build. Expect Retry without an installer. Cancel a valid install and check the Samsung Auto Blocker reminder.
4. Disconnect, stop the test server or remove the manifest. Opening the app should show no update message. Check the PC browser never offers an APK.

## Sync on two devices

1. Use a disposable local server and test token. Open its page on the PC and choose Home server. On the phone use Options → Home server. Check the suggested PC address, enter the phone address and connect both devices. Verify both journals merge and the untouched starter disappears.
2. Leave both pages open. Take the phone offline, edit a quest and check Offline in Options. Reconnect and use Sync now on the PC. Verify the edit appears and both report Synced.
3. With both devices synced, disconnect the phone from Wi-Fi. Edit one quest there, then edit the same quest later on the PC. Sync the PC before reconnecting the phone. Check that the phone shows the newer PC version and a dismissible notice.
4. Keep an edit form open while the other device archives that quest. Sync and verify the draft survives. Saving should keep the archived state.
5. On the phone, switch to another app, edit a quest on the PC, then return to Quest Log. The edit should appear within a few seconds.
6. Enter a wrong token and check Access token rejected on the phone list. Correct it, stop the server and try Sync now. Check Server unreachable, restart the server and verify recovery. Disconnect and confirm local quests remain.

## How the implementation works

`quests.ts` owns the data model, migration/validation, date views, search/sort logic and recurrence transition. This allows automated tests to cover the rules without needing a browser.

`QuestIndex.tsx` derives grouped results and progress from the quest array. All related filter choices live in one small filters object. Counts, percentages, date categories and grouped arrays are calculated instead of stored separately.

`useJournal` supplies the journal to `QuestSection.tsx`. Archiving changes `isArchived`; restoring clears it. Priority and recurrence are saved fields, while the editor and undo choices remain temporary interface state. Undo archive stores only the most recent quest ID. Undo import needs only the previous values of affected quests.

`QuestBackup.tsx` validates the selected file before previewing it. Merge preserves current IDs; replacement is an explicit checkbox and confirmation. Export writes version 1 JSON. Imported changes enter the same outbox as edits.

Recurring completion keeps history and records the successor ID on the completed quest. That stored link prevents duplicates when an old occurrence is reopened. The successor resets its own link and objective checkboxes, so it can continue the series.

## Verification recorded during implementation

Automated coverage includes storage compatibility, invalid fields, date views, combined filters, sorting, recurrence across year boundaries/leap years/month ends, duplicate successor prevention, objective gating, archive exclusion and merge behavior. Browser checks cover a new recurring quest, high priority, an objective saved from the draft input, completion gating, next occurrence/date, Upcoming, objective-text search, archive/undo, import preview/merge, and persistence after refresh. Export activation was observed; automated capture of the downloaded file timed out in the in-app browser, so check the actual download in your normal browser. Narrow browser layout was inspected with no horizontal overflow. Full screen-reader validation remains a separate review.

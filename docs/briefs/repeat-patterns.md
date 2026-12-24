# Brief: Repeat on chosen days, or every N days

- **Branch:** `repeat-patterns` (created by Claude from `phone-menus`)
- **Agent / model:** Codex, `gpt-6.3-astra`, medium reasoning (owner)
- **Status:** Agreed with owner (December 24, 2026)

## Goal

A quest can repeat on the weekdays the owner picks (Mon, Wed, Fri) or every 2 to 7 days, as well as daily, weekly and monthly. This is the first part of roadmap Phase 5.

## Context to read first

- `CLAUDE.md`, `AGENTS.md`, `docs/ARCHITECTURE.md` §3 (D5, D6, D10), §5, §10.
- `src/lib/quests.ts` (`Recurrence`, `nextQuestDate`, `completeQuest`, `questKindLabel`, `decodeQuests`), `src/lib/dates.ts`, `src/components/QuestForm.tsx`, `src/components/QuestDetail.tsx`, `tests/storage.test.mjs`.

## Decisions already made

Don't reopen these. If one turns out to be impossible, stop and report.

**From the owner**

1. **Two new choices in Repeat**, after Monthly: "On chosen days" and "Every few days".
2. **Every N days allows 2 to 7.** Seven matches Weekly, which is harmless.
3. **The next date follows the existing rule.** Count from the later of the due date and today. Chosen days: the first chosen weekday strictly after that date. Every N days: that date plus N.
4. **Older app versions stop syncing safely until updated; the API stays v1.** An older app rejects a whole sync reply that contains a repeat type it doesn't know. It saves nothing from the reply, keeps its own changes queued and retries (it shows "Server unreachable"). After the update, everything syncs. For one person who updates both devices together, that is simpler than an `/api/v2` and can't corrupt data. This is an exception to rule 2 in `CLAUDE.md`.

**Technical**

5. **Data shape.** `recurrence` gains `"weekdays"` and `"interval"`. Two new quest fields, `null` unless that type is in use:
   - `repeatDays: number[] | null`: 0 (Sunday) to 6 (Saturday), 1 to 7 unique days, sorted.
   - `repeatEvery: number | null`: a whole number from 2 to 7.
   New recurrence values, rather than extra fields on `"daily"`, are what make decision 4 work: an old app that silently ignored the new fields would schedule the wrong dates and sync them back.
6. **Weekday math uses UTC**, like the rest of `nextQuestDate`, so a device's time zone can't shift the day.
7. **The due date may be a day that isn't chosen.** It is simply the first occurrence, and later ones follow the chosen days.

## What to build

1. **`src/lib/quests.ts`**
   - The types and fields above. The starter quest and new quests get `null` for both.
   - `decodeQuests`: missing fields become `null`. Reject a missing or invalid value for the type in use, and a non-null value for any other type.
   - `nextQuestDate` handles both types. Change its signature as needed, and update its callers and existing tests to match without changing what those tests assert.
   - One pure function gives the repeat text used everywhere: "Daily", "Mon, Wed, Fri", "Every 3 days". `questKindLabel` uses it.
2. **`src/components/QuestForm.tsx`**, on both PC and phone
   - "On chosen days" shows seven toggle buttons, Sunday first like the calendar. They show one letter, announce the full day name, use `aria-pressed`, and are at least 44px, all on one row on a 360px-wide phone. Selected days must differ by more than color.
   - When first chosen, preselect the weekday of the due date if there is one. Saving with no day chosen shows an error in the form's existing style.
   - "Every few days" shows a second dropdown, "Every 2 days" to "Every 7 days", built with `QuestDropdown` (from `phone-menus`; pass `onOpenMenu` as the other fields do). Default: 2.
   - Only the fields for the chosen type are saved; the others are `null`.
   - Extend the help text with one short sentence covering decision 7.
3. **`src/components/QuestDetail.tsx`:** the "Repeats …" sentence reads naturally for every type, for example "Repeats every 3 days." and "Repeats on Mon, Wed, Fri."
4. **Docs**
   - `docs/ARCHITECTURE.md`: add decision D20 for decision 4 above, the two fields and new values in §5, the date rule under Recurrence, and mark this part of Phase 5 built in §10.
   - `CLAUDE.md` rule 2: one sentence pointing to D20 as the agreed exception.
   - `README.md` feature list and `docs/TRACKER_TESTING.md`: the new repeats.

## Tests (agreed with the owner)

Add these to `tests/storage.test.mjs`, in its style. Write only these.

1. **Chosen days:** a Mon/Wed/Fri quest done on Monday is next due Wednesday. Done on Friday, it is next due Monday, wrapping into the next week. It protects the weekday math and the week boundary.
2. **Every N days:** every 3 days, due December 24 and done on time, is next due December 27. Done late on December 30, it is next due January 2. It protects counting from the finish day and crossing into a new year.
3. **Bad data is refused:** chosen days with no days, and every 1 or 8 days, are rejected. Existing daily, weekly and monthly quests, saved without the new fields, still read the same. It protects the rule that outside data is checked.

Claude will confirm that each test fails when its rule is broken on purpose.

## Checks before reporting done

`pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm build:server`.

## Out of scope

- Streaks, reminders, XP, end dates, and patterns such as "first Monday of the month".
- API or database changes. The server stores each quest as JSON and validates with `decodeQuests`, so it needs none.
- The updater, signing keys, and anything in `android/` or `.maestro/`.
- New packages.

## Report back

What was built, files changed, deviations and why, check results, open questions.

# Brief: Quest Log's own menus on the phone

- **Branch:** `phone-menus` (created by Claude from `master`)
- **Agent / model:** Codex, `gpt-6.3-astra`, medium reasoning (owner)
- **Status:** Agreed with owner (December 24, 2026)

## Goal

On the phone, choosing from a dropdown opens a panel in the quest-log style instead of Android's own picker, which looks out of place. This ships in the same app release as the new repeat options and Wi-Fi updates.

## Context to read first

- `CLAUDE.md`, `AGENTS.md`, `docs/ARCHITECTURE.md` §3 (D17, D18), §4.
- `src/components/PhoneChrome.tsx` (`PhoneSheet`, `PhoneListBar`), `QuestFilterFields.tsx`, `QuestForm.tsx`, `QuestSection.tsx`, `src/hooks/useBackButton.ts`, `src/hooks/usePhoneLayout.ts`, and the "Phone layout" section of `src/app/globals.css`.

## Decisions already made

Don't reopen these. If one turns out to be impossible, stop and report.

**From the owner**

1. **All 8 dropdowns change on the phone:** the view switcher ("Active (1)"); Section, Icon, Priority, Difficulty and Sort by in Options; Priority, Difficulty and Repeat in the quest form.
2. **A panel slides up from the bottom**, in the existing style, with large rows and a check mark beside the current choice. Back closes it.
3. **The PC keeps its native dropdowns.**

**Technical**

4. **One shared component** renders a native `<select>` in the PC layout and a button that opens the panel in the phone layout. Each list of options is written once and used by both, so they can't drift.
5. **Reuse `PhoneSheet`.** It is a native modal dialog, so it already traps focus, dims the page, closes on an outside tap and returns focus to the button. Render the panel outside the quest form and the Options sheet, as `QuestSection` does for Home server, so a tap in it can't submit the form.
6. **The open menu counts as one screen for the Back button.** It is added to the depth given to `useBackButton`, and `closeTopScreen` closes it before anything else. Closing the menu leaves Options or the half-filled form exactly as it was.
7. **Choosing a row applies it and closes the menu.** The header button also closes it, without changing anything.

## What to build

1. The shared component in `src/components/`, in a file named for what it is. The menu's open state has to be known by `QuestSection` for decision 6; pick the simplest way to get it there and explain the choice in your report.
2. Replace the 8 `<select>` elements. Behavior on the PC, including labels, ids and help text links, stays the same.
3. Accessibility on the phone:
   - The button announces both its label and its current value (for example "Priority, High") and that it opens a dialog. Watch out: a `<label>` pointing at a button replaces the button's text as its name, which would hide the value.
   - The panel's title is the field's label. Each row is a real button that exposes whether it is the current choice. The check mark is decorative.
   - Focus starts on the current choice, and that row is scrolled into view.
   - Rows are at least 48px tall. Long section names wrap.
4. Styles in the "Phone layout" section of `globals.css`, using the existing palette. The closed button must look at home both on the dark Options sheet and on the parchment form, with a small arrow like a dropdown.
5. If the layout changes from phone to PC while a menu is open (rotation, resizing), the menu closes and Back still works.
6. Docs: add the new file to the code map in `docs/ARCHITECTURE.md` §4 and mention the menus in D18. Add a short manual check to the phone steps in `docs/TRACKER_TESTING.md`.

## Tests (agreed with the owner)

One phone UI test: **filter with the new menu.** Open Options, choose a priority from the menu, only matching quests show, and Back closes the menu without leaving Options. It protects the menu and its Back handling on real Android.

**Claude writes and runs this one**, because it needs the emulator. Write no tests for this brief.

## Checks before reporting done

`pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`.

## Out of scope

- New repeat options, the updater, signing keys, and anything in `server/`, `android/` or `.maestro/`.
- Changing which options exist, their order or their wording.
- Restyling the PC dropdowns or the date picker.
- New packages.

## Report back

What was built, files changed, deviations and why, check results, open questions.

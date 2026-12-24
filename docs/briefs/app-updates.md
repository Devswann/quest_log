# Brief: Update the phone app over Wi-Fi

- **Branch:** `app-updates` (created by Claude from `repeat-patterns`)
- **Agent / model:** Codex, `gpt-6.3-astra`, medium reasoning (owner)
- **Status:** Approved by the owner, December 24, 2026

## Goal

The home server holds the newest signed app file. When Quest Log opens on the phone and a newer version is there, a banner offers it, and the owner installs it in a few taps, with no cable.

## Context to read first

- `CLAUDE.md`, `AGENTS.md`, `docs/ARCHITECTURE.md` §3 (D7–D9, D17, D19), §6, §8.
- `server/app.ts`, `server/index.ts`, `src/hooks/useSync.ts`, `src/hooks/localNetwork.ts`, `src/components/QuestSection.tsx`, `android/app/build.gradle`, `AndroidManifest.xml`, `res/xml/file_paths.xml`, `LocalNetworkPlugin.java`, `MainActivity.java`.

## Decisions already made

**From the owner**

1. **The home server hosts the update** and the app offers it. No app store, no separate updater app.
2. **A banner at the top:** "Version 1.1.0 is ready", with **Update** and **Later**. Later hides it until the app is next opened or brought back to the front.
3. **Never an older or equal version.** Android can't roll back, so a bad release is fixed by a newer one.
4. **Quiet when it can't check.** Away from home or with the server off, no message appears.
5. **The app downloads the file itself**, and the update file needs no token.
6. **Samsung Auto Blocker stays on between updates.** It blocks installs from outside the app stores, so the owner turns it off to update and back on afterward. The release checklist says so, and the message shown when an install does not finish mentions it.

**Technical**

7. **One version number:** `version` in `package.json`. Gradle takes `versionName` from it and calculates `versionCode` as major × 10000 + minor × 100 + patch. This release is 1.1.0.
8. **The app checks the file before opening Android's installer:** the package name is Quest Log's, the version is higher than the installed one, and it is signed with the same certificate. Android refuses a badly signed *update*, but it would offer to install a *different* app served in its place on an unencrypted network.
9. **The signing key and its password never enter the repo.** Gradle reads them from a file outside the project. Without that file, debug builds still work and a release build stops with a clear message. Also ignore `*.jks` and `*.keystore` in Git, as a second safeguard.

## What to build

1. **Server:** serve the newest version's details and its app file from a folder under `/data`, with no token. Answer 404 when nothing is published. Accept no file name from the request.
2. **`src/lib/`:** pure functions that check the details received and decide whether to offer them.
3. **App:** a hook that checks when the app opens or returns to the front, on Android only and only when connected to a server; the banner; download progress; and a plain message with a retry if the download or a check from decision 8 fails.
4. **Android:** a small plugin, in the style of `LocalNetworkPlugin`, that reports the installed version, downloads, runs the checks in decision 8, sends the owner to Android's "install unknown apps" setting the first time, and opens the installer. Shared file paths cover only the update folder.
5. **`pnpm release:android`:** runs the checks, builds the signed app, confirms its certificate, then copies it to the server, details last so the app never sees a half-copied file. The server's address comes from a file outside the repo. It asks before publishing.
6. **Docs:** ARCHITECTURE (new decision, API table), README (releasing and the release checklist), TRACKER_TESTING, CLAUDE.md commands.

## Tests (agreed with the owner)

1. **Unit:** an update is offered only when its version is higher than the installed one.
2. **Unit:** garbled update details are ignored, with no crash and no offer.
3. **Phone (Claude writes and runs it):** a newer version on the test server shows the banner; Update, then Install, opens the new version with quests and connection intact.

## Checks before reporting done

`pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm build:server`. Claude runs the Android build, the emulator and Docker.

## Out of scope

Creating the real key, publishing, the owner's phone and server (Claude does these with the owner), automatic or silent installs, live updates of the screens, and new packages.

## Report back

What was built, files changed, deviations and why, check results, open questions.

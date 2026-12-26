# Quest Log

A one-page personal quest journal inspired by classic fantasy game interfaces: a dark quest index, gold accents, red buttons and parchment details. Built with Next.js, React and TypeScript. Styling is original CSS; Georgia/Times New Roman are local font fallbacks, not the exact World of Warcraft font. No Blizzard artwork or font files are bundled.

## Run locally

Use Node.js 24 and pnpm (the version is pinned in `package.json`; `corepack enable` installs it).

```sh
pnpm install
pnpm dev
```

Visit http://localhost:3000. For a production preview, run `pnpm build` (writes static files to `out/`), then `pnpm start` to serve them on port 3000.

## Run the home server

On Ubuntu with Docker and the Compose plugin installed, open the repository directory. Create a private environment file and generate a token.

```sh
cp .env.example .env
chmod 600 .env
mkdir -p data
openssl rand -hex 32
```

The container runs as user ID 1000, not root, so that user must own `data`. Check with `id -u`; if yours isn't 1000, run `sudo chown 1000:1000 data`. If Docker created the folder as root, run `sudo chown -R 1000:1000 data`.

Paste the generated value after `QUEST_LOG_TOKEN=` in `.env`. Change `QUEST_LOG_PORT` if port 1337 is busy. Keep the token private and use a trusted home network only. HTTP sends the token and journal in plain text. Do not forward the port on the router. Docker publishes ports past `ufw`, so a `ufw` rule does not restrict this one; the access token does.

```sh
docker compose up -d --build
curl http://localhost:1337/api/v1/health
```

### Connect a device

Open `http://<server-ip>:1337/` on the PC using your server's address and port. Choose **Home server** beside the backup buttons. The server address fills in automatically. On Android, open **Options → Home server** and enter the same address. Enter the access token from `.env` on each device and choose **Connect**. Check for **Synced** in the footer or Options. The token stays on that device and never appears in a JSON export.

On Android 17 and later, the app asks to "find, connect to, and determine the relative position of nearby devices" when you connect. That is Android's wording for using your home network; Quest Log only contacts the server address you entered. Allow it: without it, Android blocks the home server and the app can only say **Server unreachable**.

Connecting merges both journals. The newest edit to each quest wins. Changes save on the device first, including while offline. Keep the PC page open when the server is down. Android can launch offline. Use **Sync now** to retry, or **Disconnect** to forget the token and keep the local quests. Only uploaded changes reach server backups.

For development with `pnpm dev -p 3020`, set `QUEST_LOG_CORS_ORIGINS=http://localhost:3020,http://localhost,https://localhost` on the API server and restart it. Enter the API server address manually in development.

To update, run `git pull --ff-only` and then `docker compose up -d --build` from the repository. The database stays in `./data/quest-log.db` across rebuilds.

### Nightly backups and restore

Run `crontab -e` as a user who can run Docker. Replace the directory below with the absolute path to the repository. This runs at 2 a.m. host time and keeps the 14 newest snapshots in `data/backups/`.

```cron
0 2 * * * cd /home/you/quest_log && docker compose exec -T quest-log node dist/server.mjs backup
```

Restoring a backup recovers lost data. It cannot undo newer edits still held by devices. When they reconnect, each device syncs its whole journal again and the newest version of each quest wins.

To restore, pick a file from `data/backups/` and substitute its name below. Stop the server first and save the current database and any SQLite sidecar files together so you can roll back.

```sh
docker compose stop quest-log
saved="data/before-restore-$(date +%s)"
mkdir "$saved"
mv data/quest-log.db* "$saved/"
cp data/backups/quest-log-2026-12-14T07-00-00.000Z.db data/quest-log.db
docker compose start quest-log
curl http://localhost:1337/api/v1/health
```

## Android app

The Android app is the same UI wrapped with [Capacitor](https://capacitorjs.com/). Its project lives in `android/`; settings such as the app name and ID are in `capacitor.config.ts`.

One-time setup on the PC:
1. Install [Android Studio](https://developer.android.com/studio). It includes the Android SDK and the Java runtime Gradle needs.
2. On the phone, turn on Developer options and USB debugging, then connect it by USB (or use an emulator from Android Studio).

Each time you want the latest version on the phone:

```sh
pnpm android:sync   # rebuild the UI and copy it into the Android project
pnpm android:open   # open the project in Android Studio
```

In Android Studio, pick your phone and press Run. To get a file you can copy to the phone instead, use Build › Build App Bundle(s) / APK(s) › Build APK(s).

Connect through Options as described above. Export backup is expected to need native file sharing on Android (Phase 4). Use the PC browser for JSON downloads.

### Releasing the Android app

Deploy the server with the update routes first. Anyone on the LAN can read the version and APK. Keep credentials and private data out of the app. Use the same release key for every update and back it up separately. Losing it prevents in-place updates, and the app rejects a file signed with any other key.

On Windows, set `JAVA_HOME` to Android Studio's JDK and `ANDROID_HOME` to the SDK if it is outside the default location. Install SDK Build Tools and Windows OpenSSH. Keep these three private files in `%USERPROFILE%\.quest-log\` outside the repository, readable only by your account. Replace all placeholders.

**signing.json** is read by Gradle. Use an absolute path with forward slashes. Debug builds work without this file.

```json
{
  "storeFile": "<absolute-path-outside-repo>/release.jks",
  "storePassword": "<store-password>",
  "keyAlias": "<key-alias>",
  "keyPassword": "<key-password>"
}
```

**release.json** pins the expected SHA-256 certificate fingerprint. Read it independently with `keytool -list -v -keystore "<keystore-path>" -alias "<key-alias>"` and remove colons. Use an absolute Compose project directory without spaces.

```json
{
  "host": "<ssh-alias>",
  "composeDir": "/<path-to-repository>",
  "certificate": "<64-hex-digits>"
}
```

**ssh_config** supplies the connection options for both SSH and SCP. Verify the host key in advance. The account needs Docker access and a writable home directory on the server.

```text
Host <ssh-alias>
    HostName <server-address>
    User <ssh-user>
    Port <ssh-port>
    IdentityFile <private-key-path>
    StrictHostKeyChecking yes
```

The first signed build needs a manual install. A debug build signed by another key cannot be upgraded in place. Before removing it, confirm **Synced**, verify the quests on the PC and export a backup there. Uninstalling erases local data and connection settings. Install the signed APK and reconnect.

#### Release checklist

1. Increase `version` in `package.json` for each release. The script stops if that version or a newer one is already published. Use major.minor.patch with minor and patch below 100. Android uses major × 10000 + minor × 100 + patch. Fix a bad release with a higher version.
2. Run the emulator checks below. Run `pnpm release:android` to test, type-check, lint, build the server and UI, copy the UI into Android, build the release APK and verify its signer. Check the version and destination. Only typing `yes` uploads. Decline to keep just the local `android/app/build/outputs/apk/release/app-release.apk`.
3. The script stages the file in the SSH account's home folder. The running Compose service writes it under `/data/updates` as UID 1000, verifies the transferred bytes and renames the APK before replacing `update.json`. Older APKs remain on disk. Only the current version is served.
4. On home Wi-Fi, open Quest Log. On Samsung, temporarily turn off **Settings → Security and privacy → Auto Blocker**. Choose **Update**, allow installs from Quest Log if prompted, return and confirm Android's installer. Google Play Protect may stop a file it hasn't seen before: choose **Scan app**, or open **More details** to install without sending it to Google. **Turn Auto Blocker back on immediately, even if the install fails.**
5. Reopen the app. Check the quests, connection and sync on the phone and confirm the banner is gone.

### Phone UI tests

Five [Maestro](https://maestro.dev/) tests in `.maestro/` drive the real Android app on an emulator, against a throwaway server on this PC. Your home server and its quests are never touched. They cover the places where the app meets Android: first connect with the local network permission, offline changes that survive a restart and sync later, syncing when you return to the app, filtering with the app's own menus, and installing an update offered by the server.

One-time setup on the PC:
1. Install Maestro: download `maestro.zip` from the [latest release](https://github.com/mobile-dev-inc/maestro/releases/latest) and unzip its `maestro` folder to `%USERPROFILE%\.maestro` (so `%USERPROFILE%\.maestro\bin\maestro.bat` exists). It runs on the Java that ships with Android Studio.
2. In Android Studio's Device Manager, create a phone with the **Android 17 (API 37)** Google Play image and a 1080 × 2316 screen at 450 dpi, the size of a Galaxy S23 Ultra at its default resolution.

Each run: start that emulator, run `pnpm android:sync`, build the debug APK (in Android Studio, Build › Build App Bundle(s) / APK(s) › Build APK(s)), then run `pnpm test:android`. The tests take about 4 minutes. The update test also builds a newer copy of the app, numbered 99.0.0, and removes it afterward. To run one, add its file name: `pnpm test:android 04-filter-menu.yaml` or `pnpm test:android update/app-update.yaml`.

The script only runs on an emulator: every test clears the app's data, which would erase a real phone's quests. It turns off Maestro's usage analytics. When a test fails, Maestro saves screenshots and logs in `%USERPROFILE%\.maestro\tests\`.

## Features

- Create, select, edit, complete, reopen, archive and restore quests on one route.
- Group by section; blank sections default to Personal.
- Choose a local quest icon (swords, shield, scroll, map, compass, potion, crystal, dragon, pickaxe, or herb) to distinguish each quest.
- Active, Completed, Today, Upcoming, Overdue and Archive views.
- Objective checklists with derived counts and gold progress bars in the quest index.
- Search names, descriptions, sections and objective text; filter by section, icon, priority and difficulty.
- Sort by added order, due date, priority or name within section groups.
- Low, normal and high priority, with visible text labels.
- Optional difficulty (easy, medium, hard) colors one-off quests green, yellow or red; repeating quests are blue. Every color has a text label.
- Only the quest name is required; descriptions are optional.
- Repeat daily, weekly, monthly, on chosen weekdays or every 2 to 7 days. Completed quests stay in history with one future occurrence at a time.
- Archive undo and persistent restore; no permanent deletion action.
- JSON backup export and validated import, with merge/replacement preview and import undo.
- Inline date picker, calendar view and form validation.
- Two-column desktop layout and a dedicated phone layout.
- Semantic labels, focus indicators, keyboard controls and live status messages.
- Versioned browser persistence with validated reads and visible storage-failure warnings.

## Validation

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

For changes that touch the Android app, its network use or what happens when it opens and closes, also run `pnpm test:android` (see [Phone UI tests](#phone-ui-tests)).

See [the learning walkthrough](docs/WALKTHROUGH.md) for the implementation and a hands-on acceptance checklist.

## Storage and limitations

IndexedDB holds the local journal, pending uploads and connection settings. A new database starts with a welcome quest, which disappears on first sync unless edited. The old localStorage journal is left untouched. Failed reads or writes stop saving and syncing for the session.

The icon picker deliberately uses Unicode emoji rather than World of Warcraft image files. It keeps the project self-contained and avoids redistributing Blizzard-owned artwork. Existing saved quests without an icon are migrated to the crossed-swords default.

Storage belongs to the exact browser profile and origin (including port). Clearing site data removes quests. Private browsing may discard data when the session ends. Connected devices sync with the home server. Tabs sharing storage reload after writes. Storage failures leave changes in memory with a warning. Unsaved form drafts are discarded when leaving the editor. The form limits names to 100, descriptions to 5,000 and sections to 50 characters. Import accepts JSON backups up to 5 MB and journals of at most 10,000 quests. Export includes archived and completed quests.

Older data receives defaults: `priority: "normal"`, `isArchived: false`, `recurrence: "none"`, `repeatDays: null`, `repeatEvery: null`, and `nextOccurrenceId: null`. The JSON backup format remains version 1. Archive preserves content and status across reloads. Undo archive is a convenience for the latest archive action; Restore works for every archived quest. Merge skips matching IDs. Replace updates matches and archives quests missing from the file. Both mark imported quests. Until dismissed, another import or refresh, Undo restores affected quests and archives additions. It leaves unrelated changes alone.

Date views use the browser's local date: Today is equal, Overdue is earlier, and Upcoming is any later date. Only unfinished, unarchived quests appear in these views. Undated quests remain in Active. Date comparisons update every 30 seconds and on window focus.

Recurring quests require a due date. Completion creates one new quest with a new ID, the same fields and unchecked objectives; the completed occurrence remains in history. The next date advances from the later of the current due date or completion day. Chosen days move to the next chosen weekday after that date, and "every few days" adds the chosen number of days to it. Monthly dates clamp to the end of shorter months, and subsequent repeats use that clamped date. Reopening and recompleting a past occurrence never creates another successor. To stop a series, edit the active occurrence to Does not repeat or archive it. Changing an old completed occurrence does not edit its successor. This is completion-driven recurrence, without background jobs or notifications.

This is a local first iteration, not a claim of formal accessibility conformance. Screen-reader testing and additional real-device testing remain release follow-ups. The inherited dependency set is retained; the build reports an outdated Browserslist dataset. Before public deployment, review dependency security and align framework/lint package versions as a separate maintenance change.

## Repository preparation

The starter metadata and README were replaced, lint now runs ESLint directly and ignores generated output, and typecheck/test commands were added. The pre-existing package-lock.json edits were preserved. No commit, remote push or deployment is performed by this iteration.

Before committing, inspect `git diff` and `git status`, including the existing lockfile changes. Commit only the changes you intend to include. No environment variables or backend services are required.

## Try this iteration

See [the tracker testing checklist](docs/TRACKER_TESTING.md) for a short sequence covering all seven additions, including a sample older-format backup. The updated handoff lists code responsibilities and recurrence rules. Further feature work should follow feedback from this iteration.

Try the current journal for a week before expanding its scope. Record where you hesitate, lose work, or avoid a workflow. Prioritize changes that remove those problems over adding XP, streaks or elaborate reward systems.

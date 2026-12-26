// Runs the Maestro phone UI tests in .maestro/ on an Android emulator, against a
// throwaway Quest Log server on this PC. Usage: pnpm test:android [one test, such as 04-filter-menu.yaml]
// Build the debug APK first (see README, "Phone UI tests").
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

const windows = process.platform === "win32";
const sdk = process.env.ANDROID_HOME || join(process.env.LOCALAPPDATA ?? "", "Android", "Sdk");
const adb = join(sdk, "platform-tools", windows ? "adb.exe" : "adb");
const maestro = process.env.MAESTRO || join(homedir(), ".maestro", "bin", windows ? "maestro.bat" : "maestro");
const apk = join("android", "app", "build", "outputs", "apk", "debug", "app-debug.apk");
const port = 1338;
const updateFlow = "update/app-update.yaml";
const chosen = process.argv[2]?.replaceAll("\\", "/");
// Maestro runs only the top folder's flows, so the update test, which needs a second build, runs after them.
const flows = chosen ? [chosen] : ["", updateFlow];
const newVersion = "99.0.0";
const studioJava = "C:\\Program Files\\Android\\Android Studio\\jbr";
const env = { ...process.env, ANDROID_HOME: sdk, MAESTRO_CLI_NO_ANALYTICS: "1",
  MAESTRO_CLI_ANALYTICS_NOTIFICATION_DISABLED: "true", MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: "true" };
if (!env.JAVA_HOME && windows && existsSync(studioJava)) env.JAVA_HOME = studioJava;

function fail(message) {
  console.error(message);
  process.exit(1);
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", ...options });
  if (result.status !== 0) fail(`${command} ${args.join(" ")} failed:\n${result.stderr || result.stdout}`);
  return result.stdout;
}

if (!existsSync(adb)) fail(`adb not found at ${adb}. Install Android Studio or set ANDROID_HOME.`);
if (!existsSync(maestro)) fail(`Maestro not found at ${maestro}. Install it (README, "Phone UI tests") or set MAESTRO.`);
if (!existsSync(apk)) fail(`No debug APK at ${apk}. Build it first (README, "Phone UI tests").`);

// Emulators only: every test clears the app's data, which would erase a real phone's quests.
const emulators = run(adb, ["devices"]).split(/\r?\n/)
  .map(line => line.split("\t"))
  .filter(([serial, state]) => serial.startsWith("emulator-") && state === "device")
  .map(([serial]) => serial);
const device = process.env.ANDROID_SERIAL ?? emulators[0];
if (!device) fail("No running emulator. Start one from Android Studio's Device Manager (the README names the one to use).");
if (!device.startsWith("emulator-")) fail(`Refusing to run on ${device}: the tests erase the app's data, so they only run on emulators.`);

const dataDir = mkdtempSync(join(tmpdir(), "quest-log-ui-tests-"));
const original = join(dataDir, "original.apk");
const newer = join(dataDir, "newer.apk");
copyFileSync(apk, original);

console.log(`Installing the APK built ${statSync(apk).mtime.toLocaleString()} on ${device}`);
// -d: an earlier update test may have left the newer version installed.
run(adb, ["-s", device, "install", "-r", "-d", original]);
if (flows.includes(updateFlow)) {
  console.log(`Building version ${newVersion} for the update test`);
  const args = ["assembleDebug", `-PtestVersion=${newVersion}`];
  if (windows) run("cmd.exe", ["/d", "/c", ".\\gradlew.bat", ...args], { cwd: "android", env });
  else run("./gradlew", args, { cwd: "android", env });
  copyFileSync(apk, newer);
  // Put the normal build back so the next run or a manual install doesn't pick up the test version.
  copyFileSync(original, apk);
}

console.log("Starting a throwaway server on this PC");
run(process.execPath, ["server/build.mjs"]);
const token = randomBytes(32).toString("hex");
const server = spawn(process.execPath, ["dist/server.mjs"], {
  env: { ...process.env, QUEST_LOG_DB: join(dataDir, "quest-log.db"), QUEST_LOG_TOKEN: token,
    QUEST_LOG_HOST: "127.0.0.1", PORT: String(port) },
  stdio: "ignore",
});

let code = 1;
try {
  const hostServer = `http://127.0.0.1:${port}`;
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${hostServer}/api/v1/health`)).ok) break; } catch { /* still starting */ }
    if (i === 50) fail("The test server did not start");
    await new Promise(resolve => setTimeout(resolve, 200));
  }

  code = 0;
  for (const flow of flows) {
    if (flow === updateFlow) {
      // Published only now, so the other tests never see the banner.
      const updates = join(dataDir, "updates");
      mkdirSync(updates);
      copyFileSync(newer, join(updates, `${newVersion}.apk`));
      writeFileSync(join(updates, "update.json"), JSON.stringify({ version: newVersion }));
      // Start without the install permission, whatever earlier runs allowed.
      run(adb, ["-s", device, "shell", "appops", "set", "com.devswann.questlog", "REQUEST_INSTALL_PACKAGES", "default"]);
      // Play Protect sometimes stops a build it hasn't seen before and offers to send it to Google.
      run(adb, ["-s", device, "shell", "settings", "put", "global", "package_verifier_user_consent", "-1"]);
    }
    // The emulator reaches this PC's 127.0.0.1 at 10.0.2.2.
    const args = ["--device", device, "test", join(".maestro", flow), "-e", `SERVER=http://10.0.2.2:${port}`,
      "-e", `HOST_SERVER=${hostServer}`, "-e", `TOKEN=${token}`, "-e", `VERSION=${newVersion}`];
    const result = await new Promise(resolve => {
      // maestro.bat needs cmd.exe; every argument here is fixed text, a URL or a hex token.
      const child = windows ? spawn("cmd.exe", ["/d", "/c", maestro, ...args], { stdio: "inherit", env })
        : spawn(maestro, args, { stdio: "inherit", env });
      child.on("exit", resolve);
    });
    code ||= result ?? 1;
    if (flow === updateFlow && !run(adb, ["-s", device, "shell", "dumpsys", "package", "com.devswann.questlog"]).includes(`versionName=${newVersion}`)) {
      console.error(`The update test ended without version ${newVersion} installed`);
      code ||= 1;
    }
  }
} finally {
  // A failed test can leave airplane mode on.
  spawnSync(adb, ["-s", device, "shell", "cmd", "connectivity", "airplane-mode", "disable"]);
  spawnSync(adb, ["-s", device, "shell", "settings", "put", "global", "package_verifier_user_consent", "1"]);
  // Wait for the server to exit: Windows keeps the database locked until it does.
  await new Promise(resolve => { server.once("exit", resolve); server.kill(); });
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
process.exit(code);

// Runs the Maestro phone UI tests in .maestro/ on an Android emulator, against a
// throwaway Quest Log server on this PC. Usage: pnpm test:android [one test, such as 04-filter-menu.yaml]
// Build the debug APK first (see README, "Phone UI tests").
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

const windows = process.platform === "win32";
const sdk = process.env.ANDROID_HOME || join(process.env.LOCALAPPDATA ?? "", "Android", "Sdk");
const adb = join(sdk, "platform-tools", windows ? "adb.exe" : "adb");
const maestro = process.env.MAESTRO || join(homedir(), ".maestro", "bin", windows ? "maestro.bat" : "maestro");
const apk = join("android", "app", "build", "outputs", "apk", "debug", "app-debug.apk");
const port = 1338;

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

console.log(`Installing the APK built ${statSync(apk).mtime.toLocaleString()} on ${device}`);
run(adb, ["-s", device, "install", "-r", apk]);

console.log("Starting a throwaway server on this PC");
run(process.execPath, ["server/build.mjs"]);
const dataDir = mkdtempSync(join(tmpdir(), "quest-log-ui-tests-"));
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

  // The emulator reaches this PC's 127.0.0.1 at 10.0.2.2.
  const args = ["--device", device, "test", join(".maestro", process.argv[2] ?? ""),
    "-e", `SERVER=http://10.0.2.2:${port}`, "-e", `HOST_SERVER=${hostServer}`, "-e", `TOKEN=${token}`];
  const env = { ...process.env, MAESTRO_CLI_NO_ANALYTICS: "1", MAESTRO_CLI_ANALYTICS_NOTIFICATION_DISABLED: "true",
    MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: "true" };
  const studioJava = "C:\\Program Files\\Android\\Android Studio\\jbr";
  if (!env.JAVA_HOME && windows && existsSync(studioJava)) env.JAVA_HOME = studioJava;
  code = await new Promise(resolve => {
    // maestro.bat needs cmd.exe; every argument here is fixed text, a URL or a hex token.
    const child = windows ? spawn("cmd.exe", ["/d", "/c", maestro, ...args], { stdio: "inherit", env })
      : spawn(maestro, args, { stdio: "inherit", env });
    child.on("exit", resolve);
  });
} finally {
  // A failed test can leave airplane mode on.
  spawnSync(adb, ["-s", device, "shell", "cmd", "connectivity", "airplane-mode", "disable"]);
  // Wait for the server to exit: Windows keeps the database locked until it does.
  await new Promise(resolve => { server.once("exit", resolve); server.kill(); });
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
process.exit(code ?? 1);

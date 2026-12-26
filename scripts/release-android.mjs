// Windows only. Keep both signing material and the SSH destination outside the checkout.
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { decodeUpdate } from "../src/lib/updates.ts";

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: "inherit", encoding: "utf8", ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed (${result.status})`);
  return result.stdout;
}

const config = join(homedir(), ".quest-log");
const openSSH = "C:\\Windows\\System32\\OpenSSH";
const sdk = process.env.ANDROID_HOME || join(process.env.LOCALAPPDATA, "Android", "Sdk");
const apk = "android/app/build/outputs/apk/release/app-release.apk";
const update = decodeUpdate(JSON.parse(readFileSync("package.json", "utf8")));
if (!update) throw new Error("Invalid release version");
const { version } = update;
const { host, composeDir, certificate } = JSON.parse(readFileSync(join(config, "release.json"), "utf8"));
if (typeof host !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(host) || !/^\/[a-zA-Z0-9_./-]+$/.test(composeDir)
  || !/^[a-f0-9]{64}$/i.test(certificate)) throw new Error("Check ~/.quest-log/release.json");

const options = ["-F", join(config, "ssh_config")];
function remote(command, settings) {
  return run(join(openSSH, "ssh.exe"), [...options, host, command], settings);
}

// Phones only accept a higher version, and replacing a published file could break a download in progress.
const current = remote(`cd ${composeDir} && docker compose exec -T quest-log sh -c 'cat /data/updates/update.json 2>/dev/null || true'`,
  { stdio: ["ignore", "pipe", "inherit"] });
const published = current.trim() ? decodeUpdate(JSON.parse(current)) : null;
if (published && update.code <= published.code) {
  throw new Error(`Version ${published.version} is already published. Increase "version" in package.json.`);
}

for (const task of ["test", "typecheck", "lint", "build:server", "build", "exec cap copy android"]) {
  run("cmd.exe", ["/d", "/c", "pnpm " + task]);
}
run("cmd.exe", ["/d", "/c", ".\\gradlew.bat :app:assembleRelease"], { cwd: "android" });

const tools = readdirSync(join(sdk, "build-tools")).filter(name => /^\d+\.\d+\.\d+$/.test(name))
  .sort((a, b) => b.localeCompare(a, "en", { numeric: true }))[0];
if (!tools) throw new Error("Install Android SDK Build Tools");
const signer = join(sdk, "build-tools", tools, "lib", "apksigner.jar");
const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, "bin", "java.exe") : "java";
const report = run(java, ["-jar", signer, "verify", "--print-certs", apk], { stdio: ["inherit", "pipe", "inherit"] });
const fingerprints = [...report.matchAll(/^Signer #\d+ certificate SHA-256 digest: ([a-f0-9]{64})\s*$/gim)];
if (fingerprints.length !== 1 || fingerprints[0][1].toLowerCase() !== certificate.toLowerCase()) {
  throw new Error("APK signer does not match the configured release certificate");
}
const bytes = readFileSync(apk);
if (bytes.length > 100 * 1024 * 1024) throw new Error("APK exceeds the phone's download limit");
const digest = createHash("sha256").update(bytes).digest("hex");
console.log(`Verified ${apk} for ${version}, certificate SHA-256 ${certificate}`);
const prompt = createInterface({ input: process.stdin, output: process.stdout });
const answer = await prompt.question(`Publish ${version} to ${host} in ${composeDir}? Type yes to publish: `);
prompt.close();
if (answer.trim() !== "yes") process.exit(0);

const stage = ".quest-log-" + randomUUID() + ".apk";

// The SSH user may not own the bind mount. Redirect the staged file into the running
// service so UID 1000 creates both files. Rename within /data to publish atomically.
try {
  run(join(openSSH, "scp.exe"), [...options, apk, host + ":" + stage]);
  remote(`cd ${composeDir} && docker compose exec -T quest-log sh -ec '
    umask 077
    mkdir -p /data/updates
    cd /data/updates
    trap "rm -f ${stage} ${stage}.json" EXIT
    cat > ${stage}
    echo "${digest}  ${stage}" | sha256sum -c -
    mv ${stage} ${version}.apk
    echo "{\\"version\\":\\"${version}\\"}" > ${stage}.json
    mv ${stage}.json update.json
  ' < "$HOME/${stage}"`);
  console.log(`Published Quest Log ${version}`);
} finally {
  // A failed cleanup must not hide the real result.
  try { remote(`rm -f "$HOME/${stage}"`); } catch { console.warn(`Couldn't remove ${stage} from the server's home folder`); }
}

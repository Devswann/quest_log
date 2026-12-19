import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createApp } from "../server/app.ts";
import { openDatabase } from "../server/db.ts";
import { decodeQuests, starterQuests } from "../src/lib/quests.ts";

test("two devices sync and export through the authenticated API", async t => {
  const directory = mkdtempSync(join(tmpdir(), "quest-log-"));
  let db;
  t.after(() => {
    db?.close();
    rmSync(directory, { recursive: true, force: true });
  });
  db = openDatabase(join(directory, "test.db"));
  const app = createApp(db, "test-token");
  const headers = { Authorization: "Bearer test-token", "Content-Type": "application/json" };
  const post = (body, requestHeaders = headers) =>
    app.request("/api/v1/sync", { method: "POST", headers: requestHeaders, body });
  async function sync(since, changes = []) {
    const response = await post(JSON.stringify({ since, changes }));
    assert.equal(response.status, 200);
    return response.json();
  }

  const health = await app.request("/api/v1/health");
  assert.equal(health.status, 200);
  assert.equal((await health.json()).ok, true);
  const empty = JSON.stringify({ since: 0, changes: [] });
  assert.equal((await post(empty, {})).status, 401);
  assert.equal((await post(empty, { Authorization: "Bearer wrong" })).status, 401);
  assert.equal((await post("{")).status, 400);
  assert.equal((await post(JSON.stringify({ since: 0, changes: [{}] }))).status, 400);

  const a = { ...starterQuests[0], updatedAt: "2026-12-14T09:00:00.000Z" };
  const other = { ...a, id: "other" };
  const upload = await sync(0, [a, other]);
  const { journalId } = upload;
  assert.deepEqual(await sync(0), { journalId, ignored: [], revision: upload.revision, quests: [other, a] });
  const older = { ...a, questName: "Old edit", updatedAt: "2026-12-14T08:00:00.000Z" };
  assert.deepEqual(await sync(0, [older]), { ...upload, ignored: [a.id] });
  const newer = { ...a, questName: "New edit", updatedAt: "2026-12-14T10:00:00.000Z" };
  const latest = await sync(upload.revision, [newer]);
  assert.deepEqual(latest, { journalId, ignored: [], revision: upload.revision + 1, quests: [newer] });
  assert.deepEqual(await sync(upload.revision), latest);
  assert.deepEqual(await sync(latest.revision), { journalId, ignored: [], revision: latest.revision, quests: [] });

  const exported = await app.request("/api/v1/export", { headers });
  assert.deepEqual(decodeQuests(await exported.text()), [other, newer]);
});

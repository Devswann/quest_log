import assert from "node:assert/strict";
import { test } from "node:test";
import { createApp } from "../server/app.ts";
import { openDatabase } from "../server/db.ts";
import { completeQuest, editTime, starterQuests } from "../src/lib/quests.ts";
import { applyResponse, buildRequest, decodeResponse } from "../src/lib/sync.ts";

const day = "2026-12-15";
const morning = day + "T08:00:00.000Z";
const noon = day + "T12:00:00.000Z";
const evening = day + "T18:00:00.000Z";
const base = { ...starterQuests[0], id: "task", createdAt: morning, updatedAt: morning };

function devices(t) {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  const app = createApp(db, "test-token");
  function device() {
    const quests = new Map();
    const waiting = new Map();
    let cursor = { lastRevision: 0, journalId: null };
    function save(quest) {
      quests.set(quest.id, quest);
      waiting.set(quest.id, quest);
    }
    function complete(id, now) {
      const current = [...quests.values()];
      completeQuest(current, id, day, now).filter((q, i) => q !== current[i]).forEach(save);
    }
    async function send(token = "test-token") {
      const request = buildRequest([...waiting.values()], cursor.lastRevision);
      const response = await app.request("/api/v1/sync", {
        method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });
      if (!response.ok) throw new Error(String(response.status));
      const body = decodeResponse(await response.json(), request, cursor);
      return () => {
        const result = applyResponse(cursor, request, [...waiting.values()], body);
        for (const q of result.save) quests.set(q.id, q);
        for (const id of result.finished) waiting.delete(id);
        cursor = result;
        return result.notices;
      };
    }
    return { quests, waiting, save, complete, send, sync: async () => (await send())() };
  }
  return [device(), device()];
}

test("finished dailies stay finished after a late offline completion", async t => {
  const [pc, phone] = devices(t);
  pc.save({ ...base, recurrence: "daily", dueDate: day });
  await pc.sync();
  await phone.sync();
  pc.complete("task", noon);
  pc.complete("task.2", noon);
  await pc.sync();
  phone.complete("task", evening);
  assert.deepEqual(await phone.sync(), []);
  await pc.sync();
  assert.equal(pc.quests.get("task.2").isComplete, true);
  assert.deepEqual(phone.quests, pc.quests);
});

test("conflicting devices converge, report rejected edits and allow a slow clock", async t => {
  const [pc, phone] = devices(t);
  pc.save(base);
  await pc.sync();
  await phone.sync();
  const older = { ...base, questName: "Phone", updatedAt: noon };
  phone.save(older);
  pc.save({ ...base, questName: "PC", updatedAt: evening });
  await pc.sync();
  assert.deepEqual(await phone.sync(), [older]);
  assert.deepEqual(phone.quests, pc.quests);
  const current = phone.quests.get("task");
  phone.save({ ...current, questName: "Slow clock", updatedAt: editTime(current.updatedAt, morning) });
  await phone.sync();
  await pc.sync();
  assert.equal(pc.quests.get("task").questName, "Slow clock");
  assert.deepEqual(phone.quests, pc.quests);
});

test("offline edits survive failure, duplicate delivery and an edit in flight", async t => {
  const [pc, phone] = devices(t);
  phone.save(base);
  await assert.rejects(phone.send("wrong"), /401/);
  assert.equal(phone.waiting.get("task"), base);
  await phone.send(); // The server accepted it, but its reply never arrived.
  const receive = await phone.send();
  const changed = { ...base, questName: "Still editing", updatedAt: noon };
  phone.save(changed);
  receive();
  assert.equal(phone.waiting.get("task"), changed);
  assert.equal(phone.quests.get("task"), changed);
  await pc.sync();
  assert.deepEqual([...pc.quests.values()], [base]);
  await phone.sync();
  await pc.sync();
  assert.equal(phone.waiting.size, 0);
  assert.deepEqual([...pc.quests.values()], [changed]);
});

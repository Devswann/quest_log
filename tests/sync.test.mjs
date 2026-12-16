import assert from "node:assert/strict";
import { test } from "node:test";
import { nextOccurrenceId } from "../src/lib/ids.ts";
import { completeQuest, starterQuests } from "../src/lib/quests.ts";
import { shouldReplace } from "../src/lib/sync.ts";

test("offline copies generate the same next ID within each series", () => {
  assert.equal(nextOccurrenceId("q7f3"), "q7f3.2");
  assert.equal(nextOccurrenceId("q7f3.3"), "q7f3.4");
  const uuid = "04fb5cb7-c16d-4a79-b1a2-39823979c939";
  assert.equal(nextOccurrenceId(uuid), uuid + ".2");
  assert.notEqual(nextOccurrenceId(uuid), nextOccurrenceId("q7f3"));
  const daily = { ...starterQuests[0], recurrence: "daily", dueDate: "2026-12-14" };
  const a = completeQuest([{ ...daily }], daily.id, daily.dueDate, "2026-12-14T09:00:00.000Z");
  const b = completeQuest([{ ...daily }], daily.id, daily.dueDate, "2026-12-14T10:00:00.000Z");
  assert.equal(a[1].id, b[1].id);
});

test("last write wins, including equal timestamps", () => {
  const older = { updatedAt: "2026-12-14T09:00:00.000Z" };
  const newer = { updatedAt: "2026-12-14T10:00:00.000Z" };
  assert.equal(shouldReplace(newer, older), true);
  assert.equal(shouldReplace({ ...older }, older), true);
  assert.equal(shouldReplace(older, newer), false);
});

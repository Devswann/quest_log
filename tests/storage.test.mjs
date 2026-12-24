import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import ts from 'typescript';
import vm from 'node:vm';
import path from 'node:path';

// Loads a src/lib module (and its relative imports) without a build step.
const loaded = new Map();
function load(file) {
  const full = path.resolve(file);
  if (loaded.has(full)) return loaded.get(full);
  const output = ts.transpileModule(fs.readFileSync(full, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const context = { exports: {}, require: specifier => load(path.join(path.dirname(full), `${specifier}.ts`)) };
  loaded.set(full, context.exports);
  vm.runInNewContext(output, context);
  return context.exports;
}
const { decodeQuests, starterQuests, INITIAL_FILTERS, filterQuests, completeQuest, undoCompletion, nextQuestDate, mergeQuests, objectiveProgress, questKind, questKindLabel } = load('src/lib/quests.ts');
const { isValidDate } = load('src/lib/dates.ts');
const encode = quests => JSON.stringify({ version: 1, quests });
test('restores quest content and completion without changing identity', () => {
  const quest = { ...starterQuests[0], isComplete: true };
  assert.equal(JSON.stringify(decodeQuests(encode([quest]))), JSON.stringify([quest]));
});
test('preserves an intentionally empty journal', () => {
  assert.equal(decodeQuests(encode([])).length, 0);
});
test('restores objectives and adds an empty list to existing saved quests', () => {
  const objective = { id: 'first-step', description: 'Begin the work', isComplete: false };
  const quest = { ...starterQuests[0], objectives: [objective] };
  assert.equal(JSON.stringify(decodeQuests(encode([quest]))[0].objectives), JSON.stringify([objective]));
  const legacyQuest = { ...quest };
  delete legacyQuest.objectives;
  assert.equal(JSON.stringify(decodeQuests(encode([legacyQuest]))[0].objectives), '[]');
});
test('restores valid quest dates and adds no date to existing saved quests', () => {
  const quest = { ...starterQuests[0], dueDate: '2026-10-31' };
  assert.equal(decodeQuests(encode([quest]))[0].dueDate, '2026-10-31');
  const legacyQuest = { ...quest };
  delete legacyQuest.dueDate;
  assert.equal(decodeQuests(encode([legacyQuest]))[0].dueDate, null);
});
test('restores quest icons and adds the default icon to existing saved quests', () => {
  const quest = { ...starterQuests[0], icon: '🧭' };
  assert.equal(decodeQuests(encode([quest]))[0].icon, '🧭');
  const legacyQuest = { ...quest };
  delete legacyQuest.icon;
  assert.equal(decodeQuests(encode([legacyQuest]))[0].icon, '⚔️');
});
test('rejects damaged JSON, unsupported versions, duplicate IDs and malformed fields', () => {
  const q = starterQuests[0];
  for (const raw of ['{', 'null', JSON.stringify({ version: 2, quests: [] }), encode([q,q]), encode([{ ...q, isComplete: 'yes' }]), encode([{ ...q, questName: '  ' }]), encode([{ ...q, description: 'x'.repeat(5001) }]), encode([{ ...q, id: 0 }]), encode([{ ...q, icon: '🚀' }]), encode([{ ...q, dueDate: '2026-02-30' }]), encode([{ ...q, objectives: [{ id: 'one', description: '  ', isComplete: false }] }]), encode([{ ...q, objectives: [{ id: 'one', description: 'Valid' }, { id: 'one', description: 'Different', isComplete: false }] }])]) {
    assert.throws(() => decodeQuests(raw));
  }
});

test('migrates older journals with priority, archive and recurrence defaults', () => {
  const legacy = { ...starterQuests[0] };
  delete legacy.priority; delete legacy.isArchived; delete legacy.recurrence; delete legacy.nextOccurrenceId;
  const restored = decodeQuests(encode([legacy]))[0];
  assert.equal(restored.priority, 'normal');
  assert.equal(restored.isArchived, false);
  assert.equal(restored.recurrence, 'none');
  assert.equal(restored.nextOccurrenceId, null);
});

test('round-trips archived recurring quests and validates new fields', () => {
  const quest = { ...starterQuests[0], priority: 'high', isArchived: true, recurrence: 'weekly', dueDate: '2026-10-10', nextOccurrenceId: 'successor' };
  assert.equal(JSON.stringify(decodeQuests(encode([quest]))[0]), JSON.stringify(quest));
  for (const changes of [{ priority: 'urgent' }, { isArchived: 1 }, { recurrence: 'yearly' }, { recurrence: 'daily' }, { nextOccurrenceId: 4 }, { nextOccurrenceId: quest.id }]) {
    assert.throws(() => decodeQuests(encode([{ ...starterQuests[0], ...changes }])));
  }
});

test('date views exclude completed and archived quests; upcoming means any future date', () => {
  const base = starterQuests[0];
  const quests = [
    { ...base, id: 'today', dueDate: '2026-09-27' },
    { ...base, id: 'late', dueDate: '2026-09-26' },
    { ...base, id: 'future', dueDate: '2027-01-01' },
    { ...base, id: 'done', dueDate: '2026-09-26', isComplete: true },
    { ...base, id: 'archive', dueDate: '2026-09-27', isArchived: true },
    { ...base, id: 'undated' },
  ];
  const ids = view => Array.from(filterQuests(quests, { ...INITIAL_FILTERS, view }, '2026-09-27'), q => q.id);
  assert.deepEqual(ids('today'), ['today']);
  assert.deepEqual(ids('overdue'), ['late']);
  assert.deepEqual(ids('upcoming'), ['future']);
  assert.deepEqual(ids('archived'), ['archive']);
  assert.deepEqual(ids('completed'), ['done']);
  assert.equal(ids('active').length, 4);
});

test('search, section, icon and priority combine; sorting does not mutate source', () => {
  const base = starterQuests[0];
  const quests = [
    { ...base, id: 'low', priority: 'low', section: 'Learning', icon: '🧭', objectives: [{ id: 'step', description: 'Read a chapter', isComplete: false }] },
    { ...base, id: 'high', priority: 'high', dueDate: '2026-10-01' },
  ];
  assert.equal(filterQuests(quests, { ...INITIAL_FILTERS, search: ' CHAPTER ', section: 'Learning', icon: '🧭', priority: 'low' }, '2026-09-27')[0].id, 'low');
  assert.equal(filterQuests(quests, { ...INITIAL_FILTERS, sort: 'priority' }, '2026-09-27')[0].id, 'high');
  assert.equal(filterQuests(quests, { ...INITIAL_FILTERS, sort: 'date' }, '2026-09-27')[0].id, 'high');
  assert.equal(quests[0].id, 'low');
});

test('recurrence clamps month ends, handles leap years and advances late completions', () => {
  assert.equal(nextQuestDate({ ...starterQuests[0], dueDate: '2026-01-31', recurrence: 'monthly' }, '2026-01-31'), '2026-02-28');
  assert.equal(nextQuestDate({ ...starterQuests[0], dueDate: '2028-01-31', recurrence: 'monthly' }, '2028-01-31'), '2028-02-29');
  assert.equal(nextQuestDate({ ...starterQuests[0], dueDate: '2026-12-31', recurrence: 'daily' }, '2026-12-31'), '2027-01-01');
  assert.equal(nextQuestDate({ ...starterQuests[0], dueDate: '2026-09-01', recurrence: 'weekly' }, '2026-09-27'), '2026-10-04');
  assert.equal(nextQuestDate({ ...starterQuests[0], dueDate: '2026-10-10', recurrence: 'daily' }, '2026-09-27'), '2026-10-11');
  assert.equal(isValidDate('2026-02-30'), false);
});

test('chosen weekdays advance from Monday to Wednesday and wrap from Friday to Monday', () => {
  const quest = { ...starterQuests[0], recurrence: 'weekdays', repeatDays: [1, 3, 5], dueDate: '2026-12-21' };
  const saved = decodeQuests(encode([quest]));
  assert.equal(completeQuest(saved, quest.id, '2026-12-21', '2026-12-21T12:00:00.000Z')[1].dueDate, '2026-12-23');
  assert.equal(completeQuest(saved, quest.id, '2026-12-25', '2026-12-25T12:00:00.000Z')[1].dueDate, '2026-12-28');
});

test('every three days counts from completion when late, even across New Year', () => {
  const quest = { ...starterQuests[0], recurrence: 'interval', repeatEvery: 3, dueDate: '2026-12-24' };
  const saved = decodeQuests(encode([quest]));
  assert.equal(completeQuest(saved, quest.id, '2026-12-24', '2026-12-24T12:00:00.000Z')[1].dueDate, '2026-12-27');
  assert.equal(completeQuest(saved, quest.id, '2026-12-30', '2026-12-30T12:00:00.000Z')[1].dueDate, '2027-01-02');
});

test('rejects empty weekdays and intervals outside 2 to 7 while preserving older repeats', () => {
  const base = { ...starterQuests[0], dueDate: '2026-12-24' };
  assert.throws(() => decodeQuests(encode([{ ...base, recurrence: 'weekdays', repeatDays: [] }])));
  for (const repeatEvery of [1, 8]) {
    assert.throws(() => decodeQuests(encode([{ ...base, recurrence: 'interval', repeatEvery }])));
  }
  for (const recurrence of ['daily', 'weekly', 'monthly']) {
    const legacy = { ...base, recurrence };
    delete legacy.repeatDays;
    delete legacy.repeatEvery;
    assert.equal(JSON.stringify(decodeQuests(encode([legacy]))[0]), JSON.stringify({ ...base, recurrence }));
  }
});

test('completion preserves history, resets next objectives and generates only once', () => {
  const quest = { ...starterQuests[0], recurrence: 'daily', dueDate: '2026-09-27', objectives: [{ id: 'step', description: 'Finish', isComplete: true }] };
  const source = [quest];
  const updated = completeQuest(source, quest.id, '2026-09-27', '2026-09-27T12:00:00.000Z');
  assert.equal(updated.length, 2);
  assert.equal(updated[0].isComplete, true);
  assert.equal(updated[0].nextOccurrenceId, 'welcome.2');
  assert.equal(updated[1].isComplete, false);
  assert.equal(updated[1].objectives[0].isComplete, false);
  assert.equal(updated[1].dueDate, '2026-09-28');
  assert.equal(source[0].isComplete, false);
  assert.equal(completeQuest(updated, quest.id, '2026-09-27', '2026-09-27T12:00:00.000Z'), updated);
  const reopened = updated.map(q => q.id === quest.id ? { ...q, isComplete: false } : q);
  assert.equal(completeQuest(reopened, quest.id, '2026-09-27', '2026-09-27T12:00:00.000Z').length, 2);
  assert.equal(objectiveProgress(quest).complete, 1);
});

test('undoing a completion puts the quest back and preserves an edited successor', () => {
  const day = '2026-09-27';
  const now = day + 'T12:00:00.000Z';
  const original = { ...starterQuests[0], recurrence: 'daily', dueDate: day, updatedAt: now,
    objectives: [{ id: 'step', description: 'Finish', isComplete: true }] };
  const completed = completeQuest([original], original.id, day, now);
  const undone = undoCompletion(completed, original.id, now);
  assert.deepEqual({ ...undone[0], updatedAt: now }, original);
  assert.ok(undone[0].updatedAt > completed[0].updatedAt);
  assert.equal(undone[1].isArchived, true);
  const repeated = completeQuest(undone, original.id, '2026-09-28', now);
  assert.equal(repeated.length, 2);
  assert.equal(repeated[1].id, completed[1].id);
  assert.equal(repeated[1].isArchived, false);
  assert.equal(repeated[1].dueDate, '2026-09-29');
  assert.equal(repeated[1].objectives[0].isComplete, false);
  assert.equal(repeated[1].updatedAt, repeated[0].updatedAt);
  assert.ok(repeated[1].updatedAt > undone[1].updatedAt);
  assert.ok(repeated[0].updatedAt > undone[0].updatedAt);
  const again = undoCompletion(repeated, original.id, now);
  assert.deepEqual({ ...again[0], updatedAt: now }, original);
  assert.equal(again[1].isArchived, true);
  const edited = { ...repeated[1], questName: 'Changed', updatedAt: '2026-09-29T12:00:00.000Z' };
  assert.equal(undoCompletion([repeated[0], edited], original.id, now)[1], edited);
});

test('unfinished objectives and archived quests cannot generate recurrences', () => {
  const quest = { ...starterQuests[0], recurrence: 'daily', dueDate: '2026-09-27', objectives: [{ id: 'step', description: 'Finish', isComplete: false }] };
  const source = [quest];
  assert.equal(completeQuest(source, quest.id, '2026-09-27', '2026-09-27T12:00:00.000Z'), source);
  const archived = [{ ...quest, isArchived: true, objectives: [] }];
  assert.equal(completeQuest(archived, quest.id, '2026-09-27', '2026-09-27T12:00:00.000Z'), archived);
});

test('merge keeps matching IDs and imports new quests including archive history', () => {
  const source = [starterQuests[0]];
  const imported = [{ ...source[0], questName: 'Conflict' }, { ...source[0], id: 'new', isArchived: true }];
  const merged = mergeQuests(source, imported, '2026-09-27T12:00:00.000Z');
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, 'new');
  assert.equal(merged[0].isArchived, true);
});

test('loads quests saved before difficulty existed, rejects bad difficulty, accepts empty description', () => {
  const legacy = { ...starterQuests[0] };
  delete legacy.difficulty;
  assert.equal(decodeQuests(encode([legacy]))[0].difficulty, null);
  assert.equal(decodeQuests(encode([{ ...starterQuests[0], difficulty: 'hard' }]))[0].difficulty, 'hard');
  for (const difficulty of ['extreme', 3, '']) {
    assert.throws(() => decodeQuests(encode([{ ...starterQuests[0], difficulty }])));
  }
  assert.equal(decodeQuests(encode([{ ...starterQuests[0], description: '' }]))[0].description, '');
});

test('repeating quests are blue whatever their difficulty; unset difficulty counts as yellow', () => {
  const base = starterQuests[0];
  assert.equal(questKind({ ...base, difficulty: 'easy' }), 'easy');
  assert.equal(questKind({ ...base, difficulty: 'hard' }), 'hard');
  assert.equal(questKind({ ...base, difficulty: null }), 'medium');
  for (const recurrence of ['daily', 'weekly', 'monthly']) {
    assert.equal(questKind({ ...base, recurrence, dueDate: '2026-12-13', difficulty: 'hard' }), 'repeatable');
  }
  assert.equal(questKindLabel({ ...base, recurrence: 'daily', difficulty: 'hard' }), 'Daily · Hard');
  assert.equal(questKindLabel({ ...base, recurrence: 'weekly', difficulty: null }), 'Weekly');
  assert.equal(questKindLabel({ ...base, difficulty: 'easy' }), 'Easy');
  assert.equal(questKindLabel({ ...base, difficulty: null }), 'Quest');
});

test('difficulty filter matches one level, or only quests with no difficulty for "none"', () => {
  const base = starterQuests[0];
  const quests = [
    { ...base, id: 'easy', difficulty: 'easy' },
    { ...base, id: 'hard', difficulty: 'hard' },
    { ...base, id: 'unset', difficulty: null },
  ];
  const ids = difficulty => Array.from(filterQuests(quests, { ...INITIAL_FILTERS, difficulty }, '2026-12-13'), q => q.id);
  assert.deepEqual(ids(''), ['easy', 'hard', 'unset']);
  assert.deepEqual(ids('hard'), ['hard']);
  assert.deepEqual(ids('none'), ['unset']);
});

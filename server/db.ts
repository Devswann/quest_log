import { mkdirSync, readdirSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { addedOrder, type Quest } from "@/lib/quests";
import { shouldReplace } from "@/lib/sync";
import { readMigrations } from "./migrations.mjs";

// Development reads the SQL files directly. The runtime image only needs the bundle.
declare const BUNDLED_MIGRATIONS: ReturnType<typeof readMigrations>;

function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export const databasePath = process.env.QUEST_LOG_DB || "./data/quest-log.db";

export function openDatabase(path = databasePath) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path, { timeout: 5000 });
  try {
    const migrations = typeof BUNDLED_MIGRATIONS === "undefined" ? readMigrations() : BUNDLED_MIGRATIONS;
    transaction(db, () => {
      // The first migration creates meta itself.
      const initialized = db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'meta'").get();
      const applied = initialized ? db.prepare("SELECT key FROM meta").all().map(row => row.key) : [];
      for (const { name, sql } of migrations) {
        if (applied.includes(name)) continue;
        db.exec(sql);
        db.prepare("INSERT INTO meta (key, value) VALUES (?, 'applied')").run(name);
      }
    });
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

export function readQuests(db: DatabaseSync, since = 0): Quest[] {
  return db.prepare("SELECT data FROM quests WHERE revision > ? ORDER BY revision")
    .all(since).map(row => JSON.parse(String(row.data)));
}

export function sync(db: DatabaseSync, since: number, changes: Quest[]) {
  return transaction(db, () => {
    const counter = db.prepare("SELECT value FROM meta WHERE key = 'revision'").get();
    const initial = Number(counter?.value);
    if (!Number.isSafeInteger(initial) || initial < 0) throw new Error("Invalid revision counter");
    let revision = initial;
    const lookup = db.prepare("SELECT updated_at, data, revision FROM quests WHERE id = ?");
    const write = db.prepare(`
      INSERT INTO quests (id, data, updated_at, revision) VALUES (?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        data = excluded.data, updated_at = excluded.updated_at, revision = excluded.revision
    `);
    const ignored: string[] = [];
    const rejected: Quest[] = [];
    for (const quest of changes) {
      const stored = lookup.get(quest.id);
      if (stored && !shouldReplace(quest, { updatedAt: String(stored.updated_at) })) {
        ignored.push(quest.id);
        if (Number(stored.revision) <= since) rejected.push(JSON.parse(String(stored.data)));
        continue;
      }
      write.run(quest.id, JSON.stringify(quest), quest.updatedAt, ++revision);
    }
    if (revision !== initial) {
      db.prepare("UPDATE meta SET value = ? WHERE key = 'revision'").run(String(revision));
    }
    const journalId = String(db.prepare("SELECT value FROM meta WHERE key = 'journal_id'").get()?.value);
    return { revision, journalId, ignored, quests: [...readQuests(db, since), ...rejected].sort(addedOrder) };
  });
}

export function backup(path: string) {
  const directory = join(dirname(path), "backups");
  mkdirSync(directory, { recursive: true });
  const timestamp = new Date().toISOString().replaceAll(":", "-");
  const destination = join(directory, `quest-log-${timestamp}.db`);
  // Opening an existing database read-only also prevents backing up an accidental empty file.
  const db = new DatabaseSync(path, { readOnly: true, timeout: 5000 });
  try {
    db.prepare("VACUUM INTO ?").run(destination);
  } finally {
    db.close();
  }
  // A restored snapshot must be distinguishable even after its counter catches up.
  const copy = openDatabase(destination);
  try {
    copy.exec("UPDATE meta SET value = lower(hex(randomblob(16))) WHERE key = 'journal_id'");
  } finally {
    copy.close();
  }
  const copies = readdirSync(directory)
    .filter(name => /^quest-log-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z\.db$/.test(name))
    .sort().reverse();
  for (const old of copies.slice(14)) unlinkSync(join(directory, old));
  console.log("Backup written to", destination);
}

import { DBSchema, IDBPDatabase, IDBPTransaction, openDB } from "idb";
import { addedOrder, decodeQuests, MAX_QUESTS, Quest, starterQuests } from "@/lib/quests";
import { applyResponse, Cursor, decodeResponse, isStarter, serverOrigin, SyncRequest } from "@/lib/sync";

export type Connection = { address: string; token: string };
type Settings = Cursor & Connection & { rejected: boolean };
export type Journal = { quests: Quest[]; waiting: Quest[]; settings: Settings };
export const disconnected: Settings = { address: "", token: "", lastRevision: 0, journalId: null, rejected: false };

interface JournalDB extends DBSchema {
  quests: { key: string; value: Quest };
  outbox: { key: string; value: string };
  settings: { key: "sync"; value: Settings };
}

const stores = ["quests", "outbox", "settings"] as const;
type Write = IDBPTransaction<JournalDB, typeof stores, "readwrite">;
export type Database = IDBPDatabase<JournalDB>;

export function openJournal() {
  return openDB<JournalDB>("quest-log", 1, {
    upgrade(db) {
      const quests = db.createObjectStore("quests", { keyPath: "id" });
      for (const quest of starterQuests) void quests.add(quest);
      db.createObjectStore("outbox");
      db.createObjectStore("settings").add(disconnected, "sync");
    },
  });
}

function validateSettings(value: Settings | undefined): Settings {
  if (!value || typeof value.address !== "string" || typeof value.token !== "string"
    || (value.address ? serverOrigin(value.address) !== value.address || !value.token.trim() : value.token !== "")
    || typeof value.rejected !== "boolean" || !Number.isSafeInteger(value.lastRevision) || value.lastRevision < 0
    || !(value.journalId === null || (typeof value.journalId === "string" && value.journalId.trim()))) {
    throw new Error("Invalid sync settings");
  }
  return value;
}

async function read(tx: Write | IDBPTransaction<JournalDB, typeof stores, "readonly">): Promise<Journal> {
  const [raw, ids, settings] = await Promise.all([
    tx.objectStore("quests").getAll(), tx.objectStore("outbox").getAllKeys(), tx.objectStore("settings").get("sync"),
  ]);
  const quests = decodeQuests(JSON.stringify({ version: 1, quests: raw })).sort(addedOrder);
  const pending = new Set(ids);
  const waiting = quests.filter(q => pending.has(q.id));
  if (waiting.length !== ids.length || waiting.some(isStarter)) throw new Error("Invalid outbox");
  return { quests, waiting, settings: validateSettings(settings) };
}

export async function readJournal(db: Database) {
  const tx = db.transaction(stores);
  const [journal] = await Promise.all([read(tx), tx.done]);
  return journal;
}

export function withChanges(current: Quest[], changes: Quest[]) {
  const merged = new Map(current.map(q => [q.id, q]));
  for (const q of changes) merged.set(q.id, q);
  return Array.from(merged.values()).sort(addedOrder);
}

export async function saveChanges(db: Database, changes: Quest[]) {
  const tx = db.transaction(stores, "readwrite");
  const quests = tx.objectStore("quests");
  const outbox = tx.objectStore("outbox");
  await Promise.all([...changes.flatMap(q => [quests.put(q), outbox.put(q.id, q.id)]),
    quests.count().then(count => { if (count > MAX_QUESTS) tx.abort(); }), tx.done]);
}

function queueAll(tx: Write, quests: Quest[]) {
  const outbox = tx.objectStore("outbox");
  return quests.filter(q => !isStarter(q)).map(q => outbox.put(q.id, q.id));
}

// Starting over also clears a rejected token: pressing Connect is a request to try again,
// for example after correcting the address or the token on the server.
export async function connect(db: Database, connection: Connection | null) {
  const tx = db.transaction(stores, "readwrite");
  const { quests } = await read(tx);
  const next = { ...disconnected, ...connection };
  await Promise.all([...queueAll(tx, quests), tx.objectStore("settings").put(next, "sync"), tx.done]);
}

export async function commitResponse(db: Database, used: Settings, request: SyncRequest,
  response: ReturnType<typeof decodeResponse> | "rejected") {
  const tx = db.transaction(stores, "readwrite");
  const { settings, quests, waiting } = await read(tx);
  if (settings.lastRevision !== used.lastRevision || settings.journalId !== used.journalId ||
      settings.address !== used.address || settings.token !== used.token || settings.rejected) return null;
  const config = tx.objectStore("settings");
  if (response === "rejected") {
    await Promise.all([config.put({ ...settings, rejected: true }, "sync"), tx.done]);
    return { notices: [], reset: false };
  }
  const result = applyResponse(settings, request, waiting, response);
  const records = tx.objectStore("quests");
  const outbox = tx.objectStore("outbox");
  const starter = quests.find(isStarter);
  if (withChanges(quests.filter(q => q !== starter), result.save).length > MAX_QUESTS) throw new Error("Too many quests");
  await Promise.all([
    ...(starter ? [records.delete(starter.id)] : []),
    ...result.save.map(q => records.put(q)),
    ...result.finished.map(id => outbox.delete(id)),
    ...(result.reset ? queueAll(tx, quests) : []),
    config.put({ ...settings, journalId: result.journalId, lastRevision: result.lastRevision }, "sync"),
    tx.done,
  ]);
  return result;
}

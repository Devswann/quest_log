import { decodeQuests, starterQuests, UNKNOWN_TIME, type Quest } from "./quests";

export function shouldReplace(incoming: Pick<Quest, "updatedAt">, stored: Pick<Quest, "updatedAt">) {
  return Date.parse(incoming.updatedAt) >= Date.parse(stored.updatedAt);
}

export type Cursor = { lastRevision: number; journalId: string | null };
export type SyncRequest = { since: number; changes: Quest[] };

export function isStarter(quest: Quest) {
  return quest.id === starterQuests[0].id && JSON.stringify(quest) === JSON.stringify(starterQuests[0]);
}

export function buildRequest(waiting: Quest[], lastRevision: number): SyncRequest {
  const changes: Quest[] = [];
  const encoder = new TextEncoder();
  let bytes = 64; // Envelope and revision
  for (const quest of waiting) {
    if (isStarter(quest)) continue;
    bytes += encoder.encode(JSON.stringify(quest)).length + 1;
    if (changes.length && bytes > 1_000_000) break;
    changes.push(quest);
  }
  return { since: lastRevision, changes };
}

export function decodeResponse(value: unknown, request?: SyncRequest, cursor?: Cursor) {
  if (!value || typeof value !== "object"
    || !("revision" in value) || typeof value.revision !== "number" || !Number.isSafeInteger(value.revision) || value.revision < 0
    || !("journalId" in value) || typeof value.journalId !== "string" || !value.journalId.trim()
    || !("ignored" in value) || !Array.isArray(value.ignored) || !("quests" in value)) {
    throw new Error("Invalid sync response");
  }
  const quests = decodeQuests(JSON.stringify({ version: 1, quests: value.quests }));
  const ids = new Set(quests.map(q => q.id));
  const ignored = new Set<string>();
  for (const id of value.ignored) {
    if (typeof id !== "string" || !ids.has(id) || ignored.has(id)) throw new Error("Invalid ignored ID");
    ignored.add(id);
  }
  const response = { revision: value.revision, journalId: value.journalId, quests, ignored };
  if (request && cursor && !needsResync(cursor, response)) {
    const sent = new Set(request.changes.map(q => q.id));
    if (request.changes.some(q => !ids.has(q.id)) || Array.from(ignored).some(id => !sent.has(id))) {
      throw new Error("Incomplete sync response");
    }
  }
  return response;
}

function needsResync(cursor: Cursor, response: { journalId: string; revision: number }) {
  return (cursor.journalId !== null && cursor.journalId !== response.journalId) || response.revision < cursor.lastRevision;
}

function content(quest: Quest) {
  return JSON.stringify({ ...quest, updatedAt: undefined, createdAt: undefined, importedAt: undefined });
}

export function applyResponse(cursor: Cursor, request: SyncRequest, waiting: Quest[], response: ReturnType<typeof decodeResponse>) {
  const { journalId, revision, ignored } = response;
  const reset = needsResync(cursor, response);
  const save: Quest[] = [];
  const finished: string[] = [];
  const notices: Quest[] = [];
  if (reset) return { reset, journalId, lastRevision: 0, save, finished, notices };

  const sent = new Map(request.changes.map(q => [q.id, q]));
  const pending = new Map(waiting.map(q => [q.id, q]));
  for (const quest of response.quests) {
    const local = pending.get(quest.id);
    if (local) {
      // This also protects changes waiting for a later batch.
      if (sent.get(quest.id)?.updatedAt !== local.updatedAt) continue;
      finished.push(quest.id);
      const generated = local.updatedAt === UNKNOWN_TIME && /\.\d+$/.test(local.id) && !local.importedAt;
      if (ignored.has(quest.id) && !generated && content(local) !== content(quest)) {
        notices.push(local);
      }
    }
    save.push(quest);
  }
  return { reset, journalId, lastRevision: revision, save, finished, notices };
}

export function serverOrigin(address: string): string | null {
  if (!/^https?:\/\//i.test(address.trim())) return null;
  try {
    const url = new URL(address);
    if (url.username || url.password) return null;
    if (url.protocol === "https:") return url.origin;
    const host = url.hostname;
    const [a, b] = host.split(".").map(Number);
    // URL normalizes alternate numeric IPv4 spellings before we check the ranges.
    const privateIp = /^\d+\.\d+\.\d+\.\d+$/.test(host) &&
      (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127));
    if (privateIp || /^[a-z0-9_-]+$/i.test(host) || /\.(local|lan|home\.arpa)$/.test(host)) return url.origin;
  } catch { /* Invalid URL */ }
  return null;
}

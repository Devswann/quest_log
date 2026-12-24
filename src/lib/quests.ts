import { nextOccurrenceId } from "./ids";
import { isValidDate } from "./dates";

export type Objective = {
  id: string;
  description: string;
  isComplete: boolean;
};

export const QUEST_ICONS = [
  { value: "⚔️", label: "Crossed swords" },
  { value: "🛡️", label: "Shield" },
  { value: "📜", label: "Scroll" },
  { value: "🗺️", label: "Map" },
  { value: "🧭", label: "Compass" },
  { value: "🧪", label: "Potion" },
  { value: "🔮", label: "Crystal ball" },
  { value: "🐉", label: "Dragon" },
  { value: "⛏️", label: "Pickaxe" },
  { value: "🌿", label: "Herb" },
] as const;

export type QuestIcon = (typeof QUEST_ICONS)[number]["value"];
export type Priority = "low" | "normal" | "high";
export type Difficulty = "easy" | "medium" | "hard";
export const DIFFICULTIES: { value: Difficulty; label: string }[] = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];
export const RECURRENCE_LABELS = {
  none: "Does not repeat", daily: "Daily", weekly: "Weekly", monthly: "Monthly",
  weekdays: "On chosen days", interval: "Every few days",
};
export type Recurrence = keyof typeof RECURRENCE_LABELS;
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export type QuestView = "active" | "completed" | "archived" | "today" | "upcoming" | "overdue";
export type QuestFilters = {
  view: QuestView;
  search: string;
  section: string;
  icon: string;
  priority: string;
  difficulty: string; // "" = all, "none" = not set, or a Difficulty
  sort: "manual" | "date" | "priority" | "name";
};
export const INITIAL_FILTERS: QuestFilters = { view: "active", search: "", section: "", icon: "", priority: "", difficulty: "", sort: "manual" };
// True while anything other than the view or sort order is hiding quests.
export function isFiltering(filters: QuestFilters) {
  return Boolean(filters.search.trim() || filters.section || filters.icon || filters.priority || filters.difficulty);
}
export const DEFAULT_QUEST_ICON: QuestIcon = "⚔️";
const questIconValues = new Set<string>(QUEST_ICONS.map(icon => icon.value));

export type Quest = {
  id: string;
  questName: string;
  description: string;
  section: string;
  icon: QuestIcon;
  isComplete: boolean;
  objectives: Objective[];
  dueDate: string | null;
  priority: Priority;
  difficulty: Difficulty | null;
  isArchived: boolean;
  recurrence: Recurrence;
  repeatDays: number[] | null;
  repeatEvery: number | null;
  nextOccurrenceId: string | null;
  createdAt: string;
  updatedAt: string;
  importedAt: string | null;
};

export const MAX_QUESTS = 10000;
export const UNKNOWN_TIME = "1970-01-01T00:00:00.000Z";

function isRecurrence(value: unknown): value is Recurrence {
  return typeof value === "string" && Object.hasOwn(RECURRENCE_LABELS, value);
}

function isTimestamp(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value;
}

export const starterQuests: Quest[] = [{
  id: "welcome",
  questName: "Your adventure begins",
  description: "Every great adventure starts with a single step.\n\nCreate your first quest: choose a goal, describe what success looks like, and give it a section such as Home, Work, or Learning.\n\nWhen you finish, mark it complete. Your progress will be kept on this device.",
  section: "Getting started",
  icon: DEFAULT_QUEST_ICON,
  isComplete: false,
  objectives: [],
  dueDate: null,
  priority: "normal",
  difficulty: null,
  isArchived: false,
  recurrence: "none",
  repeatDays: null,
  repeatEvery: null,
  nextOccurrenceId: null,
  createdAt: UNKNOWN_TIME,
  updatedAt: UNKNOWN_TIME,
  importedAt: null,
}];

export function encodeQuests(quests: Quest[]) {
  return JSON.stringify({ version: 1, quests }, null, 2);
}

export function objectiveProgress(quest: Quest) {
  return { complete: quest.objectives.filter(item => item.isComplete).length, total: quest.objectives.length };
}

// Drives the quest color: repeatable quests are blue; one-off quests are
// green/yellow/red by difficulty, and yellow when no difficulty is set.
export type QuestKind = Difficulty | "repeatable";
export function questKind(quest: Quest): QuestKind {
  if (quest.recurrence !== "none") return "repeatable";
  return quest.difficulty ?? "medium";
}

export function repeatLabel(quest: Quest): string {
  if (quest.repeatDays) return quest.repeatDays.map(day => WEEKDAYS[day].slice(0, 3)).join(", ");
  if (quest.repeatEvery) return `Every ${quest.repeatEvery} days`;
  return RECURRENCE_LABELS[quest.recurrence];
}

// Text that goes with the color, so color never carries meaning alone: "Daily · Hard", "Easy", "Quest".
export function questKindLabel(quest: Quest): string {
  const difficulty = DIFFICULTIES.find(item => item.value === quest.difficulty)?.label;
  if (quest.recurrence !== "none") return [repeatLabel(quest), difficulty].filter(Boolean).join(" · ");
  return difficulty ?? "Quest";
}

export function matchesView(quest: Quest, view: QuestView, today: string) {
  if (view === "archived") return quest.isArchived;
  if (quest.isArchived) return false;
  if (view === "completed") return quest.isComplete;
  if (quest.isComplete) return false;
  if (view === "active") return true;
  if (!quest.dueDate) return false;
  if (view === "today") return quest.dueDate === today;
  if (view === "overdue") return quest.dueDate < today;
  return quest.dueDate > today;
}

export function filterQuests(quests: Quest[], filters: QuestFilters, today: string) {
  const search = filters.search.trim().toLocaleLowerCase();
  const result = quests.filter(quest => matchesView(quest, filters.view, today)
    && (!filters.section || quest.section === filters.section)
    && (!filters.icon || quest.icon === filters.icon)
    && (!filters.priority || quest.priority === filters.priority)
    && (!filters.difficulty || (filters.difficulty === "none" ? quest.difficulty === null : quest.difficulty === filters.difficulty))
    && (!search || [quest.questName, quest.description, quest.section, ...quest.objectives.map(item => item.description)].some(text => text.toLocaleLowerCase().includes(search))));
  const rank = { high: 0, normal: 1, low: 2 };
  if (filters.sort === "date") result.sort((a, b) => (a.dueDate ?? "9999-12-31").localeCompare(b.dueDate ?? "9999-12-31"));
  if (filters.sort === "priority") result.sort((a, b) => rank[a.priority] - rank[b.priority]);
  if (filters.sort === "name") result.sort((a, b) => a.questName.localeCompare(b.questName));
  return result;
}

// A completed repeating quest produces one future occurrence, never a backlog.
// Monthly dates clamp to the last valid day (Jan 31 → Feb 28).
export function nextQuestDate({ dueDate, recurrence, repeatDays, repeatEvery }: Quest, today: string): string {
  const base = dueDate && dueDate > today ? dueDate : today;
  const next = new Date(`${base}T12:00:00Z`);
  if (recurrence === "monthly") {
    const day = next.getUTCDate();
    next.setUTCDate(1);
    next.setUTCMonth(next.getUTCMonth() + 1);
    const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
    next.setUTCDate(Math.min(day, lastDay));
  } else if (repeatDays) {
    const weekday = next.getUTCDay();
    const target = repeatDays.find(day => day > weekday) ?? repeatDays[0] + 7;
    next.setUTCDate(next.getUTCDate() + target - weekday);
  } else {
    const days = repeatEvery ?? (recurrence === "weekly" ? 7 : 1);
    next.setUTCDate(next.getUTCDate() + days);
  }
  const value = next.toISOString().slice(0, 10);
  if (!isValidDate(value)) throw new Error("Next date exceeds the supported calendar range");
  return value;
}

export function completeQuest(quests: Quest[], id: string, today: string, now: string): Quest[] {
  const quest = quests.find(item => item.id === id);
  if (!quest || quest.isArchived || quest.isComplete || quest.objectives.some(item => !item.isComplete)) return quests;
  const successor = quest.recurrence !== "none" && !quest.nextOccurrenceId
    ? nextOccurrenceId(id) : quest.nextOccurrenceId;
  const next = quests.find(item => item.id === successor);
  const restore = !quest.nextOccurrenceId && next?.isArchived;
  // A new occurrence gets the oldest possible time, so any real edit of it on another device wins.
  // Bringing back an archived one is a real edit: it must beat the archived copy on the server.
  const updatedAt = editTime(quest.updatedAt, restore ? editTime(next.updatedAt, now) : now);
  const updated = quests.map(item => item.id === id
    ? { ...item, isComplete: true, updatedAt, nextOccurrenceId: successor } : item);
  if (successor && !quest.nextOccurrenceId && (!next || restore)) {
    const occurrence = {
      ...quest, id: successor, createdAt: next?.createdAt ?? now, importedAt: null,
      updatedAt: restore ? updatedAt : UNKNOWN_TIME,
      dueDate: nextQuestDate(quest, today),
      objectives: quest.objectives.map(item => ({ ...item, isComplete: false })),
    };
    if (next) updated[quests.indexOf(next)] = occurrence;
    else updated.push(occurrence);
  }
  return updated;
}

// Takes back a completion made by mistake. The next occurrence is archived too, but only while it is
// untouched: once edited, it is the user's work and stays. It can't be removed, because the server may have it.
export function undoCompletion(quests: Quest[], id: string, now: string): Quest[] {
  const quest = quests.find(item => item.id === id);
  if (!quest?.isComplete) return quests;
  const next = quests.find(item => item.id === quest.nextOccurrenceId);
  const untouched = next && (next.updatedAt === UNKNOWN_TIME || next.updatedAt === quest.updatedAt);
  return quests.map(item => {
    if (item === quest) return { ...item, isComplete: false, updatedAt: editTime(item.updatedAt, now),
      nextOccurrenceId: untouched ? null : item.nextOccurrenceId };
    if (untouched && item === next) return { ...item, isArchived: true, updatedAt: editTime(item.updatedAt, now) };
    return item;
  });
}

// An edit always counts as newer than the version it was made from, even if this device's clock is slow.
export function editTime(previous: string, now: string) {
  return new Date(Math.max(Date.parse(previous) + 1, Date.parse(now))).toISOString();
}

export function addedOrder(a: Quest, b: Quest) {
  return Date.parse(a.createdAt) - Date.parse(b.createdAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function mergeQuests(current: Quest[], imported: Quest[], now: string) {
  const ids = new Set(current.map(quest => quest.id));
  const added = imported.filter(quest => !ids.has(quest.id));
  if (current.length + added.length > MAX_QUESTS) throw new Error("Too many quests");
  return added.map(quest => ({ ...quest, importedAt: now }));
}

export function replaceQuests(current: Quest[], imported: Quest[], now: string) {
  const previous = new Map(current.map(q => [q.id, q]));
  const changes = imported.map(quest => {
    const existing = previous.get(quest.id);
    previous.delete(quest.id);
    return { ...quest, importedAt: now, updatedAt: editTime(quest.updatedAt, existing ? editTime(existing.updatedAt, now) : now) };
  });
  if (changes.length + previous.size > MAX_QUESTS) throw new Error("Too many quests");
  return [...changes, ...Array.from(previous.values()).filter(q => !q.isArchived)
    .map(q => ({ ...q, isArchived: true, updatedAt: editTime(q.updatedAt, now) }))];
}

// Only IDs touched by this import are in the snapshot. A missing prior value means an addition.
export function undoImport(current: Quest[], before: Map<string, Quest | undefined>, now: string) {
  return current.filter(q => before.has(q.id)).map(q => ({
    ...(before.get(q.id) ?? { ...q, isArchived: true }), updatedAt: editTime(q.updatedAt, now),
  }));
}

// Treat browser storage as external input, rather than trusting a TypeScript cast.
export function decodeQuests(raw: string): Quest[] {
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== "object" || !("version" in data) || data.version !== 1 || !("quests" in data) || !Array.isArray(data.quests)) {
    throw new Error("Unsupported saved quest data");
  }
  if (data.quests.length > MAX_QUESTS) throw new Error("Too many saved quests");
  const ids = new Set<string>();
  const quests: Quest[] = [];
  for (const quest of data.quests) {
    if (!quest || typeof quest !== "object" || typeof quest.id !== "string" || !quest.id || ids.has(quest.id) || typeof quest.questName !== "string" || !quest.questName.trim() || quest.questName.length > 100 || typeof quest.description !== "string" || quest.description.length > 5000 || typeof quest.section !== "string" || !quest.section.trim() || quest.section.length > 50 || typeof quest.isComplete !== "boolean") {
      throw new Error("Invalid saved quest data");
    }
    const objectives = "objectives" in quest ? quest.objectives : [];
    const dueDate = "dueDate" in quest ? quest.dueDate : null;
    const icon = "icon" in quest ? quest.icon : DEFAULT_QUEST_ICON;
    const priority = "priority" in quest ? quest.priority : "normal";
    const difficulty = "difficulty" in quest ? quest.difficulty : null;
    const isArchived = "isArchived" in quest ? quest.isArchived : false;
    const recurrence = "recurrence" in quest ? quest.recurrence : "none";
    const repeatDays = quest.repeatDays ?? null;
    const repeatEvery = quest.repeatEvery ?? null;
    const nextOccurrenceId = "nextOccurrenceId" in quest ? quest.nextOccurrenceId : null;
    const createdAt = "createdAt" in quest ? quest.createdAt : UNKNOWN_TIME;
    const updatedAt = "updatedAt" in quest ? quest.updatedAt : UNKNOWN_TIME;
    const importedAt = "importedAt" in quest ? quest.importedAt : null;
    if (importedAt !== null && !isTimestamp(importedAt)) throw new Error("Invalid import timestamp");
    if (!isTimestamp(createdAt) || !isTimestamp(updatedAt)) throw new Error("Invalid quest timestamp");
    if (!Array.isArray(objectives) || objectives.length > 50) throw new Error("Invalid saved quest objectives");
    if (dueDate !== null && (typeof dueDate !== "string" || !isValidDate(dueDate))) throw new Error("Invalid saved quest date");
    if (typeof icon !== "string" || !questIconValues.has(icon)) throw new Error("Invalid saved quest icon");
    if (priority !== "low" && priority !== "normal" && priority !== "high") throw new Error("Invalid quest priority");
    if (difficulty !== null && difficulty !== "easy" && difficulty !== "medium" && difficulty !== "hard") throw new Error("Invalid quest difficulty");
    if (typeof isArchived !== "boolean") throw new Error("Invalid archive status");
    if (!isRecurrence(recurrence)) throw new Error("Invalid recurrence");
    if (recurrence === "weekdays") {
      if (!Array.isArray(repeatDays) || !repeatDays.length || repeatDays.length > 7 ||
        !repeatDays.every((day, i) => Number.isInteger(day) && day >= 0 && day <= 6 && (i === 0 || day > repeatDays[i - 1]))) {
        throw new Error("Invalid repeat days");
      }
    } else if (repeatDays !== null) throw new Error("Unexpected repeat days");
    if (recurrence === "interval") {
      if (!Number.isInteger(repeatEvery) || repeatEvery < 2 || repeatEvery > 7) throw new Error("Invalid repeat interval");
    } else if (repeatEvery !== null) throw new Error("Unexpected repeat interval");
    if (recurrence !== "none" && !dueDate) throw new Error("Repeating quests require a date");
    if (nextOccurrenceId !== null && (typeof nextOccurrenceId !== "string" || !nextOccurrenceId || nextOccurrenceId === quest.id)) throw new Error("Invalid next occurrence");
    const objectiveIds = new Set<string>();
    for (const objective of objectives) {
      if (!objective || typeof objective !== "object" || typeof objective.id !== "string" || !objective.id || objectiveIds.has(objective.id) || typeof objective.description !== "string" || !objective.description.trim() || objective.description.length > 200 || typeof objective.isComplete !== "boolean") {
        throw new Error("Invalid saved quest objectives");
      }
      objectiveIds.add(objective.id);
    }
    ids.add(quest.id);
    quests.push({ id: quest.id, questName: quest.questName, description: quest.description, section: quest.section, icon: icon as QuestIcon, isComplete: quest.isComplete, objectives, dueDate, priority, difficulty, isArchived, recurrence, repeatDays, repeatEvery, nextOccurrenceId, createdAt, updatedAt, importedAt });
  }
  return quests;
}

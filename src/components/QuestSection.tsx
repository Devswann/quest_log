"use client";

import { useRef, useState } from "react";
import { QuestCalendar } from "./QuestCalendar";
import QuestIndex from "./QuestIndex";
import QuestBackup from "./QuestBackup";
import QuestForm, { Editor, QuestFields } from "./QuestForm";
import { EmptyDetail, QuestDetail } from "./QuestDetail";
import UndoNotice from "./UndoNotice";
import { createQuestId } from "@/lib/ids";
import { useQuestStorage } from "@/hooks/useQuestStorage";
import { useToday } from "@/hooks/useToday";
import { completeQuest, filterQuests, INITIAL_FILTERS, Quest, QuestFilters } from "@/lib/quests";

// Owns the single authoritative quest array (via useQuestStorage) plus interface state.
// Everything shown in the index and details is derived from that array during render.
export default function QuestSection() {
  const { quests, setQuests, status: storage, message: storageMessage } = useQuestStorage();
  const today = useToday();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filters, setFilters] = useState<QuestFilters>(INITIAL_FILTERS);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [undoArchive, setUndoArchive] = useState<string | null>(null);
  const [undoImport, setUndoImport] = useState<Quest[] | null>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const newButton = useRef<HTMLButtonElement>(null);

  const loading = storage === "loading";
  const completedCount = quests.filter(q => q.isComplete && !q.isArchived).length;
  const activeCount = quests.filter(q => !q.isComplete && !q.isArchived).length;
  const visibleQuests = filterQuests(quests, filters, today);
  const selected = visibleQuests.find(q => q.id === selectedId) ?? visibleQuests[0];

  function focusDetails() { requestAnimationFrame(() => detailHeading.current?.focus()); }
  function focusAfterClosing() { if (selected) focusDetails(); else newButton.current?.focus(); }
  function updateQuest(id: string, change: (quest: Quest) => Quest) {
    const updatedAt = new Date().toISOString();
    setQuests(current => current.map(quest => quest.id === id ? { ...change(quest), updatedAt } : quest));
  }

  function openEditor(next: Editor) { setEditor(next); setCalendarOpen(false); }
  function openCalendar() { setCalendarOpen(true); setEditor(null); }

  function save(fields: QuestFields) {
    const now = new Date().toISOString();
    const existing = editor?.kind === "edit" ? editor.quest : undefined;
    // Adding or unchecking an objective reopens a completed quest.
    const remainsComplete = Boolean(existing?.isComplete && fields.objectives.every(item => item.isComplete));
    const quest: Quest = existing
      ? { ...existing, ...fields, updatedAt: now, isComplete: remainsComplete }
      : { ...fields, id: createQuestId(), createdAt: now, updatedAt: now, isComplete: false, isArchived: false, nextOccurrenceId: null };
    setQuests(prev => existing ? prev.map(q => q.id === quest.id ? quest : q) : [...prev, quest]);
    setFilters({ ...INITIAL_FILTERS, view: quest.isArchived ? "archived" : quest.isComplete ? "completed" : "active" });
    setSelectedId(quest.id);
    setEditor(null);
    setAnnouncement(existing ? "Quest updated." : "Quest accepted.");
    focusDetails();
  }

  function changeFilters(next: QuestFilters) { setFilters(next); setSelectedId(null); setEditor(null); setCalendarOpen(false); }

  function selectQuest(quest: Quest) { setSelectedId(quest.id); setEditor(null); setCalendarOpen(false); focusDetails(); }

  function selectCalendarQuest(quest: Quest) {
    setFilters({ ...INITIAL_FILTERS, view: quest.isComplete ? "completed" : "active" });
    selectQuest(quest);
  }

  function toggleComplete(quest: Quest) {
    try {
      if (quest.isComplete) {
        updateQuest(quest.id, item => ({ ...item, isComplete: false }));
        setAnnouncement("Quest reopened. Find it in Active. Any existing next occurrence is kept.");
      } else {
        const updated = completeQuest(quests, quest.id, today, new Date().toISOString());
        if (updated === quests) return;
        setQuests(updated);
        setAnnouncement(updated.length > quests.length ? "Quest completed. A new recurring quest is ready in Active." : "Quest completed. Find it in Completed.");
      }
      focusDetails();
    } catch { setAnnouncement("Could not schedule the next occurrence. Choose an earlier date, then try again."); }
  }

  function toggleObjective(quest: Quest, objectiveId: string) {
    const wasComplete = quest.objectives.find(item => item.id === objectiveId)?.isComplete ?? false;
    updateQuest(quest.id, item => ({
      ...item,
      isComplete: wasComplete ? false : item.isComplete,
      objectives: item.objectives.map(objective => objective.id === objectiveId ? { ...objective, isComplete: !objective.isComplete } : objective),
    }));
    setAnnouncement(wasComplete ? "Objective reopened; quest is active again." : "Objective completed.");
  }

  function archive(quest: Quest) {
    updateQuest(quest.id, item => ({ ...item, isArchived: true }));
    setUndoArchive(quest.id);
    setAnnouncement("Quest archived. Undo or restore it from Archive.");
    newButton.current?.focus();
  }

  function restore(quest: Quest) {
    updateQuest(quest.id, item => ({ ...item, isArchived: false }));
    setUndoArchive(null);
    setAnnouncement("Quest restored. Find it in Active or Completed.");
    newButton.current?.focus();
  }

  function importJournal(imported: Quest[]) {
    setUndoImport(quests);
    setQuests(imported);
    setEditor(null);
    setCalendarOpen(false);
    setSelectedId(null);
    setFilters(INITIAL_FILTERS);
    setUndoArchive(null);
  }

  function undoLastImport() {
    if (!undoImport) return;
    setQuests(undoImport);
    setUndoImport(null);
    setUndoArchive(null);
    setEditor(null);
    setCalendarOpen(false);
    setSelectedId(null);
    setAnnouncement("Import undone. Previous journal restored.");
  }

  function undoLastArchive() {
    if (!undoArchive) return;
    updateQuest(undoArchive, item => ({ ...item, isArchived: false }));
    setUndoArchive(null);
    setAnnouncement("Archive undone.");
  }

  function renderPanel() {
    if (calendarOpen) return <QuestCalendar quests={quests.filter(quest => !quest.isArchived)} onSelectQuest={selectCalendarQuest} onClose={() => { setCalendarOpen(false); focusAfterClosing(); }} />;
    if (editor) return <QuestForm key={editor.kind === "edit" ? editor.quest.id : "new"} editor={editor} onSave={save} onCancel={() => { setEditor(null); focusAfterClosing(); }} />;
    if (selected) return <QuestDetail
      quest={selected}
      today={today}
      headingRef={detailHeading}
      onToggleComplete={() => toggleComplete(selected)}
      onToggleObjective={objectiveId => toggleObjective(selected, objectiveId)}
      onEdit={() => setEditor({ kind: "edit", quest: selected })}
      onArchive={() => archive(selected)}
      onRestore={() => restore(selected)}
    />;
    return <EmptyDetail loading={loading} headingRef={detailHeading} onCreate={() => setEditor({ kind: "new" })} />;
  }

  return <main id="main-content" className="app-shell">
    <section className="quest-window" aria-labelledby="log-title">
      <header className="window-header">
        <span className="book-emblem" aria-hidden="true">✦</span>
        <div><p className="eyebrow">The adventurer’s journal</p><h1 id="log-title">Quest Log</h1></div>
        <span className="edition">VOLUME I</span>
      </header>

      <div className="toolbar">
        <p><strong>{activeCount}</strong> active <span aria-hidden="true">·</span> <strong>{completedCount}</strong> completed</p>
        <div className="toolbar-actions">
          <button type="button" disabled={loading} onClick={openCalendar}>Calendar</button>
          <button ref={newButton} className="red-button" disabled={loading} onClick={() => openEditor({ kind: "new" })}>＋ New quest</button>
        </div>
      </div>

      <QuestBackup quests={quests} loading={loading} onAnnouncement={setAnnouncement} onImport={importJournal} />
      {undoImport && <UndoNotice
        message="Previous journal available until another import or refresh. Undo will replace the current journal, including edits made since import."
        undoLabel="Undo import"
        onUndo={undoLastImport}
        onDismiss={() => setUndoImport(null)}
      />}
      {undoArchive && <UndoNotice
        message="Quest moved to Archive. Restore it any time from Archive."
        undoLabel="Undo archive"
        onUndo={undoLastArchive}
        onDismiss={() => setUndoArchive(null)}
      />}
      {storageMessage && <p className="storage-warning" role="alert">{storageMessage}</p>}

      <div className="quest-layout">
        <QuestIndex quests={quests} filters={filters} today={today} loading={loading} selectedId={!editor && !calendarOpen ? selected?.id : undefined} onFilters={changeFilters} onSelect={selectQuest} />
        <section className="parchment" aria-label={calendarOpen ? "Quest calendar" : "Quest details"}>
          {renderPanel()}
        </section>
      </div>

      <footer className="window-footer">
        <span>{storage === "ready" ? "● Saved in this browser" : loading ? "Loading local quests" : "○ Session only — saving unavailable"}</span>
      </footer>
    </section>
    <p role="status" className="announcement">{announcement}</p>
    <p className="page-note">Your journal stays on this device and browser. Clearing site data clears your quests.</p>
  </main>;
}

"use client";

import { useEffect, useRef, useState } from "react";
import { PhoneListBar, PhoneMenu, PhoneNav, PhonePanelBar, PhoneSheet } from "./PhoneChrome";
import { PhoneCalendar, QuestCalendar } from "./QuestCalendar";
import QuestIndex from "./QuestIndex";
import QuestBackup from "./QuestBackup";
import { DropdownMenu } from "./QuestDropdown";
import QuestFilterFields from "./QuestFilterFields";
import QuestForm, { Editor, QuestFields } from "./QuestForm";
import { EmptyDetail, QuestDetail } from "./QuestDetail";
import UndoNotice from "./UndoNotice";
import { createQuestId } from "@/lib/ids";
import { useBackButton } from "@/hooks/useBackButton";
import { usePhoneLayout } from "@/hooks/usePhoneLayout";
import { useJournal } from "@/hooks/useJournal";
import { useSync } from "@/hooks/useSync";
import { useAppUpdate } from "@/hooks/useAppUpdate";
import HomeServer from "./HomeServer";
import { useToday } from "@/hooks/useToday";
import { completeQuest, editTime, MAX_QUESTS, undoImport as revertImport, filterQuests, INITIAL_FILTERS, Quest, QuestFilters, undoCompletion } from "@/lib/quests";

// Owns the single authoritative quest array (via useJournal) plus interface state.
// Everything shown in the index and details is derived from that array during render.
export default function QuestSection() {
  const journal = useJournal();
  const { quests, save: saveChanges, status: storage, settings } = journal;
  const sync = useSync(journal);
  const update = useAppUpdate(storage === "ready" && !settings.rejected ? settings.address : "");
  const [serverOpen, setServerOpen] = useState(false);
  const today = useToday();
  const isPhone = usePhoneLayout();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filters, setFilters] = useState<QuestFilters>(INITIAL_FILTERS);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [undoArchive, setUndoArchive] = useState<string | null>(null);
  const [undoComplete, setUndoComplete] = useState<string | null>(null);
  const [menu, setMenu] = useState<DropdownMenu | null>(null);
  const currentChoice = useRef<HTMLButtonElement>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [undoImport, setUndoImport] = useState<Map<string, Quest | undefined> | null>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const newButton = useRef<HTMLButtonElement>(null);

  const loading = storage === "loading";
  const completedCount = quests.filter(q => q.isComplete && !q.isArchived).length;
  const activeCount = quests.filter(q => !q.isComplete && !q.isArchived).length;
  const visibleQuests = filterQuests(quests, filters, today);
  // A PC always shows a quest beside the list. A phone shows the list until one is opened.
  const selected = visibleQuests.find(q => q.id === selectedId) ?? (isPhone ? undefined : visibleQuests[0]);
  const phonePanelOpen = isPhone && Boolean(editor || calendarOpen || selected);

  const isEditingOpenQuest = editor?.kind === "edit";
  const depth = isEditingOpenQuest ? 2 : phonePanelOpen || optionsOpen ? 1 : 0;
  useBackButton(isPhone ? depth + Number(serverOpen) + Number(menu !== null) : 0, closeTopScreen);

  useEffect(() => {
    if (!isPhone) setMenu(null);
  }, [isPhone]);

  // On a phone, messages and their Undo button float over the list, so they clear themselves.
  useEffect(() => {
    if (!isPhone || !announcement) return;
    const timer = setTimeout(() => { setAnnouncement(""); setUndoArchive(null); setUndoComplete(null); }, undoArchive || undoComplete ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [isPhone, announcement, undoArchive, undoComplete]);

  function closeTopScreen() {
    if (menu) { setMenu(null); return; }
    if (serverOpen) { setServerOpen(false); return; }
    if (optionsOpen) { setOptionsOpen(false); return; }
    setEditor(null);
    if (isEditingOpenQuest) return;
    setCalendarOpen(false);
    setSelectedId(null);
  }

  function focusDetails() { requestAnimationFrame(() => detailHeading.current?.focus()); }
  function focusAfterClosing() { if (selected) focusDetails(); else newButton.current?.focus(); }
  function updateQuest(id: string, change: (quest: Quest) => Quest) {
    const quest = quests.find(q => q.id === id);
    if (quest) saveChanges([{ ...change(quest), updatedAt: editTime(quest.updatedAt, new Date().toISOString()) }]);
  }

  function openEditor(next: Editor) { setEditor(next); setCalendarOpen(false); }
  function openCalendar() { setCalendarOpen(true); setEditor(null); }

  function save(fields: QuestFields) {
    const now = new Date().toISOString();
    const existing = editor?.kind === "edit" ? quests.find(q => q.id === editor.quest.id) ?? editor.quest : undefined;
    if (!existing && quests.length >= MAX_QUESTS) { setAnnouncement("Journal limit reached (10,000 quests)."); return; }
    // Adding or unchecking an objective reopens a completed quest.
    const remainsComplete = Boolean(existing?.isComplete && fields.objectives.every(item => item.isComplete));
    const quest: Quest = existing
      ? { ...existing, ...fields, updatedAt: editTime(existing.updatedAt, now), isComplete: remainsComplete }
      : { ...fields, id: createQuestId(), createdAt: now, updatedAt: now, importedAt: null, isComplete: false, isArchived: false, nextOccurrenceId: null };
    saveChanges([quest]);
    setFilters({ ...INITIAL_FILTERS, view: quest.isArchived ? "archived" : quest.isComplete ? "completed" : "active" });
    setSelectedId(isPhone && !existing ? null : quest.id);
    setEditor(null);
    setUndoArchive(null);
    setUndoComplete(null);
    setAnnouncement(existing ? "Quest updated." : "Quest accepted.");
    focusDetails();
  }

  function showQuestList() { setEditor(null); setCalendarOpen(false); setSelectedId(null); }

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
        setUndoComplete(null);
        setAnnouncement("Quest reopened. Find it in Active. Any existing next occurrence is kept.");
      } else {
        const updated = completeQuest(quests, quest.id, today, new Date().toISOString());
        if (updated === quests) return;
        if (updated.length > MAX_QUESTS) { setAnnouncement("Cannot add the next occurrence. Journal limit reached (10,000 quests)."); return; }
        const changes = updated.filter((item, index) => item !== quests[index]);
        saveChanges(changes);
        if (isPhone) { setUndoComplete(quest.id); setUndoArchive(null); }
        setAnnouncement(changes.length > 1 ? "Quest completed. A new recurring quest is ready in Active." : "Quest completed. Find it in Completed.");
      }
      if (isPhone) { setSelectedId(null); newButton.current?.focus(); } else focusDetails();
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
    setUndoComplete(null);
    if (isPhone) setSelectedId(null);
    setAnnouncement("Quest archived. Undo or restore it from Archive.");
    newButton.current?.focus();
  }

  function restore(quest: Quest) {
    updateQuest(quest.id, item => ({ ...item, isArchived: false }));
    setUndoArchive(null);
    if (isPhone) setSelectedId(null);
    setAnnouncement("Quest restored. Find it in Active or Completed.");
    newButton.current?.focus();
  }

  function importJournal(imported: Quest[]) {
    const previous = new Map(quests.map(q => [q.id, q]));
    setUndoImport(imported.length ? new Map(imported.map(q => [q.id, previous.get(q.id)])) : null);
    saveChanges(imported);
    setEditor(null);
    setCalendarOpen(false);
    setSelectedId(null);
    setFilters(INITIAL_FILTERS);
    setUndoArchive(null);
    setUndoComplete(null);
    setOptionsOpen(false);
  }

  function undoLastImport() {
    if (!undoImport) return;
    saveChanges(revertImport(quests, undoImport, new Date().toISOString()));
    setUndoImport(null);
    setUndoArchive(null);
    setUndoComplete(null);
    setEditor(null);
    setCalendarOpen(false);
    setSelectedId(null);
    setAnnouncement("Import undone. Added quests moved to Archive.");
  }

  function undoLastArchive() {
    if (!undoArchive) return;
    updateQuest(undoArchive, item => ({ ...item, isArchived: false }));
    setUndoArchive(null);
    setAnnouncement("Archive undone.");
  }

  function undoLastCompletion() {
    if (!undoComplete) return;
    const updated = undoCompletion(quests, undoComplete, new Date().toISOString());
    saveChanges(updated.filter((item, index) => item !== quests[index]));
    setUndoComplete(null);
    setAnnouncement("Quest is active again.");
  }

  function renderPanel() {
    if (calendarOpen && isPhone) return <PhoneCalendar quests={quests.filter(quest => !quest.isArchived)} today={today} onSelectQuest={selectCalendarQuest} onToggleComplete={toggleComplete} />;
    if (calendarOpen) return <QuestCalendar quests={quests.filter(quest => !quest.isArchived)} onSelectQuest={selectCalendarQuest} onClose={() => { setCalendarOpen(false); focusAfterClosing(); }} />;
    if (editor) return <QuestForm key={editor.kind === "edit" ? editor.quest.id : "new"} editor={editor} onOpenMenu={isPhone ? setMenu : undefined} onSave={save} onCancel={() => { setEditor(null); focusAfterClosing(); }} />;
    if (selected) return <QuestDetail
      quest={selected}
      today={today}
      isPhone={isPhone}
      headingRef={detailHeading}
      onToggleComplete={() => toggleComplete(selected)}
      onToggleObjective={objectiveId => toggleObjective(selected, objectiveId)}
      onEdit={() => setEditor({ kind: "edit", quest: selected })}
      onArchive={() => archive(selected)}
      onRestore={() => restore(selected)}
    />;
    return <EmptyDetail loading={loading} headingRef={detailHeading} onCreate={() => setEditor({ kind: "new" })} />;
  }

  function renderPhonePanelBar() {
    if (calendarOpen) return <PhonePanelBar title="Calendar" onBack={closeTopScreen} />;
    if (editor) return <PhonePanelBar title={isEditingOpenQuest ? "Edit quest" : "New quest"} onBack={closeTopScreen} />;
    if (!selected) return null;
    return <PhonePanelBar title="" onBack={closeTopScreen} actions={!selected.isArchived && <>
      <button onClick={() => setEditor({ kind: "edit", quest: selected })}>Edit</button>
      <PhoneMenu><button onClick={() => archive(selected)}>Archive quest</button></PhoneMenu>
    </>} />;
  }

  const backupProps = { quests, loading, blocked: storage === "blocked", onServer: () => setServerOpen(true), onImport: importJournal };
  const undo = undoComplete ? undoLastCompletion : undoArchive ? undoLastArchive : null;
  // A fresh panel for each phone screen, so one doesn't open scrolled to where the last one was.
  const panelKey = !isPhone ? "panel" : calendarOpen ? "calendar" : editor ? "editor" : selected?.id ?? "none";

  return <main id="main-content" className="app-shell">
    <section className="quest-window" aria-labelledby="log-title">
      <header className="window-header">
        <span className="book-emblem" aria-hidden="true">✦</span>
        <div><p className="eyebrow">The adventurer’s journal</p><h1 id="log-title">Quest Log</h1></div>
        <span className="edition">VOLUME I</span>
      </header>

      <p className="visually-hidden" role="status">{update.announcement}</p>
      {update.offered && <div className={`undo-notice update-notice${update.error ? " has-error" : ""}`} inert={phonePanelOpen}>
        <p>{update.message}</p>
        {/* Stays in place while downloading so keyboard focus isn't lost. */}
        <button aria-disabled={update.busy} onClick={update.install}>{update.error ? "Retry" : "Update"}</button>
        {!update.busy && <button onClick={update.later}>Later</button>}
      </div>}
      {isPhone
        ? <div inert={phonePanelOpen} className="phone-list-bar-slot"><PhoneListBar onOpenMenu={setMenu} quests={quests} filters={filters} today={today} matchCount={visibleQuests.length} onFilters={changeFilters} onOpenOptions={() => setOptionsOpen(true)} onClearFilters={() => changeFilters({ ...INITIAL_FILTERS, view: filters.view, sort: filters.sort })} /></div>
        : <>
          <div className="toolbar">
            <p><strong>{activeCount}</strong> active <span aria-hidden="true">·</span> <strong>{completedCount}</strong> completed</p>
            <div className="toolbar-actions">
              <button type="button" disabled={loading} onClick={openCalendar}>Calendar</button>
              <button ref={newButton} className="red-button" disabled={loading} onClick={() => openEditor({ kind: "new" })}>＋ New quest</button>
            </div>
          </div>
          <QuestBackup {...backupProps} onAnnouncement={setAnnouncement} />
        </>}

      {undoImport && <UndoNotice
        message="Undo restores only quests changed by this import and archives additions. Later edits to those quests will be replaced. Available until another import or refresh."
        undoLabel="Undo import"
        onUndo={undoLastImport}
        onDismiss={() => setUndoImport(null)}
      />}
      {undoArchive && !isPhone && <UndoNotice
        message="Quest moved to Archive. Restore it any time from Archive."
        undoLabel="Undo archive"
        onUndo={undoLastArchive}
        onDismiss={() => setUndoArchive(null)}
      />}
      {storage === "blocked" && <p className="storage-warning" role="alert">Device storage unavailable. Saving and sync stopped. Changes in this session may be lost on refresh. Check storage permissions and available space.</p>}
      {isPhone && sync.problem && <p className="storage-warning">{sync.problem}</p>}
      {sync.notice && <div className="undo-notice"><p role="status">{sync.notice}</p><button onClick={sync.dismiss}>Dismiss</button></div>}

      <div className="quest-layout">
        <div className="quest-index-slot" inert={phonePanelOpen}>
          <QuestIndex quests={quests} filters={filters} today={today} loading={loading} isPhone={isPhone} selectedId={!editor && !calendarOpen ? selected?.id : undefined} onFilters={changeFilters} onSelect={selectQuest} onToggleComplete={toggleComplete} />
        </div>
        <section key={panelKey} className={`parchment${phonePanelOpen ? " phone-open" : ""}${calendarOpen ? " phone-above-nav" : ""}`} aria-label={calendarOpen ? "Quest calendar" : "Quest details"}>
          {isPhone && renderPhonePanelBar()}
          <div className="panel-content">{renderPanel()}</div>
        </section>
      </div>

      <footer className="window-footer">
        <span>{sync.label}</span>
      </footer>
    </section>

    {isPhone && (!phonePanelOpen || calendarOpen) && <PhoneNav calendarOpen={calendarOpen} disabled={loading} newButtonRef={newButton} onQuests={showQuestList} onNew={() => openEditor({ kind: "new" })} onCalendar={openCalendar} />}
    {isPhone && <PhoneSheet open={optionsOpen} label="Options" onClose={() => setOptionsOpen(false)}>
      <QuestFilterFields onOpenMenu={setMenu} quests={quests} filters={filters} matchCount={visibleQuests.length} onFilters={changeFilters} />
      <QuestBackup {...backupProps} onAnnouncement={text => { setAnnouncement(text); setOptionsOpen(false); }} />
      <p className="visually-hidden" role="status">{sync.announcement}</p>
      <p className="phone-save-status">{sync.label}</p>
    </PhoneSheet>}

    {isPhone && <PhoneSheet open={menu !== null} label={menu?.label ?? ""} initialFocus={currentChoice} onClose={() => setMenu(null)}>
      <div className="phone-choices">
        {menu?.options.map(option => {
          const current = option.value === menu.value;
          return <button key={option.value} type="button" ref={current ? currentChoice : undefined}
            aria-pressed={current} onClick={() => { menu.onChange(option.value); setMenu(null); }}>
            {option.label}{current && <span aria-hidden="true">✓</span>}
          </button>;
        })}
      </div>
    </PhoneSheet>}

    <PhoneSheet open={serverOpen} label="Home server" onClose={() => setServerOpen(false)}>
      <p className="visually-hidden" role="status">{sync.announcement}</p>
      <HomeServer key={settings.address} address={settings.address} status={sync.label} syncing={sync.syncing}
        rejected={settings.rejected} onConfigure={connection => {
          if (!settings.rejected && connection?.address === settings.address && connection.token === settings.token) sync.syncNow();
          else void journal.configure(connection);
        }} onSync={sync.syncNow} />
    </PhoneSheet>
    <p className="visually-hidden" role="status">{sync.announcement}</p>
    <div className={`announcement-bar${announcement ? " has-message" : ""}`}>
      <p role="status" className="announcement">{announcement}</p>
      {isPhone && undo && <button onClick={undo}>Undo</button>}
    </div>
    <p className="page-note">Quests save on this device first. Connect to your home server to sync across devices. Clearing site data removes unsynced changes.</p>
  </main>;
}

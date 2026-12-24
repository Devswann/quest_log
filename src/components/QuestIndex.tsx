import PhoneQuestRow from "./PhoneQuestRow";
import QuestFilterFields from "./QuestFilterFields";
import { filterQuests, matchesView, objectiveProgress, Quest, QuestFilters, questKind, questKindLabel, QuestView } from "@/lib/quests";

export const QUEST_VIEWS: { value: QuestView; label: string }[] = [
  { value: "active", label: "Active" }, { value: "completed", label: "Completed" },
  { value: "today", label: "Today" }, { value: "upcoming", label: "Upcoming" },
  { value: "overdue", label: "Overdue" }, { value: "archived", label: "Archive" },
];

export default function QuestIndex({ quests, filters, today, selectedId, loading, isPhone, onFilters, onSelect, onToggleComplete }: {
  quests: Quest[]; filters: QuestFilters; today: string; selectedId?: string; loading: boolean; isPhone: boolean;
  onFilters: (filters: QuestFilters) => void; onSelect: (quest: Quest) => void; onToggleComplete: (quest: Quest) => void;
}) {
  const visible = filterQuests(quests, filters, today);
  const groups = Array.from(new Set(visible.map(quest => quest.section)));
  return <aside className="quest-index" aria-label="Quest index">
    {!isPhone && <>
      <div className="filters view-filters" aria-label="Quest views">
        {QUEST_VIEWS.map(view => <button key={view.value} aria-pressed={filters.view === view.value} onClick={() => onFilters({ ...filters, view: view.value })}>
          {view.label} <span>{quests.filter(quest => matchesView(quest, view.value, today)).length}</span>
        </button>)}
      </div>
      <QuestFilterFields quests={quests} filters={filters} matchCount={visible.length} onFilters={onFilters} />
    </>}
    <div className="quest-groups">
      {loading ? <p role="status">Opening your journal…</p> : groups.length ? groups.map(section => <section className="quest-group" key={section}>
        <h2><span aria-hidden="true">◆</span> {section}</h2>
        <ul>{visible.filter(quest => quest.section === section).map(quest => {
          if (isPhone) return <PhoneQuestRow key={quest.id} quest={quest} today={today} onSelect={() => onSelect(quest)} onToggleComplete={() => onToggleComplete(quest)} />;
          const progress = objectiveProgress(quest);
          const overdue = !quest.isComplete && !quest.isArchived && quest.dueDate && quest.dueDate < today;
          return <li key={quest.id}><button className={`quest-item quest-kind-${questKind(quest)}`} aria-current={selectedId === quest.id ? "true" : undefined} onClick={() => onSelect(quest)}>
            <span className="quest-icon" aria-hidden="true">{quest.icon}</span>
            <span className="quest-row-content"><span className="quest-name">{quest.questName}</span>
              <span className="quest-row-meta">{questKindLabel(quest)} · {quest.priority[0].toUpperCase()}{quest.priority.slice(1)} priority{quest.importedAt && " · Imported"}{quest.dueDate ? ` · ${overdue ? "Overdue: " : "Due: "}${quest.dueDate}` : ""}</span>
              {progress.total > 0 && <span className="row-progress"><span>{progress.complete}/{progress.total} objectives</span><progress aria-label={`${quest.questName} objectives`} max={progress.total} value={progress.complete} /></span>}
            </span><span className="quest-arrow" aria-hidden="true">›</span>
          </button></li>;
        })}</ul>
      </section>) : <p className="index-empty">No quests match this view. Try resetting your filters or create a quest.</p>}
    </div>
  </aside>;
}

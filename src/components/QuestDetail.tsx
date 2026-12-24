import { Ref } from "react";
import { formatQuestDate, shortQuestDate } from "@/lib/dates";
import { objectiveProgress, Quest, questKind, questKindLabel, repeatLabel } from "@/lib/quests";

export function QuestDetail({ quest, today, isPhone, headingRef, onToggleComplete, onToggleObjective, onEdit, onArchive, onRestore }: {
  quest: Quest;
  today: string;
  isPhone: boolean; // Phones show a shorter page; Edit and Archive move to the top bar.
  headingRef: Ref<HTMLHeadingElement>;
  onToggleComplete: () => void;
  onToggleObjective: (objectiveId: string) => void;
  onEdit: () => void;
  onArchive: () => void;
  onRestore: () => void;
}) {
  const progress = objectiveProgress(quest);
  const unfinishedObjectiveCount = progress.total - progress.complete;
  const status = quest.isArchived ? "Archived" : quest.isComplete ? "Completed" : "In progress";
  const isOverdue = !quest.isComplete && !quest.isArchived && quest.dueDate && quest.dueDate < today;

  return <>
    {!isPhone && <p className="eyebrow">{quest.section} <span aria-hidden="true"> / </span> {status} · {quest.priority} priority</p>}
    <h2 ref={headingRef} tabIndex={-1}><span className="detail-icon" aria-hidden="true">{quest.icon}</span>{quest.questName}</h2>
    <p className={`quest-kind-badge quest-kind-${questKind(quest)}`}><span aria-hidden="true">{quest.recurrence !== "none" ? "↻" : "!"}</span> {questKindLabel(quest)}</p>
    {isPhone
      ? <p className="detail-summary">{[quest.section, status, quest.dueDate && `${isOverdue ? "Was due" : "Due"}: ${shortQuestDate(quest.dueDate, today)}`, `${quest.priority[0].toUpperCase()}${quest.priority.slice(1)} priority`].filter(Boolean).join(" · ")}</p>
      : <div className="ornament" aria-hidden="true">◆</div>}

    {quest.importedAt && <p className="form-help">Imported <time dateTime={quest.importedAt}>{new Date(quest.importedAt).toLocaleDateString("en-US", { dateStyle: "long" })}</time></p>}
    {quest.description && <>
      {!isPhone && <h3>Description</h3>}
      <p className="description">{quest.description}</p>
    </>}

    {!isPhone && quest.dueDate && <p className="quest-date"><span aria-hidden="true">◆</span> Quest date: <time dateTime={quest.dueDate}>{formatQuestDate(quest.dueDate)}</time></p>}
    {isOverdue && <p className="overdue-label">Overdue — this quest is still waiting for you.</p>}
    {quest.recurrence !== "none" && <p className="form-help">Repeats {quest.recurrence === "weekdays" ? `on ${repeatLabel(quest)}` : repeatLabel(quest).toLowerCase()}.{quest.nextOccurrenceId ? " Its next occurrence has already been created." : " Completing this occurrence schedules the next one."}</p>}

    {progress.total > 0 && <section className="objectives" aria-labelledby="objectives-heading">
      <h3 id="objectives-heading">Objectives <span>{progress.complete}/{progress.total}</span></h3>
      <ul>
        {quest.objectives.map(objective => <li key={objective.id}>
          <label>
            <input type="checkbox" checked={objective.isComplete} disabled={quest.isArchived} onChange={() => onToggleObjective(objective.id)} />
            <span>{objective.description}</span>
          </label>
        </li>)}
      </ul>
    </section>}

    {!isPhone && <div className="reward">
      <h3>{quest.isComplete ? "Quest complete" : "Your reward"}</h3>
      <p>{quest.isComplete ? "Another step forward. Take a moment to appreciate your progress." : "The satisfaction of a promise kept to yourself."}</p>
    </div>}

    {!quest.isComplete && unfinishedObjectiveCount > 0 && <p className="objective-requirement">Complete {unfinishedObjectiveCount} remaining objective{unfinishedObjectiveCount === 1 ? "" : "s"} to finish this quest.</p>}

    <div className="actions">
      {quest.isArchived
        ? <button className="red-button" onClick={onRestore}>Restore quest</button>
        : <>
          <button className="red-button" disabled={!quest.isComplete && unfinishedObjectiveCount > 0} onClick={onToggleComplete}>{quest.isComplete ? "Reopen quest" : "Complete quest"}</button>
          {!isPhone && <button onClick={onEdit}>Edit</button>}
          {!isPhone && <button className="quiet-button" onClick={onArchive}>Archive quest</button>}
        </>}
    </div>
  </>;
}

export function EmptyDetail({ loading, headingRef, onCreate }: { loading: boolean; headingRef: Ref<HTMLHeadingElement>; onCreate: () => void }) {
  return <div className="empty-detail">
    <span aria-hidden="true">✦</span>
    <p className="eyebrow">The next chapter is yours</p>
    <h2 ref={headingRef} tabIndex={-1}>{loading ? "Opening your journal" : "No matching quests"}</h2>
    <p>Choose another view, reset your filters, or start a new adventure.</p>
    {!loading && <button className="red-button" onClick={onCreate}>Create a quest</button>}
  </div>;
}

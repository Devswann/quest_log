import { shortQuestDate } from "@/lib/dates";
import { objectiveProgress, Quest, questKind, questKindLabel } from "@/lib/quests";

// One quest in the phone list: a circle that completes it, and the rest of the row opens it.
export default function PhoneQuestRow({ quest, today, onSelect, onToggleComplete }: {
  quest: Quest; today: string; onSelect: () => void; onToggleComplete: () => void;
}) {
  const progress = objectiveProgress(quest);
  const isOverdue = !quest.isComplete && !quest.isArchived && quest.dueDate !== null && quest.dueDate < today;
  const hasUnfinishedObjectives = !quest.isComplete && progress.complete < progress.total;
  const details = [
    questKindLabel(quest),
    quest.importedAt && "Imported",
    quest.priority !== "normal" && `${quest.priority === "high" ? "High" : "Low"} priority`,
    quest.dueDate && `${isOverdue ? "Overdue: " : ""}${shortQuestDate(quest.dueDate, today)}`,
  ].filter(Boolean).join(" · ");

  return <li className={`phone-row quest-kind-${questKind(quest)}`}>
    {!quest.isArchived && (hasUnfinishedObjectives
      ? <button className="phone-check" aria-label={`${quest.questName}: ${progress.complete} of ${progress.total} objectives done. Open quest`} onClick={onSelect}><span>{progress.complete}/{progress.total}</span></button>
      : <button className="phone-check" aria-label={`${quest.isComplete ? "Reopen" : "Complete"} ${quest.questName}`} onClick={onToggleComplete}><span>{quest.isComplete ? "✓" : ""}</span></button>)}
    <button className="phone-row-open" onClick={onSelect}>
      <span className="phone-row-text"><span className="quest-name">{quest.questName}</span><span className={isOverdue ? "phone-row-meta phone-overdue" : "phone-row-meta"}>{details}</span></span>
      <span className="quest-icon" aria-hidden="true">{quest.icon}</span>
    </button>
  </li>;
}

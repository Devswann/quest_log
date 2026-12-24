"use client";

import { FormEvent, useState } from "react";
import QuestDropdown, { OpenMenu } from "./QuestDropdown";
import { QuestDatePicker } from "./QuestCalendar";
import { createQuestId } from "@/lib/ids";
import { DEFAULT_QUEST_ICON, Difficulty, DIFFICULTIES, Objective, Priority, Quest, QuestIcon, QUEST_ICONS, Recurrence, RECURRENCE_LABELS, WEEKDAYS } from "@/lib/quests";

export type Editor = { kind: "new" } | { kind: "edit"; quest: Quest };
export type QuestFields = Pick<Quest, "questName" | "description" | "section" | "icon" | "objectives" | "dueDate" | "priority" | "difficulty" | "recurrence" | "repeatDays" | "repeatEvery">;

export default function QuestForm({ editor, onSave, onCancel, onOpenMenu }: { editor: Editor; onOpenMenu?: OpenMenu; onSave: (fields: QuestFields) => void; onCancel: () => void }) {
  const quest = editor.kind === "edit" ? editor.quest : undefined;
  const [error, setError] = useState("");
  const [objectives, setObjectives] = useState<Objective[]>(quest?.objectives ?? []);
  const [objectiveDescription, setObjectiveDescription] = useState("");
  const [dueDate, setDueDate] = useState<string | null>(quest?.dueDate ?? null);
  const [icon, setIcon] = useState<QuestIcon>(quest?.icon ?? DEFAULT_QUEST_ICON);
  const [priority, setPriority] = useState<Priority>(quest?.priority ?? "normal");
  const [difficulty, setDifficulty] = useState<Difficulty | null>(quest?.difficulty ?? null);
  const [recurrence, setRecurrence] = useState<Recurrence>(quest?.recurrence ?? "none");
  const [repeatDays, setRepeatDays] = useState<number[] | null>(quest?.repeatDays ?? null);
  const [repeatEvery, setRepeatEvery] = useState(quest?.repeatEvery ?? 2);

  function changeRecurrence(value: string) {
    setRecurrence(value as Recurrence);
    if (value === "weekdays" && !repeatDays?.length) {
      setRepeatDays(dueDate ? [new Date(`${dueDate}T00:00:00Z`).getUTCDay()] : []);
    }
  }

  function toggleDay(day: number) {
    setRepeatDays(days => days?.includes(day)
      ? days.filter(item => item !== day)
      : [...(days ?? []), day].sort((a, b) => a - b));
  }

  function addObjective() {
    const description = objectiveDescription.trim();
    if (!description || objectives.length >= 50) return;
    setObjectives(current => [...current, { id: createQuestId(), description, isComplete: false }]);
    setObjectiveDescription("");
  }

  function toggleObjective(id: string) {
    setObjectives(current => current.map(item => item.id === id ? { ...item, isComplete: !item.isComplete } : item));
  }

  function removeObjective(id: string) {
    setObjectives(current => current.filter(item => item.id !== id));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const questName = String(data.get("questName") ?? "").trim();
    const description = String(data.get("description") ?? "").trim();
    const section = String(data.get("section") ?? "").trim() || "Personal";
    if (!questName) { setError("Enter a quest name. Spaces alone do not count."); return; }
    if (recurrence !== "none" && !dueDate) { setError("Choose a due date for a repeating quest."); return; }
    if (recurrence === "weekdays" && !repeatDays?.length) { setError("Choose at least one day to repeat this quest."); return; }
    if (objectiveDescription.trim() && objectives.length >= 50) { setError("A quest can have at most 50 objectives."); return; }
    // An objective typed but not yet added is saved too.
    const savedObjectives = objectiveDescription.trim()
      ? [...objectives, { id: createQuestId(), description: objectiveDescription.trim(), isComplete: false }]
      : objectives;
    onSave({ questName, description, section, icon, objectives: savedObjectives, dueDate, priority, difficulty, recurrence,
      repeatDays: recurrence === "weekdays" ? repeatDays : null,
      repeatEvery: recurrence === "interval" ? repeatEvery : null,
    });
  }

  const errorId = error ? "form-error" : undefined;
  const isRepeating = recurrence !== "none";

  return <form onSubmit={submit} className="quest-form">
    <p className="eyebrow">Write your next chapter</p>
    <h2>{quest ? "Edit quest" : "A new adventure"}</h2>

    <label htmlFor="quest-name">Quest name <span>(required)</span></label>
    <input autoFocus id="quest-name" name="questName" required maxLength={100} defaultValue={quest?.questName} placeholder="What will you accomplish?" aria-describedby={errorId} />

    <label htmlFor="quest-description">Description <span>(optional)</span></label>
    <textarea id="quest-description" name="description" maxLength={5000} rows={5} defaultValue={quest?.description} placeholder="Details, notes, or what success looks like." />

    <label htmlFor="quest-section">Section <span>(optional)</span></label>
    <input id="quest-section" name="section" maxLength={50} defaultValue={quest?.section} placeholder="Personal" />

    <label htmlFor="quest-priority">Priority</label>
    <QuestDropdown id="quest-priority" label="Priority" value={priority} onOpenMenu={onOpenMenu}
      onChange={value => setPriority(value as Priority)}
      options={[{ value: "low", label: "Low" }, { value: "normal", label: "Normal" }, { value: "high", label: "High" }]} />

    <label htmlFor="quest-difficulty">Difficulty <span>(optional)</span></label>
    <QuestDropdown id="quest-difficulty" label="Difficulty" value={difficulty ?? ""} describedBy="difficulty-help"
      onOpenMenu={onOpenMenu} onChange={value => setDifficulty((value || null) as Difficulty | null)}
      options={[{ value: "", label: "Not set" }, ...DIFFICULTIES]} />
    <p id="difficulty-help" className="form-help">{isRepeating
      ? "Repeating quests always show blue; difficulty still appears as a label."
      : "Sets the quest color: easy is green, medium or not set is yellow, hard is red."}</p>

    <fieldset className="icon-picker">
      <legend>Quest icon <span>(choose one)</span></legend>
      <div role="group" aria-label="Quest icon">
        {QUEST_ICONS.map(option => <button key={option.value} type="button" className="icon-choice" aria-label={option.label} aria-pressed={icon === option.value} onClick={() => setIcon(option.value)}>{option.value}</button>)}
      </div>
    </fieldset>

    <fieldset className="objective-editor">
      <legend>Objectives <span>(optional)</span></legend>
      <label htmlFor="objective-description">New objective</label>
      <div className="objective-add">
        <input
          id="objective-description"
          value={objectiveDescription}
          maxLength={200}
          placeholder="Add an objective"
          onChange={event => setObjectiveDescription(event.target.value)}
          onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); addObjective(); } }}
        />
        <button type="button" disabled={!objectiveDescription.trim() || objectives.length >= 50} onClick={addObjective}>Add</button>
      </div>
      {objectives.length > 0 && <ul className="objective-editor-list">
        {objectives.map(objective => <li key={objective.id}>
          <label>
            <input type="checkbox" checked={objective.isComplete} onChange={() => toggleObjective(objective.id)} />
            <span>{objective.description}</span>
          </label>
          <button type="button" className="quiet-button" onClick={() => removeObjective(objective.id)}>Remove</button>
        </li>)}
      </ul>}
    </fieldset>

    <fieldset className="quest-date-editor">
      <legend>Quest date <span>(optional)</span></legend>
      <QuestDatePicker value={dueDate} onChange={setDueDate} />
    </fieldset>

    <label htmlFor="quest-recurrence">Repeat</label>
    <QuestDropdown id="quest-recurrence" label="Repeat" value={recurrence} onOpenMenu={onOpenMenu}
      onChange={changeRecurrence}
      options={Object.entries(RECURRENCE_LABELS).map(([value, label]) => ({ value, label }))} />
    {recurrence === "weekdays" && <div className="repeat-days" role="group" aria-label="Repeat on">
      {WEEKDAYS.map((name, day) => <button key={name} type="button" aria-label={name}
        aria-pressed={repeatDays?.includes(day) ?? false} onClick={() => toggleDay(day)}>{name[0]}</button>)}
    </div>}
    {recurrence === "interval" && <>
      <label htmlFor="quest-interval">Repeat interval</label>
      <QuestDropdown id="quest-interval" label="Repeat interval" value={String(repeatEvery)} onOpenMenu={onOpenMenu}
        onChange={value => setRepeatEvery(Number(value))}
        options={[2, 3, 4, 5, 6, 7].map(days => ({ value: String(days), label: `Every ${days} days` }))} />
    </>}
    <p className="form-help">Repeating quests require a date. The first quest can be due on any day, even one you didn’t choose for repeats. Completing one keeps its history and creates one future quest with fresh objectives. Missed dates do not create a backlog.</p>

    <div className="actions">
      {/* In here because the bar stays on screen on a phone, wherever the form is scrolled. */}
      {error && <p id="form-error" role="alert">{error}</p>}
      <button className="red-button" type="submit">{quest ? "Save changes" : "Accept quest"}</button>
      <button type="button" onClick={onCancel}>Cancel</button>
    </div>
  </form>;
}

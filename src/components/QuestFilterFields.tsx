import QuestDropdown, { OpenMenu } from "./QuestDropdown";
import { DIFFICULTIES, INITIAL_FILTERS, Quest, QuestFilters, QUEST_ICONS } from "@/lib/quests";

// Search, filters and sorting. Shown beside the list on a PC and inside the options sheet on a phone.
export default function QuestFilterFields({ quests, filters, matchCount, onFilters, onOpenMenu }: {
  quests: Quest[]; filters: QuestFilters; matchCount: number; onOpenMenu?: OpenMenu; onFilters: (filters: QuestFilters) => void;
}) {
  const sections = Array.from(new Set(quests.map(quest => quest.section))).sort();
  return <div className="search-tools">
    <label htmlFor="quest-search">Search quests</label>
    <input id="quest-search" type="search" value={filters.search} placeholder="Name, description, or objective" onChange={event => onFilters({ ...filters, search: event.target.value })} />
    <div className="filter-selects">
      <label>Section<QuestDropdown label="Section" value={filters.section} onOpenMenu={onOpenMenu}
        onChange={section => onFilters({ ...filters, section })}
        options={[{ value: "", label: "All sections" }, ...sections.map(section => ({ value: section, label: section }))]} /></label>
      <label>Icon<QuestDropdown label="Icon" value={filters.icon} onOpenMenu={onOpenMenu}
        onChange={icon => onFilters({ ...filters, icon })}
        options={[{ value: "", label: "All icons" }, ...QUEST_ICONS.map(icon => ({ value: icon.value, label: `${icon.value} ${icon.label}` }))]} /></label>
      <label>Priority<QuestDropdown label="Priority" value={filters.priority} onOpenMenu={onOpenMenu}
        onChange={priority => onFilters({ ...filters, priority })}
        options={[
          { value: "", label: "All priorities" }, { value: "high", label: "High" },
          { value: "normal", label: "Normal" }, { value: "low", label: "Low" },
        ]} /></label>
      <label>Difficulty<QuestDropdown label="Difficulty" value={filters.difficulty} onOpenMenu={onOpenMenu}
        onChange={difficulty => onFilters({ ...filters, difficulty })}
        options={[{ value: "", label: "All difficulties" }, ...DIFFICULTIES, { value: "none", label: "Not set" }]} /></label>
      <label>Sort by<QuestDropdown label="Sort by" value={filters.sort} onOpenMenu={onOpenMenu}
        onChange={sort => onFilters({ ...filters, sort: sort as QuestFilters["sort"] })}
        options={[
          { value: "manual", label: "Added order" }, { value: "date", label: "Due date" },
          { value: "priority", label: "Priority" }, { value: "name", label: "Name" },
        ]} /></label>
    </div>
    <button className="reset-filters" onClick={() => onFilters({ ...INITIAL_FILTERS, view: filters.view })}>Reset search &amp; filters</button>
    <p className="result-count" role="status">{matchCount} matching quest{matchCount === 1 ? "" : "s"}</p>
  </div>;
}

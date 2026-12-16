import { DIFFICULTIES, INITIAL_FILTERS, Quest, QuestFilters, QUEST_ICONS } from "@/lib/quests";

// Search, filters and sorting. Shown beside the list on a PC and inside the options sheet on a phone.
export default function QuestFilterFields({ quests, filters, matchCount, onFilters }: {
  quests: Quest[]; filters: QuestFilters; matchCount: number; onFilters: (filters: QuestFilters) => void;
}) {
  const sections = Array.from(new Set(quests.map(quest => quest.section))).sort();
  return <div className="search-tools">
    <label htmlFor="quest-search">Search quests</label>
    <input id="quest-search" type="search" value={filters.search} placeholder="Name, description, or objective" onChange={event => onFilters({ ...filters, search: event.target.value })} />
    <div className="filter-selects">
      <label>Section<select value={filters.section} onChange={event => onFilters({ ...filters, section: event.target.value })}><option value="">All sections</option>{sections.map(section => <option key={section}>{section}</option>)}</select></label>
      <label>Icon<select value={filters.icon} onChange={event => onFilters({ ...filters, icon: event.target.value })}><option value="">All icons</option>{QUEST_ICONS.map(icon => <option key={icon.value} value={icon.value}>{icon.value} {icon.label}</option>)}</select></label>
      <label>Priority<select value={filters.priority} onChange={event => onFilters({ ...filters, priority: event.target.value })}><option value="">All priorities</option><option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option></select></label>
      <label>Difficulty<select value={filters.difficulty} onChange={event => onFilters({ ...filters, difficulty: event.target.value })}><option value="">All difficulties</option>{DIFFICULTIES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}<option value="none">Not set</option></select></label>
      <label>Sort by<select value={filters.sort} onChange={event => onFilters({ ...filters, sort: event.target.value as QuestFilters["sort"] })}><option value="manual">Added order</option><option value="date">Due date</option><option value="priority">Priority</option><option value="name">Name</option></select></label>
    </div>
    <button className="reset-filters" onClick={() => onFilters({ ...INITIAL_FILTERS, view: filters.view })}>Reset search &amp; filters</button>
    <p className="result-count" role="status">{matchCount} matching quest{matchCount === 1 ? "" : "s"}</p>
  </div>;
}

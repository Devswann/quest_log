import { MouseEvent, ReactNode, Ref, RefObject, useEffect, useRef } from "react";
import QuestDropdown, { OpenMenu } from "./QuestDropdown";
import { QUEST_VIEWS } from "./QuestIndex";
import { isFiltering, matchesView, Quest, QuestFilters, QuestView } from "@/lib/quests";

// The bars and sheets around the content in the phone layout. They only display state held by QuestSection.

// Top of the quest list: choose a view, or open the options sheet.
export function PhoneListBar({ quests, filters, today, matchCount, onFilters, onOpenMenu, onOpenOptions, onClearFilters }: {
  quests: Quest[]; filters: QuestFilters; today: string; matchCount: number;
  onFilters: (filters: QuestFilters) => void; onOpenMenu: OpenMenu; onOpenOptions: () => void; onClearFilters: () => void;
}) {
  const filtering = isFiltering(filters);
  return <div className="phone-list-bar">
    <div className="phone-bar">
      <QuestDropdown label="Quest view" value={filters.view} onOpenMenu={onOpenMenu}
        onChange={view => onFilters({ ...filters, view: view as QuestView })}
        options={QUEST_VIEWS.map(view => ({
          value: view.value,
          label: `${view.label} (${quests.filter(quest => matchesView(quest, view.value, today)).length})`,
        }))} />
      <button className="phone-icon-button" aria-label={filtering ? "Options (filters are on)" : "Options"} aria-haspopup="dialog" onClick={onOpenOptions}><OptionsIcon />{filtering && <span className="phone-marker" aria-hidden="true" />}</button>
    </div>
    {filtering && <p className="phone-filter-note"><span>Filters on · {matchCount} match{matchCount === 1 ? "" : "es"}</span><button onClick={onClearFilters}>Clear</button></p>}
  </div>;
}

// Top of an open quest, the form or the calendar. `actions` sit on the right.
export function PhonePanelBar({ title, onBack, actions }: { title: string; onBack: () => void; actions?: ReactNode }) {
  return <div className="phone-bar phone-panel-bar">
    <button className="phone-icon-button" aria-label="Back" onClick={onBack}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5m6-7-7 7 7 7" /></svg></button>
    <p>{title}</p>
    {actions}
  </div>;
}

// The ⋮ button and its menu. The browser closes the menu on an outside tap or Escape.
export function PhoneMenu({ children }: { children: ReactNode }) {
  const menu = useRef<HTMLDivElement>(null);
  return <>
    <button className="phone-icon-button" aria-label="More actions" popoverTarget="phone-menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v.01M12 12v.01M12 19v.01" strokeWidth="3" /></svg></button>
    <div id="phone-menu" className="phone-menu" ref={menu} popover="auto" onClick={() => menu.current?.hidePopover()}>{children}</div>
  </>;
}

export function PhoneNav({ calendarOpen, disabled, newButtonRef, onQuests, onNew, onCalendar }: {
  calendarOpen: boolean; disabled: boolean; newButtonRef: Ref<HTMLButtonElement>;
  onQuests: () => void; onNew: () => void; onCalendar: () => void;
}) {
  return <nav className="phone-nav" aria-label="Main">
    <button aria-current={calendarOpen ? undefined : "page"} onClick={onQuests}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 6 1.5 1.5L8 5m-4 7.5 1.5 1.5L8 11.5M4 19l1.5 1.5L8 18m4-11.5h8M12 13h8m-8 6.5h8" /></svg>Quests</button>
    <button ref={newButtonRef} className="phone-add red-button" aria-label="New quest" disabled={disabled} onClick={onNew}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button>
    <button aria-current={calendarOpen ? "page" : undefined} disabled={disabled} onClick={onCalendar}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v14H4zM4 10h16M8 3v4m8-4v4" /></svg>Calendar</button>
  </nav>;
}

// Slides up from the bottom. A native modal dialog keeps focus inside and the page behind it inactive.
export function PhoneSheet({ open, label, onClose, children, initialFocus }: {
  open: boolean; label: string; onClose: () => void; children: ReactNode; initialFocus?: RefObject<HTMLButtonElement | null>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open && !dialog.current?.open) {
      dialog.current?.showModal();
      initialFocus?.current?.focus({ preventScroll: true });
      initialFocus?.current?.scrollIntoView({ block: "nearest" });
    }
    if (!open && dialog.current?.open) dialog.current.close();
  }, [open, initialFocus]);
  function closeFromBackdrop(event: MouseEvent) { if (event.target === dialog.current) onClose(); }
  return <dialog ref={dialog} className="phone-sheet" aria-label={label} onClose={onClose} onClick={closeFromBackdrop}>
    <div className="phone-sheet-content">
      <div className="phone-sheet-header"><h2>{label}</h2><button onClick={onClose}>Done</button></div>
      {open && children}
    </div>
  </dialog>;
}

function OptionsIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9m5 0h2M4 17h2m5 0h9" /><circle cx="15.5" cy="7" r="2.5" /><circle cx="8.5" cy="17" r="2.5" /></svg>;
}

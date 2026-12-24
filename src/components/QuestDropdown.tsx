export type DropdownMenu = {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
};

export type OpenMenu = (menu: DropdownMenu) => void;

// QuestSection supplies an opener only in the phone layout.
export default function QuestDropdown({ id, describedBy, onOpenMenu, ...menu }: DropdownMenu & {
  id?: string; describedBy?: string; onOpenMenu?: OpenMenu;
}) {
  const { label, value, options, onChange } = menu;
  if (!onOpenMenu) return <select id={id} aria-describedby={describedBy} value={value} onChange={event => onChange(event.target.value)}>
    {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
  </select>;

  const current = options.find(option => option.value === value)?.label ?? value;
  return <button type="button" className="phone-dropdown" id={id} aria-describedby={describedBy}
    aria-label={`${label}, ${current}`} aria-haspopup="dialog" onClick={() => onOpenMenu(menu)}>
    {current}
  </button>;
}

// Calendar dates are stored as "YYYY-MM-DD" strings. Plain functions: safe on the browser and the server.

// True for a real calendar date in "YYYY-MM-DD" form ("2026-02-30" is false). Checked in UTC so the device's time zone can't shift it.
export function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// The device's local calendar date as "YYYY-MM-DD" (today by default).
export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// "YYYY-MM-DD" as a local-midnight Date, so display never shifts by a day.
export function parseLocalDate(value: string): Date {
  return new Date(`${value}T00:00:00`);
}

// "December 13, 2026"
export function formatQuestDate(value: string) {
  return new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" }).format(parseLocalDate(value));
}

// "December 2026"
export function formatMonth(date: Date) {
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(date);
}

// Short form for tight spaces: "Today", "Tomorrow", "Yesterday", "Friday" (within a week), "Dec 28", or "Jan 4, 2027" in another year.
export function shortQuestDate(value: string, today: string) {
  const date = parseLocalDate(value);
  const days = Math.round((date.getTime() - parseLocalDate(today).getTime()) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  if (days > 1 && days < 7) return new Intl.DateTimeFormat("en-US", { weekday: "long" }).format(date);
  const sameYear = value.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: sameYear ? undefined : "numeric" }).format(date);
}

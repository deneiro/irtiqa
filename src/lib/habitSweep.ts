/**
 * A habit that is not kept leaves the list (Eldar, 2027-01-02: «если привычка не делается больше 14 дней… сразу же
 * убираем его в архив»). Only good habits: a prayer is never dropped for being missed, and a vow he breaks is the one he
 * is still fighting. The archive loses nothing: the file and its marks stay, and «вернуть» starts the count again.
 */
import { addDays } from "./dates";
import { markOf, type Day, type Habit, type HabitStatus } from "./life";

/** More than this many days without keeping it, and it goes. */
export const SWEEP_DAYS = 14;
/** From this many on, the screen says how long is left. */
export const SWEEP_WARN = 8;
/** A stretch he did not mark at all says nothing about any habit: this many of the last 14 days must carry marks. */
const MARKED_MIN = 7;

const between = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/** The last day it was kept. */
export function lastKept(h: Habit, days: Map<string, Day>, today: string): string | undefined {
  let last: string | undefined;
  for (const [date, d] of days) {
    if (date > today || (last && date <= last)) continue;
    const m = markOf(d, h.title);
    if (m === "done" || m === "late") last = date;
  }
  return last;
}

/** Days since it was kept, or since it was begun or taken back; undefined for what the rule does not touch. */
export function idleDays(h: Habit, days: Map<string, Day>, today: string): number | undefined {
  if (h.kind !== "good" || h.status !== "active") return undefined;
  const from = [lastKept(h, days, today), h.created?.slice(0, 10), h.resumed].filter((x): x is string => !!x).sort().pop();
  return from ? Math.max(0, between(from, today)) : undefined;
}

const hasMarks = (d: Day | undefined) => !!d && d.habitsDone.length + d.habitsLate.length + d.habitsFailed.length > 0;

/** The habits whose time is up today. */
export function toArchive(habits: Habit[], days: Map<string, Day>, today: string): Habit[] {
  const marked = Array.from({ length: SWEEP_DAYS }, (_, i) => days.get(addDays(today, -i))).filter(hasMarks).length;
  if (marked < MARKED_MIN) return [];
  return habits.filter((h) => (idleDays(h, days, today) ?? 0) > SWEEP_DAYS);
}

/** The habit in another status, with the day it went to the archive or came back. */
export function withStatus(h: Habit, status: HabitStatus, today: string): Habit {
  if (status === h.status) return h;
  if (status === "archived") return { ...h, status, archivedOn: today };
  if (status === "active") return { ...h, status, archivedOn: undefined, ...(h.status === "proposed" ? { created: today } : { resumed: today }) };
  return { ...h, status };
}

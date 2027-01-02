/**
 * The history of one habit (Eldar, 2027-01-02: «при нажатии на привычку открывалось окно привычки… и можно было увидеть
 * историю этой привычки»): every day since it began, its runs and its counts. Everything is read from the day files and
 * nothing is stored. The run here and `streak` in life.ts follow one rule, so the window and the tiles say one number.
 */
import { addDays } from "./dates";
import { habitDue, markOf, type Day, type Habit } from "./life";

/**
 * `held` — a vow with `clean_since:` on a day with no mark: untouched means held. `open` — today, not marked yet.
 * `none` — it was asked and nothing was written. `off` — not asked that day.
 */
export type DayState = "done" | "late" | "failed" | "held" | "none" | "open" | "skipped" | "off";

const keeps = (s: DayState) => s === "done" || s === "late" || s === "held";
const breaks = (s: DayState) => s === "failed" || s === "none";

/** A habit that is paused or archived is read as it was while it lived. */
const alive = (h: Habit): Habit => (h.status === "active" ? h : { ...h, status: "active" });

/** Is the habit asked on that weekday at all? A mark put on another day is shown and not counted, as `streak` does. */
export const askedOn = (h: Habit, date: string): boolean => (h.kind === "bad" && !!h.cleanSince) || habitDue({ ...alive(h), created: undefined }, date);

export function dayState(h: Habit, days: Map<string, Day>, date: string, today: string): DayState {
  const d = days.get(date);
  const m = d ? markOf(d, h.title) : undefined;
  if (m) return m;
  if (date > today) return "off";
  if (h.kind === "bad" && h.cleanSince && date >= h.cleanSince) return "held";
  if (!habitDue(alive(h), date)) return "off";
  return date === today && !d?.closed ? "open" : "none";
}

/** The first and the last day of its history: the day it was made, the vow's day or the first mark; a habit no longer kept ends on its last mark. */
export function habitSpan(h: Habit, days: Map<string, Day>, today: string): { from: string; to: string } | undefined {
  const marks = [...days.values()].filter((d) => d.date <= today && markOf(d, h.title)).map((d) => d.date).sort();
  const starts = [h.created?.slice(0, 10), h.cleanSince, marks[0]].filter((x): x is string => !!x && x <= today).sort();
  const to = h.status === "active" ? today : marks[marks.length - 1];
  if (!starts.length || !to) return undefined;
  return { from: starts[0], to };
}

export interface Run { from: string; to: string; days: number }

export interface HabitHistory {
  from: string;
  to: string;
  state: Map<string, DayState>;
  /** The run going on now; 0 when the last asked day broke it. */
  run: number;
  best: Run | undefined;
  /** Every run, oldest first. */
  runs: Run[];
  done: number;
  late: number;
  failed: number;
  /** Asked and left without a mark: counted apart, forgetting to answer is not a fall. */
  none: number;
  held: number;
}

export function habitHistory(h: Habit, days: Map<string, Day>, today: string): HabitHistory | undefined {
  const span = habitSpan(h, days, today);
  if (!span) return undefined;
  const out: HabitHistory = { ...span, state: new Map(), run: 0, best: undefined, runs: [], done: 0, late: 0, failed: 0, none: 0, held: 0 };
  let cur: Run | undefined;
  for (let date = span.from; date <= span.to; date = addDays(date, 1)) {
    const s = dayState(h, days, date, today);
    out.state.set(date, s);
    if (!askedOn(h, date)) continue;
    if (s === "done" || s === "late" || s === "failed" || s === "none" || s === "held") out[s]++;
    if (keeps(s)) {
      if (cur) { cur.to = date; cur.days++; } else out.runs.push((cur = { from: date, to: date, days: 1 }));
    } else if (breaks(s)) cur = undefined;
  }
  out.run = h.status === "active" ? cur?.days ?? 0 : 0;
  for (const r of out.runs) if (!out.best || r.days >= out.best.days) out.best = r;
  return out;
}

/**
 * Several habits that stand for one thing (one cell, several files): days in a row on which
 * none of them broke and at least one was asked. With one habit it is that habit's own run.
 */
export function groupRun(hs: Habit[], days: Map<string, Day>, today: string): number {
  const live = hs.filter((h) => h.status === "active");
  if (!live.length || live.length < hs.length) return 0;
  const froms = live.map((h) => habitSpan(h, days, today)?.from);
  if (froms.some((x) => !x)) return 0;
  const from = (froms as string[]).sort()[froms.length - 1];
  let n = 0;
  for (let date = today; date >= from; date = addDays(date, -1)) {
    const ss = live.map((h) => dayState(h, days, date, today));
    if (ss.some(breaks)) break;
    if (ss.some((s) => s === "open")) continue;
    if (ss.some((s, i) => keeps(s) && askedOn(live[i], date))) n++;
  }
  return n;
}

/** The share of its asked days that were kept, of those with an answer, in the last `n` days; undefined with no answer. */
export function keptShare(h: Habit, x: HabitHistory, n: number): { kept: number; asked: number } {
  let kept = 0, asked = 0;
  for (let i = 0, date = x.to; i < n && date >= x.from; i++, date = addDays(date, -1)) {
    const s = x.state.get(date)!;
    if (!askedOn(h, date)) continue;
    if (keeps(s)) { kept++; asked++; } else if (s === "failed") asked++;
  }
  return { kept, asked };
}

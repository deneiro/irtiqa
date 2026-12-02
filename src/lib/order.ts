/**
 * The order of the day (Eldar, 2026-12-02: «когда я нажимаю на гору, у меня список дел на день по порядку»).
 * `life/order.md` is a numbered list in his words; a line is one of
 *   `[[Привычка]] — заметка`      a habit, marked as everywhere else;
 *   `Подпись · @фаджр`             the day's tasks of that part, one by one;
 *   `Подпись · @задачи`            every task of the day no part above has taken;
 *   any other text                 a step; done means a line with its text in «Сделано».
 * A habit that stands on several lines is split into parts (Eldar, 2026-12-02: brushing in the morning
 * and the evening, «и только если сделаешь оба, отмечается»): each part is a step named by its alias,
 * and the habit is marked done when every part is (`togglePart`).
 */
import { habitDue, markOf, withMark, type Day, type Habit } from "./life";
import { parsePeriod, periodOf, type PeriodKey } from "./periods";

export const ORDER_REL = "life/order.md";

export type OrderItem =
  | { kind: "habit"; title: string; label: string; note: string }
  | { kind: "tasks"; label: string; period: PeriodKey | "rest" }
  | { kind: "step"; label: string };

export function parseOrder(text: string | null | undefined): OrderItem[] {
  const out: OrderItem[] = [];
  for (const raw of (text ?? "").split("\n")) {
    const m = raw.match(/^\s*\d+[.)]\s+(.+?)\s*$/);
    if (!m) continue;
    const line = m[1];
    const link = line.match(/^\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]\s*(?:[—–-]\s*(.*))?$/);
    if (link) { out.push({ kind: "habit", title: link[1].trim(), label: (link[2] ?? link[1]).trim(), note: (link[3] ?? "").trim() }); continue; }
    const tag = line.match(/^(.*?)\s*·\s*@(\S+)$/);
    if (tag) {
      const key = tag[2].toLowerCase() === "задачи" ? "rest" : parsePeriod(tag[2]);
      if (key) { out.push({ kind: "tasks", label: tag[1].trim(), period: key }); continue; }
    }
    out.push({ kind: "step", label: line });
  }
  return out;
}

export type OrderState = "done" | "late" | "failed" | "open";

export type OrderRow =
  | { kind: "habit"; n: string; label: string; note: string; title: string; state: OrderState }
  | { kind: "part"; n: string; label: string; note: string; title: string; state: OrderState }
  | { kind: "step"; n: string; label: string; note: string; state: OrderState }
  | { kind: "head"; n: string; label: string; note: string; state: OrderState; count: number }
  | { kind: "task"; n: string; label: string; note: string; index: number; state: OrderState };

/**
 * The order laid over a day: what each step stands at. A habit with no active file is an ordinary step;
 * a habit not due that day (Жума on a Monday) is left out, and the steps are numbered as shown.
 */
export function orderRows(items: OrderItem[], day: Day, habits: Habit[]): OrderRow[] {
  const taken = new Set(items.flatMap((it) => (it.kind === "tasks" && it.period !== "rest" ? [it.period] : [])));
  const rows: OrderRow[] = [];
  const lines = new Map<string, number>();
  for (const it of items) if (it.kind === "habit") lines.set(it.title, (lines.get(it.title) ?? 0) + 1);
  let k = 0;
  items.forEach((it) => {
    const habit = it.kind === "habit" ? habits.find((h) => h.title === it.title) : undefined;
    if (habit && !habitDue(habit, day.date)) return;
    const n = String(++k);
    if (it.kind === "habit" && habit && (lines.get(it.title) ?? 0) > 1) {
      const m = markOf(day, it.title);
      rows.push({ kind: "part", n, label: it.label, note: it.note, title: it.title, state: day.done.includes(it.label) || m === "done" || m === "late" ? "done" : "open" });
    } else if (it.kind === "habit" && habit) {
      const m = markOf(day, it.title);
      rows.push({ kind: "habit", n, label: it.label, note: it.note, title: it.title, state: m === "done" ? "done" : m === "late" ? "late" : m === "failed" ? "failed" : "open" });
    } else if (it.kind === "tasks") {
      const tasks = day.tasks.map((t, index) => ({ t, index })).filter(({ t }) => {
        const p = periodOf(t.text);
        return it.period === "rest" ? !p || !taken.has(p) : p === it.period;
      });
      const left = tasks.filter(({ t }) => !t.done).length;
      rows.push({ kind: "head", n, label: it.label, note: tasks.length ? `${tasks.length - left} из ${tasks.length}` : "задач нет", state: left ? "open" : "done", count: tasks.length });
      tasks.forEach(({ t, index }, j) => rows.push({ kind: "task", n: `${n}.${j + 1}`, label: t.text, note: "", index, state: t.done ? "done" : "open" }));
    } else {
      const label = it.kind === "habit" ? it.label : it.label;
      const note = it.kind === "habit" ? it.note : "";
      rows.push({ kind: "step", n, label, note, state: day.done.includes(label) ? "done" : "open" });
    }
  });
  return rows;
}

/** The step to do now: the first one not done, a task rather than its group. */
export function currentRow(rows: OrderRow[]): number {
  return rows.findIndex((r) => r.kind !== "head" && r.state === "open");
}

/** «Сделано» with a step ticked or unticked. */
export function toggleStep(day: Day, label: string): Day {
  return { ...day, done: day.done.includes(label) ? day.done.filter((x) => x !== label) : [...day.done, label] };
}

/** A part of a split habit ticked or unticked; the habit is done exactly when all its parts are. */
export function togglePart(day: Day, items: OrderItem[], title: string, label: string): Day {
  const parts = items.flatMap((it) => (it.kind === "habit" && it.title === title ? [it.label] : []));
  const m = markOf(day, title);
  // a habit marked done elsewhere (the evening survey) counts every part as done: unticking one starts from all of them
  let d: Day = m === "done" || m === "late" ? { ...day, done: [...day.done, ...parts.filter((p) => !day.done.includes(p))] } : day;
  d = toggleStep(d, label);
  const all = parts.every((p) => d.done.includes(p));
  if (all) return m === "done" || m === "late" ? d : withMark(d, title, "done");
  return m === "done" || m === "late" ? withMark(d, title, undefined) : d;
}

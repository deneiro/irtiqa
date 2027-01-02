import { useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { currentRow, orderRows, type OrderItem, type OrderRow } from "../../lib/order";
import type { Day, Habit } from "../../lib/life";
import { openHabit } from "../../lib/habitWindow";
import { TaskLine } from "./parts";

const STATE_WORD: Record<OrderRow["state"], string> = { done: "сделано", late: "поздно", failed: "не сделано", open: "" };

/** The order of the day, opened from the mountain: one step after another, the one to do now lit. */
export default function DayOrder({ items, day, habits, date, onHabit, onTask, onStep, onPart, onClose }: {
  items: OrderItem[];
  day: Day;
  habits: Habit[];
  date: string;
  onHabit: (title: string) => void;
  onTask: (index: number) => void;
  onStep: (label: string) => void;
  onPart: (title: string, label: string) => void;
  onClose: () => void;
}) {
  const rows = useMemo(() => orderRows(items, day, habits), [items, day, habits]);
  const now = currentRow(rows);
  const steps = rows.filter((r) => r.kind !== "head");
  const done = steps.filter((r) => r.state !== "open").length;
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  const tap = (r: OrderRow) => {
    if (day.closed) return;
    if (r.kind === "habit") onHabit(r.title);
    else if (r.kind === "task") onTask(r.index);
    else if (r.kind === "step") onStep(r.label);
    else if (r.kind === "part") onPart(r.title, r.label);
  };
  return createPortal(
    <div className="g-play g-orderwrap g-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="g-sheet g-order" role="dialog" aria-label="Порядок дня">
        <div className="g-order-head">
          <div><div className="g-kick">Порядок дня</div><h2>{done} из {steps.length}</h2></div>
          <button type="button" className="x" onClick={onClose} aria-label="Закрыть">×</button>
        </div>
        <i className="g-order-bar"><u style={{ width: `${steps.length ? (done / steps.length) * 100 : 0}%` }} /></i>
        {!items.length && <p className="g-faint">Порядка дня ещё нет: он пишется в life/order.md — скажи Claude, в каком порядке идёт твой день.</p>}
        <ol className="g-order-list">
          {rows.map((r, i) => r.kind === "head" ? (
            <li key={r.n} className={`head${r.state === "done" ? " done" : ""}`}><span className="n">{r.n}</span><b>{r.label}</b><small>{r.note}</small></li>
          ) : (
            <li key={r.n} className={`o-${r.kind} ${r.state}${i === now ? " now" : ""}`}>
              <div role="button" tabIndex={0} className="row" onClick={(e) => { if (!(e.target as HTMLElement).closest("a")) tap(r); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tap(r); } }} aria-pressed={r.state !== "open"} aria-label={`${r.label}: ${STATE_WORD[r.state] || "не отмечено"}`}>
                <span className="n">{r.n}</span>
                <span className="box">{r.state === "done" || r.state === "late" ? "✓" : r.state === "failed" ? "×" : ""}</span>
                <span className="t">{r.kind === "task" ? <TaskLine text={r.label} today={date} /> : r.label}{r.note && <small>{r.note}</small>}</span>
                <span className="end">
                  {r.kind === "habit" && <button type="button" className="hist" title="История" aria-label={`История: ${r.title}`} onClick={(e) => { e.stopPropagation(); openHabit(r.title); }} onKeyDown={(e) => e.stopPropagation()}>история</button>}
                  {i === now ? <em>сейчас</em> : r.state !== "open" && r.state !== "done" ? <em className={r.state}>{STATE_WORD[r.state]}</em> : null}
                </span>
              </div>
            </li>
          ))}
        </ol>
        <p className="g-faint">Нажми на шаг — он отмечен; ещё раз — снят. Порядок правится в life/order.md.</p>
      </div>
    </div>,
    document.body,
  );
}

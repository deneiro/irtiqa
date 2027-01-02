import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { dayMonth, plainLinks } from "../lib/dashboard";
import { WEEKDAYS_RU, addDays, plural, weekdayIndex } from "../lib/dates";
import { askOf } from "../lib/game";
import { runUnit } from "../lib/goalTable";
import { askedOn, habitHistory, keptShare, type DayState, type HabitHistory, type Run } from "../lib/habitHistory";
import { withStatus } from "../lib/habitSweep";
import { closeHabit, pickHabit, useOpenHabit, type OpenHabit } from "../lib/habitWindow";
import { emptyDay, habitTimeLabel, markOf, serializeHabit, withMark, type DayMark, type Habit, type HabitKind, type Life } from "../lib/life";
import { themeColor } from "../lib/themes";
import { useT } from "../lib/i18n";
import { useDayToday } from "../lib/useDayToday";
import { useStore } from "../store";
import { FlameIcon } from "./GameBits";
import "./HabitWindow.css";

const MONTHS = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
const WEEK = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];
/** Months shown before «показать всё». */
const MONTHS_SHOWN = 6;

/** What a mark is called: a vow is kept or broken, a prayer has its time, a habit is done. */
const WORDS: Record<HabitKind, Record<DayMark, string>> = {
  good: { done: "сделал", late: "поздно", failed: "не сделал", skipped: "пропуск" },
  bad: { done: "чисто", late: "чисто", failed: "срыв", skipped: "пропуск" },
  prayer: { done: "вовремя", late: "поздно", failed: "пропустил", skipped: "пропуск" },
};
const stateWord = (k: HabitKind, s: DayState) => s === "held" ? "чисто, срыва не записано" : s === "none" ? "без отметки" : s === "open" ? "ещё не отмечено" : s === "off" ? "не спрашивалось" : WORDS[k][s];

const freqWords = (f: string | string[]) => (Array.isArray(f) ? f.join(", ") : f === "weekly" ? "раз в неделю, по воскресеньям" : "каждый день");
const unitWords = (n: number, h: Habit) => { const u = runUnit([h]); return u === "week" ? plural(n, "неделя", "недели", "недель") : u === "time" ? plural(n, "раз", "раза", "раз") : plural(n, "день", "дня", "дней"); };
/** «3 декабря», with the year when it is another one. */
const when = (date: string, today: string) => `${dayMonth(date)}${date.slice(0, 4) === today.slice(0, 4) ? "" : ` ${date.slice(0, 4)}`}`;
const span = (r: Run, today: string) => {
  if (r.from === r.to) return when(r.from, today);
  const end = when(r.to, today);
  if (r.from.slice(0, 7) === r.to.slice(0, 7)) return `${Number(r.from.slice(8))}–${end}`;
  return `${r.from.slice(0, 4) === r.to.slice(0, 4) ? dayMonth(r.from) : when(r.from, r.from.slice(0, 4) === today.slice(0, 4) ? today : r.to)} — ${end}`;
};

/** The window of a habit, one for the whole app: its run, how much was done and every day of its history. */
export default function HabitWindow() {
  const open = useOpenHabit();
  const { life } = useStore();
  const ref = useRef<HTMLDialogElement>(null);
  const habit = open && life?.habits.find((h) => h.title === open.at);
  const shown = !!habit;
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (shown && !d.open) d.showModal();
    if (!shown && d.open) d.close();
  }, [shown]);
  // keys typed here stay here: «Сегодня» answers its questions by 1 · 2 · 3 and the order of the day closes on Escape
  useEffect(() => {
    const d = ref.current;
    const stop = (e: KeyboardEvent) => e.stopPropagation();
    d?.addEventListener("keydown", stop);
    return () => d?.removeEventListener("keydown", stop);
  }, []);
  return (
    <dialog ref={ref} className="hw" aria-label={habit?.title} onCancel={(e) => { e.preventDefault(); closeHabit(); }} onClose={() => { if (shown) closeHabit(); }} onClick={(e) => { if (e.target === ref.current) closeHabit(); }}>
      {open && habit && life && <Inside key={habit.rel} h={habit} life={life} open={open} />}
    </dialog>
  );
}

function Inside({ h, life, open }: { h: Habit; life: Life; open: OpenHabit }) {
  const { saveText, saveDayMerged } = useStore();
  const { themeLabel } = useT();
  const today = useDayToday();
  const [date, setDate] = useState(today);
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);
  const x = useMemo(() => habitHistory(h, life.days, today), [h, life.days, today]);
  const others = open.titles.flatMap((t) => life.habits.filter((o) => o.title === t));
  const live = h.status === "active";

  const run = async (f: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true); setErr(undefined);
    try { await f(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const mark = (m: DayMark | undefined) => run(async () => {
    const base = life.days.get(date) ?? emptyDay(date);
    await saveDayMerged(base, withMark(base, h.title, m));
  });
  const begin = () => run(() => saveText(h.rel, serializeHabit(withStatus(h, "active", today))));

  return (
    <div className="g-play hw-in" style={{ ["--c" as string]: themeColor(h.theme) }}>
      <header>
        <span className="ico">{askOf(h).icon ?? h.title.slice(0, 1)}</span>
        <div>
          <span className="g-kick">{[h.theme && themeLabel(h.theme), freqWords(h.freq), h.time && habitTimeLabel(h.time)].filter(Boolean).join(" · ")}</span>
          <h2>{h.title}</h2>
        </div>
        <button className="hw-x" aria-label="Закрыть" onClick={closeHabit}>×</button>
      </header>

      {others.length > 1 && (
        <div className="hw-tabs" role="group" aria-label="Привычки этой клетки">
          {others.map((o) => <button key={o.rel} className={o.rel === h.rel ? "on" : ""} aria-pressed={o.rel === h.rel} onClick={() => pickHabit(o.title)}>{o.title}<TabRun n={habitHistory(o, life.days, today)?.run ?? 0} /></button>)}
        </div>
      )}

      {!live && (
        <div className="hw-off">
          <p>{h.status === "proposed" ? "Предложена, ещё не начата." : h.status === "paused" ? "На паузе: бот о ней не спрашивает." : `В архиве${h.archivedOn ? ` с ${when(h.archivedOn, today)}` : ""}: бот о ней не спрашивает.`}</p>
          <button className="hw-btn main" disabled={busy} onClick={() => void begin()}>{h.status === "proposed" ? "Начать" : "Вернуть"}</button>
        </div>
      )}

      {x ? <>
        <Numbers h={h} x={x} today={today} />
        <Calendar h={h} x={x} today={today} picked={date} onPick={setDate} />
        <PickedDay h={h} life={life} x={x} date={date} today={today} busy={busy} onMark={(m) => void mark(m)} />
        {err && <p className="g-error" role="alert">Не записал: {err}</p>}
        <Runs h={h} x={x} today={today} />
      </> : <p className="g-faint">Отметок ещё не было. История начнётся с первого дня.</p>}
      {!x && err && <p className="g-error" role="alert">Не записал: {err}</p>}

      {h.body.trim() && <details className="hw-why"><summary>Зачем эта привычка</summary><p>{plainLinks(h.body.trim())}</p></details>}
      <footer>
        <Link className="g-link" to="/habits" onClick={closeHabit}>все привычки →</Link>
        {open.cell && <Link className="g-link" to={`/?tab=levels&id=${open.cell}`} onClick={closeHabit}>изменить клетку в таблице →</Link>}
      </footer>
    </div>
  );
}

const TabRun = ({ n }: { n: number }) => <em className={n ? "on" : ""}><FlameIcon />{n}</em>;

function Numbers({ h, x, today }: { h: Habit; x: HabitHistory; today: string }) {
  const month = keptShare(h, x, 30);
  const bad = h.kind === "bad";
  const all = x.done + x.late + x.held;
  return (
    <div className="hw-nums">
      <div className={`hw-run${x.run ? " on" : ""}`}><b><FlameIcon />{x.run}</b><span>{h.status === "active" ? `${unitWords(x.run, h)} ${bad ? "без срыва" : "подряд"}` : "серии сейчас нет"}</span></div>
      <div><b>{x.best?.days ?? 0}</b><span>лучшая серия</span>{x.best && <small>{span(x.best, today)}</small>}</div>
      {h.kind === "prayer"
        ? <div><b>{x.done}</b><span>вовремя</span><small>поздно {x.late} · пропустил {x.failed}</small></div>
        : <div><b>{all}</b><span>{bad ? plural(all, "чистый день", "чистых дня", "чистых дней") : plural(all, "раз сделал", "раза сделал", "раз сделал")}</span><small>{bad ? `${x.failed} ${plural(x.failed, "срыв", "срыва", "срывов")}` : `не сделал ${x.failed}`}</small></div>}
      <div><b>{month.asked ? `${Math.round((month.kept / month.asked) * 100)} %` : "—"}</b><span>за 30 дней</span><small>{month.asked ? `${month.kept} из ${month.asked} ${x.held ? "дней" : "отмеченных"}` : "отметок нет"}</small></div>
    </div>
  );
}

/** Every month of the history as a small calendar; a day is picked by a tap and marked below. */
function Calendar({ h, x, today, picked, onPick }: { h: Habit; x: HabitHistory; today: string; picked: string; onPick: (d: string) => void }) {
  const [all, setAll] = useState(false);
  const months = useMemo(() => {
    const out: string[] = [];
    for (let [y, m] = [Number(x.from.slice(0, 4)), Number(x.from.slice(5, 7))]; ;) {
      const key = `${y}-${String(m).padStart(2, "0")}`;
      if (key > x.to.slice(0, 7)) return out;
      out.push(key);
      if (++m > 12) { m = 1; y++; }
    }
  }, [x.from, x.to]);
  const list = all ? months : months.slice(-MONTHS_SHOWN);
  return (
    <section className="hw-hist">
      <h3>История<span>с {when(x.from, today)}</span>{months.length > MONTHS_SHOWN && <button className="g-link" onClick={() => setAll(!all)}>{all ? "свернуть" : `показать все ${months.length} ${plural(months.length, "месяц", "месяца", "месяцев")}`}</button>}</h3>
      <div className="hw-months">
        {list.map((m) => {
          const days = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate();
          const dates = Array.from({ length: days }, (_, i) => `${m}-${String(i + 1).padStart(2, "0")}`);
          const kept = dates.filter((d) => ["done", "late", "held"].includes(x.state.get(d) ?? "")).length;
          return (
            <div key={m} className="hw-month">
              <h4>{MONTHS[Number(m.slice(5, 7)) - 1]}{m.slice(0, 4) !== today.slice(0, 4) && ` ${m.slice(0, 4)}`}<em>{kept}</em></h4>
              <div className="hw-days">
                {WEEK.map((w) => <span key={w}>{w}</span>)}
                {dates.map((d, i) => {
                  const s = x.state.get(d);
                  const col = i === 0 ? { gridColumnStart: ((weekdayIndex(d) + 6) % 7) + 1 } : undefined;
                  if (!s) return <i key={d} style={col} className="out">{i + 1}</i>;
                  return <button key={d} style={col} className={`${s}${d === picked ? " on" : ""}${d === today ? " today" : ""}`} aria-pressed={d === picked} aria-label={`${dayMonth(d)}: ${stateWord(h.kind, s)}`} title={`${dayMonth(d)} — ${stateWord(h.kind, s)}`} onClick={() => onPick(d)}>{i + 1}</button>;
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="hw-key">
        <span><i className="done" />{h.kind === "bad" ? "чисто" : h.kind === "prayer" ? "вовремя" : "сделал"}</span>
        {h.cleanSince && h.kind === "bad" && <span><i className="held" />чисто, без записи</span>}
        {h.kind === "prayer" && <span><i className="late" />поздно</span>}
        <span><i className="failed" />{WORDS[h.kind].failed}</span>
        <span><i className="none" />без отметки</span>
      </div>
    </section>
  );
}

function PickedDay({ h, life, x, date, today, busy, onMark }: { h: Habit; life: Life; x: HabitHistory; date: string; today: string; busy: boolean; onMark: (m: DayMark | undefined) => void }) {
  const d = life.days.get(date);
  const m = d ? markOf(d, h.title) : undefined;
  const s = x.state.get(date) ?? "off";
  // a paused or archived habit is not marked today; its old days are still his to correct
  if (h.status !== "active" && date === today) return null;
  const asked = askedOn(h, date);
  const marks: DayMark[] = h.kind === "prayer" ? ["done", "late", "failed"] : ["done", "failed"];
  const name = date === today ? "Сегодня" : date === addDays(today, -1) ? "Вчера" : `${WEEKDAYS_RU[weekdayIndex(date)]}, ${when(date, today)}`;
  return (
    <div className="hw-day">
      <p><b>{name}</b>{stateWord(h.kind, s)}</p>
      {d?.closed ? <small>день закрыт, его не правят</small>
        : !asked && !m ? <small>{h.freq === "weekly" ? "отмечается в воскресенье" : "в этот день недели её нет"}</small>
        : <div role="group" aria-label={`Отметка: ${name}`}>{marks.map((k) => <button key={k} className={`hw-btn ${k}${m === k ? " on" : ""}`} aria-pressed={m === k} disabled={busy} onClick={() => onMark(m === k ? undefined : k)}>{WORDS[h.kind][k]}</button>)}</div>}
    </div>
  );
}

function Runs({ h, x, today }: { h: Habit; x: HabitHistory; today: string }) {
  const top = [...x.runs].filter((r) => r.days > 1).sort((a, b) => b.days - a.days || b.to.localeCompare(a.to)).slice(0, 5);
  if (top.length < 2) return null;
  const now = x.run ? x.runs[x.runs.length - 1] : undefined;
  return (
    <section className="hw-runs">
      <h3>Самые длинные серии</h3>
      {top.map((r) => <div key={r.from} className={r === now ? "hw-now" : ""}><span>{span(r, today)}{r === now && " · идёт"}</span><i><u style={{ width: `${(r.days / top[0].days) * 100}%` }} /></i><b>{r.days} {unitWords(r.days, h)}</b></div>)}
    </section>
  );
}

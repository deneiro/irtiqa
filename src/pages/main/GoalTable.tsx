import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BANNER } from "../../assets/play";
import { setTaskDone, taskId } from "../../lib/taskIds";
import { fmt, plainLinks } from "../../lib/dashboard";
import { isoWeekKey } from "../../lib/goals";
import { WEEK_ACTIONS, bestStreak, goalTable, incomeByMonth, isGoalId, setActionText, setPillarTitle, takeForWeek, weekLines, type GoalAction, type GoalPillar, type GoalTable as Table } from "../../lib/goalTable";
import type { Life } from "../../lib/life";
import { removePick, weekSpan } from "../../lib/carry";
import { useStore } from "../../store";
import { TaskLine } from "./parts";
import { Block, SceneFrame, SceneNumber, SceneTitle, SideCard } from "./Scene";
import "./GoalTable.css";

/** One colour a pillar, in the order of their numbers. */
const COLORS = ["#E2AB5E", "#7FB6E6", "#A89DFF", "#E58C6C", "#E39AC0", "#86C9A4", "#6FC7C2", "#D3CB78"];
const colorOf = (n: number): CSSProperties => ({ ["--c" as string]: COLORS[(n - 1) % COLORS.length] });
const MONTH1 = ["Я", "Ф", "М", "А", "М", "И", "И", "А", "С", "О", "Н", "Д"];
const MONTHS = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];

/** Eight things around a middle one, in reading order: 1 2 3 / 4 ● 5 / 6 7 8. */
function around<T>(eight: T[], middle: T): T[] {
  return [...eight.slice(0, 4), middle, ...eight.slice(4, 8)];
}
const eight = (p: GoalPillar): (GoalAction | undefined)[] => Array.from({ length: 8 }, (_, i) => p.actions[i]);
/** The words of a line with its sums kept whole: «1 000 000 ₸» never breaks across lines. */
const say = (s: string) => plainLinks(s).replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u00a0").replace(/ (?=₸)/g, "\u00a0");
const doneOf = (p: GoalPillar) => p.actions.filter((a) => a.done).length;

/** Everything the table writes: the year's file, this week's file and, when a tick is taken off, the day files. */
function useGoalWriter(today: string) {
  const { life, saveText, saveDayMerged } = useStore();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const run = async (f: (l: Life) => Promise<void>) => {
    if (!life || busy) return false;
    setBusy(true); setErr(undefined);
    try { await f(life); return true; } catch (e) { setErr(e instanceof Error ? e.message : String(e)); return false; } finally { setBusy(false); }
  };
  const year = today.slice(0, 4), week = isoWeekKey(today);
  const editYear = (edit: (c: string) => string) => run(async (l) => {
    const c = l.goals.get(year);
    if (c === undefined) return;
    const next = edit(c);
    if (next !== c) await saveText(`life/goals/${year}.md`, next);
  });
  return {
    busy, err,
    reword: (id: string, text: string) => editYear((c) => setActionText(c, id, text)),
    rename: (n: number, title: string) => editYear((c) => setPillarTitle(c, n, title)),
    /** A tick goes to the year and to this week's line; unticking clears every file that holds it, since any of them counts. */
    toggle: (a: GoalAction) => run(async (l) => {
      const done = !a.done;
      for (const k of done ? [year, week] : [...l.goals.keys()]) {
        const c = l.goals.get(k);
        if (c === undefined) continue;
        const next = setTaskDone(c, a.id, done, today);
        if (next !== c) await saveText(`life/goals/${k}.md`, next);
      }
      if (!done) for (const d of l.days.values()) {
        if (!d.tasks.some((t) => t.done && taskId(t.text).id === a.id)) continue;
        await saveDayMerged(d, { ...d, tasks: d.tasks.map((t) => (taskId(t.text).id === a.id ? { ...t, done: false } : t)) });
      }
    }),
    take: (a: GoalAction) => run((l) => saveText(`life/goals/${week}.md`, takeForWeek(l.goals.get(week), week, weekSpan(today), a, year))),
    drop: (id: string) => run(async (l) => { const c = l.goals.get(week); if (c) await saveText(`life/goals/${week}.md`, removePick(c, id)); }),
  };
}

/**
 * «Цель» (Eldar, 2027-01-01, in place of «Уровни»): one goal for the year and the 9×9 table around it. The middle
 * square holds the goal and the eight pillars, each outer square one pillar and its eight actions. A square opens
 * large, and there an action is ticked, reworded or taken for the week.
 */
export default function GoalTable({ life, today }: { life: Life; today: string }) {
  const table = useMemo(() => goalTable(life, today), [life, today]);
  const week = useMemo(() => weekLines(life, today), [life, today]);
  const income = useMemo(() => incomeByMonth(life, today), [life, today]);
  const [params, setParams] = useSearchParams();
  const year = today.slice(0, 4);
  if (!table) return <Block title={`Цель на ${year} год`}><p className="g-faint">Таблицы ещё нет. Назови Claude цель на {year} год — он запишет её и восемь опор в `life/goals/{year}.md`.</p></Block>;

  const asked = params.get("id") ?? undefined;
  const openN = Number(params.get("p")) || (isGoalId(asked) ? Number(asked.split(".")[1]) : 0);
  const openPillar = table.pillars.find((p) => p.n === openN);
  const show = (n?: number, id?: string) => setParams(n ? { tab: "levels", p: String(n), ...(id ? { id } : {}) } : { tab: "levels" }, { replace: true });
  const inWeek = new Set(week.filter((w) => !w.done).map((w) => w.id).filter(isGoalId));
  const all = table.pillars.flatMap((p) => p.actions);
  const done = all.filter((a) => a.done).length;
  const now = income.find((m) => m.state === "now");
  const share = table.target && now?.sum ? Math.round((now.sum / table.target) * 100) : undefined;
  const hit = table.target ? bestStreak(income, table.target) : 0;
  const top = Math.max(table.target ?? 1, ...income.map((m) => m.sum ?? 0));

  return (
    <div className="g-play">
      <div className="g-top">
        <SceneFrame art={BANNER.levels}>
          <SceneTitle kicker={`одна цель · ${year}`} title={<span className="gt-h1">{say(table.goal)}</span>} />
          <SceneNumber value={done} unit={`/ ${all.length}`} label="действий сделано" sub={inWeek.size ? `на этой неделе: ${inWeek.size}` : "на эту неделю ничего не взято"} />
        </SceneFrame>
        <SideCard kicker={`доход · ${MONTHS[Number(today.slice(5, 7)) - 1]}`}>
          <div className="gt-money"><b>{now?.sum === undefined ? "—" : fmt(now.sum)}</b><span>{table.target ? `из ${fmt(table.target)} ₸` : "₸"}{share !== undefined && ` · ${share} %`}</span></div>
          <div className="gt-year" role="img" aria-label={`Доход по месяцам: подряд от цели — ${hit} из ${table.streak}`}>
            {income.map((m, i) => (
              <div key={m.key} className={`${m.state}${table.target && (m.sum ?? 0) >= table.target ? " hit" : ""}`} title={`${MONTHS[i]}: ${m.sum === undefined ? (m.state === "future" ? "впереди" : "не записано") : `${fmt(m.sum)} ₸`}`}>
                <i><u style={{ height: `${((m.sum ?? 0) / top) * 100}%` }} /></i><span>{MONTH1[i]}</span>
              </div>
            ))}
          </div>
          <p className="g-rule">Месяцев подряд от цели: <b>{hit} из {table.streak}</b>. {now?.sum === undefined ? "Доход этого месяца ещё не записан — он берётся из «Денег» в днях." : "Считается из «Денег» в днях."}</p>
        </SideCard>
      </div>

      <Block title="Таблица 9 × 9" right="нажми на квадрат — откроется крупно" className="gt-block">
        <div className="gt">
          {around<GoalPillar | undefined>(Array.from({ length: 8 }, (_, i) => table.pillars[i]), undefined).map((p, i) => i === 4
            ? <Core key="core" table={table} show={show} />
            : p ? <Square key={p.n} p={p} inWeek={inWeek} show={show} /> : <div key={`e${i}`} className="gt-sq none" />)}
        </div>
      </Block>

      <PillarSheet p={openPillar} sel={isGoalId(asked) ? asked : undefined} inWeek={inWeek} today={today} onClose={() => show()} show={show} />
    </div>
  );
}

/** The middle square: the goal and the eight pillars, each with its share done. */
function Core({ table, show }: { table: Table; show: (n?: number) => void }) {
  const cells = around<GoalPillar | "goal" | undefined>(Array.from({ length: 8 }, (_, i) => table.pillars[i]), "goal");
  return (
    <div className="gt-sq core">
      {cells.map((c, i) => c === "goal" ? <div key="g" className="gt-goal"><span>{say(table.goal)}</span></div>
        : c ? (
          <button key={c.n} className="gt-pil" style={colorOf(c.n)} onClick={() => show(c.n)}>
            <b>{c.title}</b><i><u style={{ width: `${c.actions.length ? (doneOf(c) / c.actions.length) * 100 : 0}%` }} /></i>
          </button>
        ) : <div key={i} className="gt-cell empty" />)}
    </div>
  );
}

/** An outer square: the pillar in the middle, its eight actions around. */
function Square({ p, inWeek, show }: { p: GoalPillar; inWeek: Set<string>; show: (n?: number, id?: string) => void }) {
  const n = doneOf(p);
  return (
    <section className="gt-sq" style={colorOf(p.n)} aria-label={p.title}>
      {around<GoalAction | "pillar" | undefined>(eight(p), "pillar").map((a, i) => a === "pillar"
        ? <button key="p" className="gt-mid" onClick={() => show(p.n)}><b>{p.title}</b><span>{n} / {p.actions.length}</span></button>
        : a ? <button key={a.id} className={`gt-cell${a.done ? " done" : ""}${inWeek.has(a.id) ? " week" : ""}`} title={`${a.text}${inWeek.has(a.id) ? " · на этой неделе" : ""}`} onClick={() => show(p.n, a.id)}><span>{say(a.text)}</span></button>
        : <div key={i} className="gt-cell empty" />)}
    </section>
  );
}

/** One square, large: here an action is ticked, reworded and taken for the week. */
function PillarSheet({ p, sel, inWeek, today, onClose, show }: { p: GoalPillar | undefined; sel: string | undefined; inWeek: Set<string>; today: string; onClose: () => void; show: (n?: number, id?: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const w = useGoalWriter(today);
  const [edit, setEdit] = useState<string>();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (p && !d.open) d.showModal();
    if (!p && d.open) d.close();
  }, [p]);
  useEffect(() => setEdit(undefined), [p?.n, sel]);
  const a = p?.actions.find((x) => x.id === sel);
  const taken = inWeek.size;
  const full = taken >= WEEK_ACTIONS;
  const save = async (text: string) => { if (await (a ? w.reword(a.id, text) : w.rename(p!.n, text))) setEdit(undefined); };
  return (
    <dialog ref={ref} className="gt-sheet" aria-label={p?.title} onCancel={(e) => { e.preventDefault(); if (edit !== undefined) setEdit(undefined); else onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      {p && (
        <div className="g-play gt-in" style={colorOf(p.n)}>
          <header><div><span className="g-kick">опора {p.n} из 8</span><h2>{p.title}</h2></div><em>{doneOf(p)} / {p.actions.length}</em><button className="gt-x" aria-label="Закрыть" onClick={onClose}>×</button></header>
          <div className="gt-big">
            {around<GoalAction | "pillar" | undefined>(eight(p), "pillar").map((x, i) => x === "pillar"
              ? <button key="p" className={`gt-mid${!a ? " on" : ""}`} onClick={() => show(p.n)}><b>{p.title}</b></button>
              : x ? <button key={x.id} className={`gt-cell${x.done ? " done" : ""}${inWeek.has(x.id) ? " week" : ""}${sel === x.id ? " on" : ""}`} aria-pressed={sel === x.id} onClick={() => show(p.n, x.id)}><span>{say(x.text)}</span>{(x.done || inWeek.has(x.id)) && <small>{x.done ? "сделано" : "на этой неделе"}</small>}</button>
              : <div key={i} className="gt-cell empty" />)}
          </div>
          <footer>
            {edit !== undefined ? (
              <form onSubmit={(e) => { e.preventDefault(); void save(edit); }}>
                <input autoFocus value={edit} onChange={(e) => setEdit(e.target.value)} aria-label={a ? "Текст действия" : "Название опоры"} />
                <Btn main disabled={w.busy || !edit.trim()} submit>Сохранить</Btn><Btn onClick={() => setEdit(undefined)}>Отмена</Btn>
              </form>
            ) : a ? (
              <>
                <Btn main disabled={w.busy} onClick={() => void w.toggle(a)}>{a.done ? "Снять отметку" : "Сделано ✓"}</Btn>
                {!a.done && (inWeek.has(a.id)
                  ? <Btn disabled={w.busy} onClick={() => void w.drop(a.id)}>Убрать из недели</Btn>
                  : <Btn disabled={w.busy || full} onClick={() => void w.take(a)}>Взять на неделю</Btn>)}
                <Btn disabled={w.busy} onClick={() => setEdit(a.text)}>Изменить</Btn>
                {full && !a.done && !inWeek.has(a.id) && <p>На неделе уже {WEEK_ACTIONS} действия. Закрой одно — возьмёшь следующее.</p>}
              </>
            ) : <><Btn disabled={w.busy} onClick={() => setEdit(p.title)}>Переименовать опору</Btn><p>Нажми на действие: отметить, взять на неделю или изменить.</p></>}
            {w.err && <p className="g-error" role="alert">{w.err}</p>}
          </footer>
        </div>
      )}
    </dialog>
  );
}

function Btn({ main, submit, disabled, onClick, children }: { main?: boolean; submit?: boolean; disabled?: boolean; onClick?: () => void; children: ReactNode }) {
  return <button type={submit ? "submit" : "button"} className={`gt-btn${main ? " main" : ""}`} disabled={disabled} onClick={onClick}>{children}</button>;
}

/** The week's tasks on «Неделя»: what was taken from the table and what he named himself; a free place leads to the table. */
export function WeekSlots({ life, today }: { life: Life; today: string }) {
  const w = useGoalWriter(today);
  const lines = weekLines(life, today);
  const free = Math.max(0, WEEK_ACTIONS - lines.filter((l) => !l.done && isGoalId(l.id)).length);
  return (
    <div className="l-slots">
      {lines.map((l, i) => (
        <div key={i} className={`l-slot${l.done ? " done" : ""}`}>
          <TaskLine text={l.text} today={today} />
          {!l.done && l.id && <button className="l-x" title="Убрать из недели" disabled={w.busy} onClick={() => void w.drop(l.id!)}>×</button>}
        </div>
      ))}
      {Array.from({ length: free }, (_, i) => <Link key={`f${i}`} className="l-slot l-free" to="/?tab=levels">+ взять действие из таблицы цели</Link>)}
      {w.err && <p className="d-warn">{w.err}</p>}
    </div>
  );
}

/** The goal on «Месяц»: the eight pillars with their share done. */
export function PillarBars({ life, today }: { life: Life; today: string }) {
  const t = goalTable(life, today);
  if (!t) return <p className="g-faint">Цели на этот год ещё нет.</p>;
  return (
    <div className="gt-bars">
      <p>{say(t.goal)}</p>
      {t.pillars.map((p) => <Link key={p.n} to={`/?tab=levels&p=${p.n}`} style={colorOf(p.n)}><b>{p.title}</b><i><u style={{ width: `${p.actions.length ? (doneOf(p) / p.actions.length) * 100 : 0}%` }} /></i><em>{doneOf(p)} / {p.actions.length}</em></Link>)}
    </div>
  );
}

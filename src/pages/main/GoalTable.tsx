import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BANNER } from "../../assets/play";
import { setTaskDone, taskId } from "../../lib/taskIds";
import { fmt, plainLinks } from "../../lib/dashboard";
import { isoWeekKey } from "../../lib/goals";
import { WEEK_ACTIONS, bestStreak, cellFreq, cellHolds, goalTable, incomeByMonth, isGoalId, setCell, setPillarTitle, tableRuns, takeForWeek, weekLines, type CellHabit, type CellRun, type GoalAction, type GoalPillar, type GoalTable as Table } from "../../lib/goalTable";
import { withStatus } from "../../lib/habitSweep";
import { openHabit } from "../../lib/habitWindow";
import { HABIT_DIR, safeFilename, serializeHabit, type Habit, type HabitKind, type Life } from "../../lib/life";
import { THEMES } from "../../lib/themes";
import { useT } from "../../lib/i18n";
import { plural } from "../../lib/dates";
import { FlameIcon } from "../../components/GameBits";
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
type Runs = Map<string, CellRun>;
/** Cells of a pillar that stand: tasks done and habits with a run. */
const holdsOf = (p: GoalPillar, runs: Runs) => p.actions.filter((a) => cellHolds(a, runs)).length;
const share = (p: GoalPillar, runs: Runs) => `${p.actions.length ? (holdsOf(p, runs) / p.actions.length) * 100 : 0}%`;
const runWord = (r: CellRun) => r.unit === "week" ? plural(r.run, "неделя", "недели", "недель") : r.unit === "time" ? plural(r.run, "раз", "раза", "раз") : plural(r.run, "день", "дня", "дней");
/** What a habit cell says in words. */
const runSay = (r: CellRun) => r.lost.length ? `нет файла: ${r.lost.join(", ")}` : !r.begun ? (r.habits.length ? "в архиве" : "привычка не начата") : `серия ${r.run} ${runWord(r)}`;

/** The name a habit is linked by: its file. */
const linkOf = (h: Habit | undefined) => h?.rel.split("/").pop()!.replace(/\.md$/i, "");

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
    /** The words of a cell and its kind; one that becomes a habit leaves the week, a week holds tasks. */
    edit: (a: GoalAction, text: string, habit?: CellHabit) => run(async (l) => {
      const c = l.goals.get(year), wk = l.goals.get(week);
      if (c !== undefined) { const next = setCell(c, a.id, text, habit); if (next !== c) await saveText(`life/goals/${year}.md`, next); }
      if (habit && wk) { const next = removePick(wk, a.id); if (next !== wk) await saveText(`life/goals/${week}.md`, next); }
    }),
    /** A habit cell begins: its file is made (or an old one of that name is taken back) and the cell points at it. */
    begin: (a: GoalAction, h: { title: string; theme: string; kind: HabitKind }) => run(async (l) => {
      const c = l.goals.get(year), file = safeFilename(h.title);
      if (c === undefined || !a.habit || !file) return;
      const old = l.habits.find((x) => x.title === h.title || x.rel === `${HABIT_DIR}/${file}.md`);
      if (!old) await saveText(`${HABIT_DIR}/${file}.md`, serializeHabit({ title: h.title, theme: h.theme, kind: h.kind, freq: cellFreq(a.habit), status: "active", created: today, source: `[[${year}]]` }));
      else if (old.status !== "active") await saveText(old.rel, serializeHabit(withStatus(old, "active", today)));
      await saveText(`life/goals/${year}.md`, setCell(c, a.id, a.text, { links: [linkOf(old) ?? file], freq: "" }));
    }),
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
 * square holds the goal and the eight pillars, each outer square one pillar and its eight actions. Every cell is a task,
 * done or not, or a habit with its run (2027-01-02); a habit opens its window. A square opens large, and there a task is
 * ticked or taken for the week, a habit is begun, and any cell is edited.
 */
export default function GoalTable({ life, today }: { life: Life; today: string }) {
  const table = useMemo(() => goalTable(life, today), [life, today]);
  const week = useMemo(() => weekLines(life, today), [life, today]);
  const runs: Runs = useMemo(() => (table ? tableRuns(life, table, today) : new Map()), [life, table, today]);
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
  const tasks = all.filter((a) => !a.habit), habits = all.filter((a) => a.habit);
  const done = tasks.filter((a) => a.done).length, running = habits.filter((a) => cellHolds(a, runs)).length;
  const now = income.find((m) => m.state === "now");
  const ofMonth = table.target && now?.sum ? Math.round((now.sum / table.target) * 100) : undefined;
  const hit = table.target ? bestStreak(income, table.target) : 0;
  const top = Math.max(table.target ?? 1, ...income.map((m) => m.sum ?? 0));

  return (
    <div className="g-play">
      <div className="g-top">
        <SceneFrame art={BANNER.levels}>
          <SceneTitle kicker={`одна цель · ${year}`} title={<span className="gt-h1">{say(table.goal)}</span>} />
          <SceneNumber value={done} unit={`/ ${tasks.length}`} label="задач сделано" sub={`привычек держится ${running} из ${habits.length} · ${inWeek.size ? `на неделе: ${inWeek.size}` : "на неделю ничего не взято"}`} />
        </SceneFrame>
        <SideCard kicker={`доход · ${MONTHS[Number(today.slice(5, 7)) - 1]}`}>
          <div className="gt-money"><b>{now?.sum === undefined ? "—" : fmt(now.sum)}</b><span>{table.target ? `из ${fmt(table.target)} ₸` : "₸"}{ofMonth !== undefined && ` · ${ofMonth} %`}</span></div>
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

      <Block title="Таблица 9 × 9" right="✓ задача · огонь — привычка и её серия · нажми — откроется" className="gt-block">
        <div className="gt">
          {around<GoalPillar | undefined>(Array.from({ length: 8 }, (_, i) => table.pillars[i]), undefined).map((p, i) => i === 4
            ? <Core key="core" table={table} runs={runs} show={show} />
            : p ? <Square key={p.n} p={p} runs={runs} inWeek={inWeek} show={show} /> : <div key={`e${i}`} className="gt-sq none" />)}
        </div>
      </Block>

      <PillarSheet p={openPillar} sel={isGoalId(asked) ? asked : undefined} runs={runs} inWeek={inWeek} life={life} today={today} onClose={() => show()} show={show} />
    </div>
  );
}

/** The middle square: the goal and the eight pillars, each with its share done. */
function Core({ table, runs, show }: { table: Table; runs: Runs; show: (n?: number) => void }) {
  const cells = around<GoalPillar | "goal" | undefined>(Array.from({ length: 8 }, (_, i) => table.pillars[i]), "goal");
  return (
    <div className="gt-sq core">
      {cells.map((c, i) => c === "goal" ? <div key="g" className="gt-goal"><span>{say(table.goal)}</span></div>
        : c ? (
          <button key={c.n} className="gt-pil" style={colorOf(c.n)} onClick={() => show(c.n)}>
            <b>{c.title}</b><i><u style={{ width: share(c, runs) }} /></i>
          </button>
        ) : <div key={i} className="gt-cell empty" />)}
    </div>
  );
}

/** The mark of a cell: a box for a task, a flame with its run for a habit. */
function Mark({ a, r }: { a: GoalAction; r: CellRun | undefined }) {
  if (!r) return <em className={`gt-mark box${a.done ? " on" : ""}`}>{a.done ? "✓" : ""}</em>;
  return <em className={`gt-mark fire${r.run ? " on" : ""}${r.begun ? "" : " idle"}`}><FlameIcon />{r.begun && r.run}</em>;
}

/** A habit opens its own window; one not begun, or whose file is gone, opens in the sheet, where that is put right. */
const opensWindow = (r: CellRun) => r.habits.length > 0 && !r.lost.length;

/** An outer square: the pillar in the middle, its eight actions around. */
function Square({ p, runs, inWeek, show }: { p: GoalPillar; runs: Runs; inWeek: Set<string>; show: (n?: number, id?: string) => void }) {
  return (
    <section className="gt-sq" style={colorOf(p.n)} aria-label={p.title}>
      {around<GoalAction | "pillar" | undefined>(eight(p), "pillar").map((a, i) => a === "pillar"
        ? <button key="p" className="gt-mid" onClick={() => show(p.n)}><b>{p.title}</b><span>{holdsOf(p, runs)} / {p.actions.length}</span></button>
        : a ? <Cell key={a.id} a={a} r={runs.get(a.id)} week={inWeek.has(a.id)} onClick={() => { const r = runs.get(a.id); if (r && opensWindow(r)) openHabit(r.habits.map((h) => h.title), a.id); else show(p.n, a.id); }} />
        : <div key={i} className="gt-cell empty" />)}
    </section>
  );
}

function Cell({ a, r, week, onClick }: { a: GoalAction; r: CellRun | undefined; week: boolean; onClick: () => void }) {
  const state = r ? runSay(r) : a.done ? "сделано" : week ? "на этой неделе" : "не сделано";
  return <button className={`gt-cell${a.done ? " done" : ""}${r ? " habit" : ""}${r?.run ? " runs" : ""}${week ? " week" : ""}`} title={`${a.text} · ${state}`} aria-label={`${a.text}: ${state}`} onClick={onClick}><span>{say(a.text)}</span><Mark a={a} r={r} /></button>;
}

/** One square, large: here a task is ticked and taken for the week, a habit is begun, any cell is edited. */
function PillarSheet({ p, sel, runs, inWeek, life, today, onClose, show }: { p: GoalPillar | undefined; sel: string | undefined; runs: Runs; inWeek: Set<string>; life: Life; today: string; onClose: () => void; show: (n?: number, id?: string) => void }) {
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
  const r = a && runs.get(a.id);
  return (
    <dialog ref={ref} className="gt-sheet" aria-label={p?.title} onCancel={(e) => { e.preventDefault(); if (edit !== undefined) setEdit(undefined); else onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      {p && (
        <div className="g-play gt-in" style={colorOf(p.n)}>
          <header><div><span className="g-kick">опора {p.n} из 8</span><h2>{p.title}</h2></div><em>{holdsOf(p, runs)} / {p.actions.length}</em><button className="gt-x" aria-label="Закрыть" onClick={onClose}>×</button></header>
          <div className="gt-big">
            {around<GoalAction | "pillar" | undefined>(eight(p), "pillar").map((x, i) => x === "pillar"
              ? <button key="p" className={`gt-mid${!a ? " on" : ""}`} onClick={() => show(p.n)}><b>{p.title}</b></button>
              : x ? <button key={x.id} className={`gt-cell${x.done ? " done" : ""}${x.habit ? " habit" : ""}${runs.get(x.id)?.run ? " runs" : ""}${inWeek.has(x.id) ? " week" : ""}${sel === x.id ? " on" : ""}`} aria-pressed={sel === x.id} onClick={() => show(p.n, x.id)}><span>{say(x.text)}</span><Mark a={x} r={runs.get(x.id)} /><small>{x.habit ? runSay(runs.get(x.id)!) : x.done ? "сделано" : inWeek.has(x.id) ? "на этой неделе" : "задача"}</small></button>
              : <div key={i} className="gt-cell empty" />)}
          </div>
          <footer>
            {edit !== undefined ? (
              a ? <CellForm key={a.id} a={a} habits={life.habits} busy={w.busy} onCancel={() => setEdit(undefined)} onSave={async (text, habit) => { if (await w.edit(a, text, habit)) setEdit(undefined); }} />
              : <form onSubmit={async (e) => { e.preventDefault(); if (await w.rename(p.n, edit)) setEdit(undefined); }}>
                <input autoFocus value={edit} onChange={(e) => setEdit(e.target.value)} aria-label="Название опоры" />
                <Btn main disabled={w.busy || !edit.trim()} submit>Сохранить</Btn><Btn onClick={() => setEdit(undefined)}>Отмена</Btn>
              </form>
            ) : a && r ? (
              <>
                {opensWindow(r) ? <Btn main onClick={() => openHabit(r.habits.map((h) => h.title), a.id)}>Открыть историю</Btn>
                  : !r.lost.length && <Begin key={a.id} a={a} p={p} runs={runs} busy={w.busy} onBegin={(h) => void w.begin(a, h)} />}
                <Btn disabled={w.busy} onClick={() => setEdit(a.text)}>Изменить</Btn>
                {r.lost.length > 0 && <p>Файла привычки «{r.lost.join("», «")}» нет. Нажми «Изменить» и выбери другую.</p>}
              </>
            ) : a ? (
              <>
                <Btn main disabled={w.busy} onClick={() => void w.toggle(a)}>{a.done ? "Снять отметку" : "Сделано ✓"}</Btn>
                {!a.done && (inWeek.has(a.id)
                  ? <Btn disabled={w.busy} onClick={() => void w.drop(a.id)}>Убрать из недели</Btn>
                  : <Btn disabled={w.busy || full} onClick={() => void w.take(a)}>Взять на неделю</Btn>)}
                <Btn disabled={w.busy} onClick={() => setEdit(a.text)}>Изменить</Btn>
                {full && !a.done && !inWeek.has(a.id) && <p>На неделе уже {WEEK_ACTIONS} действия. Закрой одно — возьмёшь следующее.</p>}
              </>
            ) : <><Btn disabled={w.busy} onClick={() => setEdit(p.title)}>Переименовать опору</Btn><p>Нажми на клетку: задачу отметить или взять на неделю, привычку начать или открыть.</p></>}
            {w.err && <p className="g-error" role="alert">{w.err}</p>}
          </footer>
        </div>
      )}
    </dialog>
  );
}

/** What a cell is made of: its words, and a task or a habit — one he already keeps, or a new one by how often. */
function CellForm({ a, habits, busy, onSave, onCancel }: { a: GoalAction; habits: Habit[]; busy: boolean; onSave: (text: string, habit?: CellHabit) => void; onCancel: () => void }) {
  const [text, setText] = useState(a.text);
  const now = a.habit?.links.length ? "same" : a.habit ? `f:${a.habit.freq}` : "f:каждый день";
  const [isHabit, setHabit] = useState(!!a.habit);
  const [pick, setPick] = useState(now);
  const freqs = [...new Set(["каждый день", "пн–пт", "раз в неделю", ...(a.habit?.freq ? [a.habit.freq] : [])])];
  const habit = (): CellHabit => pick === "same" ? a.habit! : pick.startsWith("h:") ? { links: [pick.slice(2)], freq: "" } : { links: [], freq: pick.slice(2) };
  return (
    <form className="gt-form" onSubmit={(e) => { e.preventDefault(); onSave(text, isHabit ? habit() : undefined); }}>
      <input autoFocus value={text} onChange={(e) => setText(e.target.value)} aria-label="Текст клетки" />
      <div className="gt-kind" role="group" aria-label="Что это">
        <button type="button" className={isHabit ? "" : "on"} aria-pressed={!isHabit} onClick={() => setHabit(false)}>задача</button>
        <button type="button" className={isHabit ? "on" : ""} aria-pressed={isHabit} onClick={() => setHabit(true)}>привычка</button>
      </div>
      {isHabit && (
        <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Какая привычка">
          {a.habit && a.habit.links.length > 0 && <option value="same">{a.habit.links.join(" + ")}</option>}
          <optgroup label="новая">{freqs.map((f) => <option key={f} value={`f:${f}`}>новая · {f}</option>)}</optgroup>
          <optgroup label="из моих">{habits.filter((h) => h.status === "active").sort((x, y) => x.title.localeCompare(y.title, "ru")).map((h) => <option key={h.rel} value={`h:${linkOf(h)}`}>{h.title}</option>)}</optgroup>
        </select>
      )}
      <Btn main disabled={busy || !text.trim()} submit>Сохранить</Btn><Btn onClick={onCancel}>Отмена</Btn>
    </form>
  );
}

/** A habit cell not begun yet: begun here, it gets its file, and the bot asks about it from that evening. */
function Begin({ a, p, runs, busy, onBegin }: { a: GoalAction; p: GoalPillar; runs: Runs; busy: boolean; onBegin: (h: { title: string; theme: string; kind: HabitKind }) => void }) {
  const { themeLabel } = useT();
  const near = p.actions.flatMap((x) => runs.get(x.id)?.habits ?? []).find((h) => h.theme)?.theme;
  const [theme, setTheme] = useState(near ?? "Business & career");
  return (
    <div className="gt-begin">
      <Btn main disabled={busy} onClick={() => onBegin({ title: a.text, theme, kind: "good" })}>Начать привычку</Btn>
      <select value={theme} onChange={(e) => setTheme(e.target.value)} aria-label="Тема привычки">{THEMES.map((t) => <option key={t.name} value={t.name}>{themeLabel(t.name)}</option>)}</select>
      <p>{a.habit?.freq || "каждый день"} · бот будет спрашивать о ней вечером</p>
    </div>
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
  const runs = tableRuns(life, t, today);
  return (
    <div className="gt-bars">
      <p>{say(t.goal)}</p>
      {t.pillars.map((p) => <Link key={p.n} to={`/?tab=levels&p=${p.n}`} style={colorOf(p.n)}><b>{p.title}</b><i><u style={{ width: share(p, runs) }} /></i><em>{holdsOf(p, runs)} / {p.actions.length}</em></Link>)}
    </div>
  );
}

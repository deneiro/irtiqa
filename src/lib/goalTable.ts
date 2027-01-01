/**
 * The one goal of the year as a 9×9 table (Eldar, 2027-01-01: «вместо него визуально красивый вот это 64 ячеек»):
 * the goal in the middle, eight pillars around it, eight actions around each pillar. It lives in the year's file,
 * `life/goals/2027.md`: the goal is the first line of `## Цели`, the table is `## Таблица 9×9` — `### 1 Опора` and
 * under it `- [ ] **G27.1.1** действие`. The ID has the shape of a bank ID, so a week, a day and the bot carry and
 * tick such a line the way they always did; a tick in any of those files counts here.
 */
import { tickedIds } from "./taskIds";
import { appendTasks, newWeekFile, stripCarry } from "./carry";
import { isoWeekKey, parseGoalLine, parseGoals } from "./goals";
import { earnedOf, type Life } from "./life";

export interface GoalAction { id: string; text: string; done: boolean; doneOn: string | undefined }
export interface GoalPillar { n: number; title: string; actions: GoalAction[] }
/** `streak`: how many months in a row at the target count as «стабильно» (his word, 2027-01-01: three). */
export interface GoalTable { key: string; goal: string; target: number | undefined; streak: number; pillars: GoalPillar[] }

/** Open actions a week may hold at a time: three that get done beat sixty-four that wait. */
export const WEEK_ACTIONS = 3;
export const isGoalId = (id: string | undefined): id is string => !!id && /^G\d{2}\.\d+\.\d+$/.test(id);

const HEAD = /^## Таблица 9×9\s*$/;
const PILLAR = /^### (\d)\s+(.+?)\s*$/;
const ACTION = /^(\s*-\s+\[)([ xX])(\]\s+\*\*(G\d{2}\.\d+\.\d+)\*\*\s+)(.+?)\s*$/;
const DONE = /\s*✓\s*(\d{4}-\d{2}-\d{2})\s*$/;

/** «1 000 000 ₸ в месяц» → 1000000. */
export function targetOf(goal: string): number | undefined {
  const m = goal.match(/(\d[\d\s\u00a0\u202f]*)\s*₸/);
  return m ? Number(m[1].replace(/\D/g, "")) : undefined;
}

export function parseGoalTable(key: string, content: string, ticked: Set<string> = new Set()): GoalTable | undefined {
  const first = parseGoals(key, content).goals[0];
  const pillars: GoalPillar[] = [];
  let on = false;
  for (const l of content.split("\n")) {
    if (/^## /.test(l)) { on = HEAD.test(l); continue; }
    if (!on) continue;
    const p = l.match(PILLAR);
    if (p) { pillars.push({ n: Number(p[1]), title: p[2], actions: [] }); continue; }
    const a = l.match(ACTION);
    if (a && pillars.length) pillars[pillars.length - 1].actions.push({ id: a[4], text: a[5].replace(DONE, ""), done: a[2] !== " " || ticked.has(a[4]), doneOn: a[5].match(DONE)?.[1] });
  }
  if (!first || !pillars.length) return undefined;
  const { title: goal, measure } = parseGoalLine(first);
  return { key, goal, target: targetOf(goal), streak: Number(measure?.match(/(\d+)\s+месяц\S*\s+подряд/)?.[1] ?? 1), pillars };
}

/** The table of the year of `date`, with the ticks of every week and day file counted in. */
export function goalTable(life: Life, date: string): GoalTable | undefined {
  const key = date.slice(0, 4);
  const content = life.goals.get(key);
  if (!content) return undefined;
  const outside = [...life.goals].filter(([k]) => k !== key).map(([, c]) => c);
  for (const d of life.days.values()) for (const t of d.tasks) if (t.done) outside.push(`- [x] ${t.text}`);
  return parseGoalTable(key, content, tickedIds(outside));
}

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

/** His own wording of an action; the ID, the box and the day it was done stay. */
export function setActionText(content: string, id: string, text: string): string {
  const next = oneLine(text);
  if (!next) return content;
  return content.split("\n").map((l) => {
    const m = l.match(ACTION);
    return m && m[4] === id ? `${m[1]}${m[2]}${m[3]}${next}${m[5].match(DONE)?.[0] ?? ""}` : l;
  }).join("\n");
}

export function setPillarTitle(content: string, n: number, title: string): string {
  const next = oneLine(title);
  if (!next) return content;
  let on = false;
  return content.split("\n").map((l) => {
    if (/^## /.test(l)) on = HEAD.test(l);
    return on && l.match(PILLAR)?.[1] === String(n) ? `### ${n} ${next}` : l;
  }).join("\n");
}

export interface WeekLine { text: string; id: string | undefined; done: boolean }

/** The lines of this week's `## Задачи`. */
export function weekLines(life: Life, date: string): WeekLine[] {
  const key = isoWeekKey(date);
  const file = life.goals.get(key);
  return file ? parseGoals(key, file).tasks.map((t) => ({ text: t.text, done: t.done, id: stripCarry(t.text).match(/^\*\*([A-Z]\d{2}(?:\.\d+)*)\*\*/)?.[1] })) : [];
}

/** The week file with the action in it; the file is made when missing. `span` is Monday and Sunday of the week. */
export function takeForWeek(content: string | undefined, weekKey: string, span: [string, string], a: GoalAction, yearKey: string): string {
  return appendTasks(content ?? newWeekFile(weekKey, ...span), [`**${a.id}** ${a.text} — [[${yearKey}]]`]);
}

export interface MonthIncome { key: string; sum: number | undefined; state: "past" | "now" | "future" }

/** What the day files say was earned, month by month; a month with no income written is `undefined`, not zero. */
export function incomeByMonth(life: Life, date: string): MonthIncome[] {
  const year = date.slice(0, 4), cur = date.slice(0, 7);
  const sums = new Map<string, number>();
  for (const d of life.days.values()) {
    const e = earnedOf(d);
    if (e > 0 && d.date.startsWith(year)) sums.set(d.date.slice(0, 7), (sums.get(d.date.slice(0, 7)) ?? 0) + e);
  }
  return Array.from({ length: 12 }, (_, i) => {
    const key = `${year}-${String(i + 1).padStart(2, "0")}`;
    return { key, sum: sums.get(key), state: key < cur ? "past" : key === cur ? "now" : "future" };
  });
}

/** The longest run of months in a row at the target; a month with nothing written breaks it. */
export function bestStreak(income: MonthIncome[], target: number): number {
  let run = 0, best = 0;
  for (const m of income) { run = (m.sum ?? 0) >= target ? run + 1 : 0; best = Math.max(best, run); }
  return best;
}

import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays } from "./dates";
import { groupRun, habitHistory, keptShare } from "./habitHistory";
import { emptyDay, streak, withMark, type Day, type DayMark, type Habit } from "./life";

const habit = (title: string, more: Partial<Habit> = {}): Habit => ({ rel: `life/habits/${title}.md`, title, theme: undefined, kind: "good", freq: "daily", status: "active", created: "2030-01-01", source: undefined, body: "", ...more });
/** Marks from 1 January on, a letter a day: d done, l late, f failed, s skipped, «.» a day with no mark, «_» no file. */
function days(marks: Record<string, string>): Map<string, Day> {
  const word: Record<string, DayMark> = { d: "done", l: "late", f: "failed", s: "skipped" };
  const out = new Map<string, Day>();
  for (const [title, line] of Object.entries(marks)) [...line].forEach((c, i) => {
    const date = addDays("2030-01-01", i);
    if (c !== "_") out.set(date, withMark(out.get(date) ?? emptyDay(date), title, word[c]));
  });
  return out;
}

test("runs, the best one and the counts; the run is the one the tiles show", () => {
  const h = habit("А"), ds = days({ "А": "dddfdlsd." }), today = "2030-01-09";
  const x = habitHistory(h, ds, today)!;
  assert.equal(x.run, 3);
  assert.equal(x.run, streak(h, ds, today));
  assert.deepEqual(x.best, { from: "2030-01-05", to: "2030-01-08", days: 3 });
  assert.deepEqual([x.done, x.late, x.failed, x.none], [5, 1, 1, 0]);
  assert.equal(x.state.get(today), "open");
  assert.deepEqual(keptShare(h, x, 30), { kept: 6, asked: 7 });
});

test("a day with no answer and a day with no file end the run and are not falls", () => {
  const h = habit("А"), ds = days({ "А": "dd._d" });
  const x = habitHistory(h, ds, "2030-01-05")!;
  assert.deepEqual([x.run, x.none, x.failed], [1, 2, 0]);
  assert.equal(x.run, streak(h, ds, "2030-01-05"));
});

test("a vow with clean_since holds on silent days, also before the app knew it", () => {
  const h = habit("А", { kind: "bad", cleanSince: "2029-12-30" });
  for (const [line, run] of [["__.", 5], ["_f.", 1]] as const) {
    const ds = days({ "А": line });
    assert.equal(habitHistory(h, ds, "2030-01-03")!.run, run);
    assert.equal(streak(h, ds, "2030-01-03"), run);
  }
});

test("a weekly habit counts its Sundays; a mark on another day is shown and not counted", () => {
  const h = habit("А", { freq: "weekly" }), ds = days({ "А": "._d__d______d" }); // 6 and 13 January 2030 are Sundays
  const x = habitHistory(h, ds, "2030-01-14")!;
  assert.deepEqual([x.run, x.done, x.state.get("2030-01-03")], [2, 2, "done"]);
  assert.equal(x.run, streak(h, ds, "2030-01-14"));
});

test("an archived habit keeps its history and has no run", () => {
  const x = habitHistory(habit("А", { status: "archived" }), days({ "А": "ddd...." }), "2030-02-01")!;
  assert.deepEqual([x.to, x.run, x.best?.days, x.none], ["2030-01-03", 0, 3, 0]);
  assert.equal(habitHistory(habit("Б", { status: "archived" }), new Map(), "2030-02-01"), undefined);
});

test("several habits as one: a day counts when none of them broke", () => {
  const a = habit("А"), b = habit("Б", { freq: ["пн", "вт", "ср", "чт", "сб", "вс"] }); // 4 January 2030 is a Friday
  const ds = days({ "А": "fddddd", "Б": "dddsdd" });
  assert.equal(groupRun([a, b], ds, "2030-01-06"), 5);
  assert.equal(groupRun([a, b], days({ "А": "dddddd", "Б": "dddsfd" }), "2030-01-06"), 1);
  assert.equal(groupRun([a], days({ "А": "ddd" }), "2030-01-03"), streak(a, days({ "А": "ddd" }), "2030-01-03"));
  assert.equal(groupRun([], new Map(), "2030-01-03"), 0);
});

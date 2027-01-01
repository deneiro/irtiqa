import assert from "node:assert/strict";
import { test } from "node:test";
import { setTaskDone } from "./taskIds";
import { appendTasks, carriedFrom, carryDays, carryWeeks, daysToCarry, markMoved, openWeekTasks, removePick, stripCarry, weekSpan } from "./carry";
import { parseGoals } from "./goals";
import { emptyDay, parseDay, serializeDay } from "./life";

test("a day's open tasks move to the next day and stay moved", () => {
  const d1 = parseDay({ rel: "life/days/2026-11-08.md", mtime: 0, content: "---\ndate: 2026-11-08\ntype: day\nclosed: false\n---\n## Задачи\n- [ ] Позвонить — [[X]]\n- [x] Сделано\n\n## Сделано\n" });
  const d2 = emptyDay("2026-11-09");
  const out = carryDays([d1], d2);
  assert.equal(out.length, 2);
  const [old, today] = out;
  assert.deepEqual(old.tasks.map((t) => t.text), ["Сделано"]);
  assert.match(serializeDay(old), /^- \[>\] Позвонить — \[\[X\]\]$/m);
  assert.deepEqual(today.tasks.map((t) => t.text), ["Позвонить — [[X]] · с 2026-11-08"]);
  // the moved line is not a task when read again
  const again = parseDay({ rel: "life/days/2026-11-08.md", mtime: 0, content: serializeDay(old) });
  assert.deepEqual(again.tasks.map((t) => t.text), ["Сделано"]);
  // a second day later: the origin stays, no duplicate, nothing older than the rule moves
  const third = carryDays([out[1]], emptyDay("2026-11-10"))[1];
  assert.deepEqual(third.tasks.map((t) => t.text), ["Позвонить — [[X]] · с 2026-11-08"]);
  assert.equal(carriedFrom(third.tasks[0].text), "2026-11-08");
  assert.equal(stripCarry(third.tasks[0].text), "Позвонить — [[X]]");
  const old7 = { ...emptyDay("2026-11-01"), tasks: [{ done: false, text: "старое" }] };
  assert.deepEqual(carryDays([old7], emptyDay("2026-11-09")), []);
});

test("a week's open tasks move to the next week; the old file keeps them as moved", () => {
  const w45 = "---\ntype: goals\nperiod: week\nfrom: 2026-11-02\nto: 2026-11-08\n---\n# Неделя 45\n\n## Цели\n- x\n\n## Задачи\n\n- [ ] **F01.1.1.1** Узнать — [[Банк]]\n- [x] Готово\n- Времени нет.\n";
  const out = carryWeeks(new Map([["2026-W45", w45]]), "2026-W46", "2026-11-09", "2026-11-15");
  assert.match(out.get("2026-W45")!, /^- \[>\] \*\*F01\.1\.1\.1\*\* Узнать — \[\[Банк\]\]$/m);
  assert.deepEqual(parseGoals("2026-W45", out.get("2026-W45")!).tasks.map((t) => t.text), ["Готово"]);
  const w46 = out.get("2026-W46")!;
  assert.match(w46, /^# Неделя 46 — 9–15 ноября$/m);
  assert.deepEqual(openWeekTasks(w46), ["**F01.1.1.1** Узнать — [[Банк]] · с 2026-W45"]);
  // nothing open → nothing written
  assert.equal(carryWeeks(new Map([["2026-W45", markMoved(w45)]]), "2026-W46", "2026-11-09", "2026-11-15").size, 0);
});

test("appendTasks adds to an existing section before Фокус and skips duplicates", () => {
  const f = "## Цели\n- a\n\n## Задачи\n- [ ] Одна\n\n## Фокус\n1. x\n";
  const out = appendTasks(f, ["Две", "одна"]);
  assert.equal(out, "## Цели\n- a\n\n## Задачи\n- [ ] Одна\n- [ ] Две\n\n## Фокус\n1. x\n");
  assert.equal(appendTasks("## Цели\n- a\n\n## Фокус\n1. x\n", ["Т"]), "## Цели\n- a\n\n## Задачи\n- [ ] Т\n\n## Фокус\n1. x\n");
});

test("the days that give tasks: open ones, from the rule's start, before today, not closed", () => {
  const day = (date: string, tasks: string, closed = false) => parseDay({ rel: `life/days/${date}.md`, mtime: 0, content: `---\ndate: ${date}\ntype: day\nclosed: ${closed}\n---\n## Задачи\n${tasks}\n` });
  const days = [day("2026-11-07", "- [ ] старое"), day("2026-11-22", "- [x] сделано"), day("2026-11-23", "- [ ] открыто", true), day("2026-11-24", "- [ ] открыто\n- [x] сделано"), day("2026-11-25", "- [ ] сегодня")];
  assert.deepEqual(daysToCarry(days, "2026-11-25"), ["2026-11-24"]);
  // carried once, the day gives nothing more
  const out = carryDays([days[3]], days[4]);
  assert.deepEqual(out[1].tasks.map((t) => t.text), ["сегодня", "открыто · с 2026-11-24"]);
  assert.deepEqual(daysToCarry([out[0], out[1]], "2026-11-25"), []);
});

test("setTaskDone ticks and unticks every line of one ID, leaving others and moved lines", () => {
  const c = "## A\n- [ ] **F01.1.1.1** Узнать\n  нужно: x\n- [ ] **F01.1.1.10** Другое\n- [>] **F01.1.1.1** Узнать · с 2026-W45\n";
  const on = setTaskDone(c, "F01.1.1.1", true, "2026-12-03");
  assert.equal(on, "## A\n- [x] **F01.1.1.1** Узнать ✓ 2026-12-03\n  нужно: x\n- [ ] **F01.1.1.10** Другое\n- [>] **F01.1.1.1** Узнать · с 2026-W45\n");
  assert.equal(setTaskDone(on, "F01.1.1.1", true, "2026-12-04"), on);
  assert.equal(setTaskDone(on, "F01.1.1.1", false, "2026-12-04"), c);
});

test("removePick takes an open line out and leaves a done one; weekSpan is Monday to Sunday", () => {
  assert.equal(removePick("## Задачи\n- [ ] **G27.1.1** Шаг\n- [ ] **G27.1.10** Другой\n", "G27.1.1"), "## Задачи\n- [ ] **G27.1.10** Другой\n");
  assert.equal(removePick("- [x] **G27.1.1** Шаг\n", "G27.1.1"), "- [x] **G27.1.1** Шаг\n");
  assert.deepEqual(weekSpan("2026-11-08"), ["2026-11-02", "2026-11-08"]);
  assert.deepEqual(weekSpan("2027-01-01"), ["2026-12-28", "2027-01-03"]);
});

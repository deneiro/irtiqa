import assert from "node:assert/strict";
import { test } from "node:test";
import { currentRow, orderRows, parseOrder, togglePart, toggleStep } from "./order";
import { markOf } from "./life";
import { emptyDay, type Habit } from "./life";

const TEXT = `# Порядок дня

Пояснение — не шаг.

1. [[Фаджр]] — намаз
2. Завтрак
3. Задачи по работе · @фаджр
4. [[Арабский 15 минут]]
5. Остаток дел · @задачи
6. [[Иша]]`;

const habits = [{ title: "Фаджр", status: "active", freq: "daily" }, { title: "Иша", status: "active", freq: "daily" }] as unknown as Habit[];

test("the order reads habits, task groups and steps; prose is not a step", () => {
  assert.deepEqual(parseOrder(TEXT), [
    { kind: "habit", title: "Фаджр", label: "Фаджр", note: "намаз" },
    { kind: "step", label: "Завтрак" },
    { kind: "tasks", label: "Задачи по работе", period: "фаджр" },
    { kind: "habit", title: "Арабский 15 минут", label: "Арабский 15 минут", note: "" },
    { kind: "tasks", label: "Остаток дел", period: "rest" },
    { kind: "habit", title: "Иша", label: "Иша", note: "" },
  ]);
});

test("laid over a day: marks, tasks by part, the rest, steps in «Сделано», and the step to do now", () => {
  const d = { ...emptyDay("2030-01-05"), habitsDone: ["Фаджр"], done: ["Завтрак"], tasks: [{ done: true, text: "звонок · @фаджр" }, { done: false, text: "письмо · @фаджр" }, { done: false, text: "купить хлеб" }, { done: false, text: "читать · @зухр" }] };
  const rows = orderRows(parseOrder(TEXT), d, habits);
  assert.deepEqual(rows.map((r) => `${r.n} ${r.kind} ${r.state}`), [
    "1 habit done", "2 step done", "3 head open", "3.1 task done", "3.2 task open", "4 step open", "5 head open", "5.1 task open", "5.2 task open", "6 habit open",
  ]);
  assert.equal(rows[currentRow(rows)].n, "3.2");
  assert.deepEqual(toggleStep(toggleStep(d, "Обед"), "Завтрак").done, ["Обед"]);
});

test("a habit not due that day is left out and the steps are numbered as shown", () => {
  const friday = { title: "Жума", status: "active", freq: ["пт"] } as unknown as Habit;
  const rows = orderRows(parseOrder("1. [[Фаджр]]\n2. [[Жума]]\n3. Завтрак"), emptyDay("2030-01-07"), [...habits, friday]);
  assert.deepEqual(rows.map((r) => `${r.n} ${r.label}`), ["1 Фаджр", "2 Завтрак"]);
});

test("a habit on two lines is two parts; the habit is done only when both are", () => {
  const items = parseOrder("1. [[Зубы|Чистка зубов утром]]\n2. Завтрак\n3. [[Зубы|Чистка зубов вечером]]");
  const hs = [{ title: "Зубы", status: "active", freq: "daily" }] as unknown as Habit[];
  let d = emptyDay("2030-01-07");
  assert.deepEqual(orderRows(items, d, hs).map((r) => `${r.kind} ${r.label}`), ["part Чистка зубов утром", "step Завтрак", "part Чистка зубов вечером"]);
  d = togglePart(d, items, "Зубы", "Чистка зубов утром");
  assert.equal(markOf(d, "Зубы"), undefined);
  d = togglePart(d, items, "Зубы", "Чистка зубов вечером");
  assert.equal(markOf(d, "Зубы"), "done");
  d = togglePart(d, items, "Зубы", "Чистка зубов утром");
  assert.equal(markOf(d, "Зубы"), undefined);
  assert.deepEqual(d.done, ["Чистка зубов вечером"]);
  // marked in the survey: both parts show done; unticking one leaves the other
  const marked = { ...emptyDay("2030-01-07"), habitsDone: ["Зубы"] };
  assert.deepEqual(orderRows(items, marked, hs).filter((r) => r.kind === "part").map((r) => r.state), ["done", "done"]);
  const un = togglePart(marked, items, "Зубы", "Чистка зубов вечером");
  assert.equal(markOf(un, "Зубы"), undefined);
  assert.deepEqual(un.done, ["Чистка зубов утром"]);
});

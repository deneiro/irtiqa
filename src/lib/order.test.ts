import assert from "node:assert/strict";
import { test } from "node:test";
import { currentRow, orderRows, parseOrder, toggleStep } from "./order";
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

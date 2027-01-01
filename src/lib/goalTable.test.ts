import assert from "node:assert/strict";
import { test } from "node:test";
import { setTaskDone } from "./taskIds";
import { bestStreak, parseGoalTable, setActionText, setPillarTitle, takeForWeek, targetOf } from "./goalTable";
import { parseGoals } from "./goals";

const FILE = [
  "---", "type: goals", "period: year", "---", "# 2027", "", "## Цели", "",
  "- **Стабильно зарабатывать 1 000 000 ₸ в месяц** · мера: доход за месяц, 3 месяца подряд · → [[2031]]", "",
  "## Таблица 9×9", "", "Пояснение.", "",
  "### 1 Birge", "- [ ] **G27.1.1** Считать клиентов", "- [x] **G27.1.2** Написать лидам ✓ 2027-01-03", "",
  "### 2 Продажи", "- [ ] **G27.2.1** Пять сообщений", "",
  "## Прогресс", "", "### 1 Не опора", "- [ ] **G27.9.9** Не действие", "",
].join("\n");

test("the goal, its sum, the pillars and the actions; nothing outside the section", () => {
  const t = parseGoalTable("2027", FILE, new Set(["G27.2.1"]))!;
  assert.equal(t.goal, "Стабильно зарабатывать 1 000 000 ₸ в месяц");
  assert.equal(t.target, 1000000);
  assert.equal(t.streak, 3);
  const month = (sum?: number) => ({ key: "", sum, state: "past" as const });
  assert.equal(bestStreak([month(1000000), month(1200000), month(undefined), month(1000000)], 1000000), 2);
  assert.deepEqual(t.pillars.map((p) => [p.n, p.title, p.actions.length]), [[1, "Birge", 2], [2, "Продажи", 1]]);
  assert.deepEqual(t.pillars[0].actions[1], { id: "G27.1.2", text: "Написать лидам", done: true, doneOn: "2027-01-03" });
  assert.equal(t.pillars[1].actions[0].done, true); // ticked in a week or a day
  assert.equal(targetOf("Выучить Коран"), undefined);
  assert.equal(parseGoalTable("2026", "## Цели\n\n- цель\n"), undefined);
});

test("rewording keeps the box, the ID and the day; an empty wording changes nothing", () => {
  const a = setActionText(FILE, "G27.1.2", "  Дожать\n лидов ");
  assert.ok(a.includes("- [x] **G27.1.2** Дожать лидов ✓ 2027-01-03\n"));
  assert.equal(setActionText(FILE, "G27.1.1", "  "), FILE);
  const p = setPillarTitle(FILE, 1, "Тариф");
  assert.ok(p.includes("### 1 Тариф") && p.includes("### 1 Не опора"));
});

test("an action goes to the week once and is ticked there by the bank's own rule", () => {
  const act = parseGoalTable("2027", FILE)!.pillars[0].actions[0];
  const w = takeForWeek(undefined, "2027-W01", ["2027-01-04", "2027-01-10"], act, "2027");
  assert.ok(w.includes("- [ ] **G27.1.1** Считать клиентов — [[2027]]"));
  assert.equal(takeForWeek(w, "2027-W01", ["2027-01-04", "2027-01-10"], act, "2027"), w);
  assert.equal(parseGoals("2027-W01", setTaskDone(w, "G27.1.1", true, "2027-01-05")).tasks.filter((t) => t.done).length, 1);
  assert.ok(setTaskDone(FILE, "G27.1.1", true, "2027-01-05").includes("- [x] **G27.1.1** Считать клиентов ✓ 2027-01-05"));
});

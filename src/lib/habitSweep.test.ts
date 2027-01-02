import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays } from "./dates";
import { idleDays, toArchive, withStatus } from "./habitSweep";
import { emptyDay, parseHabit, serializeHabit, withMark, type Day, type Habit } from "./life";

const habit = (title: string, more: Partial<Habit> = {}): Habit => ({ rel: `life/habits/${title}.md`, title, theme: undefined, kind: "good", freq: "daily", status: "active", created: "2030-01-01", source: undefined, body: "", ...more });
/** Thirty marked days of January: А kept on the 1st–15th only, Б every day. */
const days = new Map<string, Day>(Array.from({ length: 30 }, (_, i) => {
  const date = addDays("2030-01-01", i);
  return [date, withMark(withMark(emptyDay(date), "А", i < 15 ? "done" : "failed"), "Б", "done")];
}));

test("a good habit goes on the fifteenth day without it; a prayer, a vow and a kept habit stay", () => {
  const all = [habit("А"), habit("Б"), habit("А", { kind: "prayer" }), habit("А", { kind: "bad" })];
  assert.equal(idleDays(all[0], days, "2030-01-29"), 14);
  assert.deepEqual(toArchive(all, days, "2030-01-29"), []);
  assert.deepEqual(toArchive(all, days, "2030-01-30"), [all[0]]);
});

test("never kept: counted from its first day; taken back: from that day", () => {
  assert.equal(toArchive([habit("В")], days, "2030-01-30").length, 1);
  assert.equal(toArchive([habit("В", { created: "2030-01-20" })], days, "2030-01-30").length, 0);
  assert.equal(toArchive([habit("А", { resumed: "2030-01-28" })], days, "2030-01-30").length, 0);
});

test("weeks with no marks at all archive nothing", () => {
  assert.deepEqual(toArchive([habit("А"), habit("Б")], days, "2030-02-20"), []);
});

test("the archive day and the day it came back survive the file", () => {
  const a = withStatus(habit("А"), "archived", "2030-01-30");
  const read = parseHabit({ rel: a.rel, mtime: 0, content: serializeHabit(a) });
  assert.deepEqual([read.status, read.archivedOn], ["archived", "2030-01-30"]);
  const back = withStatus(read, "active", "2030-02-02");
  const again = parseHabit({ rel: a.rel, mtime: 0, content: serializeHabit(back) });
  assert.deepEqual([again.status, again.archivedOn, again.resumed], ["active", undefined, "2030-02-02"]);
});

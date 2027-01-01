/**
 * A task line that carries an ID: `- [ ] **G27.1.1** текст`. The goal table gives the IDs (lib/goalTable.ts); the week
 * and day files carry the line, and a tick in any of them counts. Old week lines still hold IDs of the task bank
 * (`**F01.1.1**`), retired on 2027-01-01 — they read the same way.
 */

const DONE_MARK = /\s*✓\s*(\d{4}-\d{2}-\d{2})\s*$/;

/**
 * IDs ticked outside the bank: a week or day `## Задачи` line `- [x] **ID** …`.
 * The week picks tasks from the bank by ID, so a tick there counts here.
 */
export function tickedIds(files: Iterable<string>): Set<string> {
  const out = new Set<string>();
  for (const c of files) for (const m of c.matchAll(/^\s*-\s+\[[xX]\]\s+\*\*([A-Z]\d{2}(?:\.\d+)*)\*\*/gm)) out.add(m[1]);
  return out;
}

/** `**G27.1.1** Узнать — [[2027]]` → the ID and the rest. */
export function taskId(text: string): { id: string | undefined; rest: string } {
  const m = text.match(/^\*\*([A-Z]\d{2}(?:\.\d+)*)\*\*\s*(.*)$/);
  return m ? { id: m[1], rest: m[2] } : { id: undefined, rest: text };
}

/**
 * Every line of `id` set done (`[x] … ✓ date`) or open (`[ ] …`, the mark taken off), in a goals
 * file; a `[>]` line and the lines of other IDs stay as they were. Content without such a line comes back unchanged.
 */
export function setTaskDone(content: string, id: string, done: boolean, date: string): string {
  const esc = id.replace(/\./g, "\\.");
  const re = new RegExp(`^(\\s*-\\s+)\\[([ xX])\\](\\s+\\*\\*${esc}\\*\\*[^\\n]*?)\\s*$`, "gm");
  return content.replace(re, (all, pre: string, mark: string, rest: string) => {
    if ((mark !== " ") === done) return all;
    const text = rest.replace(DONE_MARK, "");
    return done ? `${pre}[x]${text} ✓ ${date}` : `${pre}[ ]${text}`;
  });
}

/**
 * `- [ ] **ID** …` → `- [x] **ID** … ✓ date` wherever the line is: a year file or a week file. Idempotent;
 * content without an open line of that ID comes back as it was.
 */
export function tickTask(content: string, id: string, date: string): string {
  const esc = id.replace(/\./g, "\\.");
  return content.replace(new RegExp(`^(\\s*-\\s+)\\[ \\](\\s+\\*\\*${esc}\\*\\*.*?)\\s*$`, "m"), `$1[x]$2 ✓ ${date}`);
}

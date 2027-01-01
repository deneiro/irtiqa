import { useMemo } from "react";
import { loadBank, type BankFile } from "./bank";
import type { Life } from "./life";

/** The day files' task lines, so a bank task ticked in a day counts. */
export function dayTaskLines(life: Life): string[] {
  const out: string[] = [];
  for (const d of life.days.values()) for (const t of d.tasks) if (t.done) out.push(`- [x] ${t.text}`);
  return out;
}

/** The old task bank: no screen shows it since 2027-01-01, but old week lines and the theme columns still read it. */
export function useBank(life: Life): BankFile[] {
  return useMemo(() => loadBank(life.goals, dayTaskLines(life)), [life]);
}

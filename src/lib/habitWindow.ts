/** Which habit is open in the window (components/HabitWindow.tsx). It is one for the whole app, so any screen opens it with `openHabit`. */
import { useSyncExternalStore } from "react";

/** `titles`: the habits to look through — one, or those a cell of the goal table stands for. `cell`: that cell, so it can be edited from here. */
export interface OpenHabit { titles: string[]; at: string; cell?: string }

let open: OpenHabit | undefined;
const subs = new Set<() => void>();
const set = (v: OpenHabit | undefined) => { open = v; subs.forEach((f) => f()); };

export function openHabit(titles: string | string[], cell?: string): void {
  const list = Array.isArray(titles) ? titles : [titles];
  if (list.length) set({ titles: list, at: list[0], cell });
}
export const pickHabit = (title: string) => { if (open) set({ ...open, at: title }); };
export const closeHabit = () => set(undefined);
export const useOpenHabit = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => open);

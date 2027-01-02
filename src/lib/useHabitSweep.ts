import { useEffect } from "react";
import { useStore } from "../store";
import { toArchive, withStatus } from "./habitSweep";
import { serializeHabit } from "./life";
import { useDayToday } from "./useDayToday";

let sweptFor: string | undefined;

/** Once a day per run of the app: the habits not kept for more than 14 days go to the archive. «Привычки» names them. */
export function useHabitSweep(): void {
  const { life, saveText } = useStore();
  const today = useDayToday();
  useEffect(() => {
    if (!life || sweptFor === today) return;
    sweptFor = today;
    const gone = toArchive(life.habits, life.days, today);
    void (async () => {
      for (const h of gone) await saveText(h.rel, serializeHabit(withStatus(h, "archived", today)));
    })().catch(() => { sweptFor = undefined; }); // tried again on the next read of the vault
  }, [life, today, saveText]);
}

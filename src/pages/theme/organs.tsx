import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { plural } from "../../lib/dates";
import { habitRows } from "../../lib/dashboard";
import { SWEEP_DAYS, SWEEP_WARN, idleDays } from "../../lib/habitSweep";
import { openHabit } from "../../lib/habitWindow";
import { FlameIcon } from "../../components/GameBits";
import { LATE_MEAL_HOUR, streak, type Life } from "../../lib/life";
import { findSection, phraseOf, sectionGroups, sectionTable, type SectionKey, type ThemeView } from "../../lib/overview";
import { SKILL_STATUS } from "../../lib/skills";
import { nutritionGlance, sportGames } from "../../lib/themeOrgans";
import { shortDate } from "../../lib/themeNumbers";
import type { Page, Vault } from "../../lib/types";
import { MedicalOrgan } from "./BodyMap";
import { FocusOrgan } from "./Focus";
import { CircleOrgan, EventsOrgan, FinanceOrgan, HorizonOrgan, TalksOrgan, WishesOrgan } from "./organs2";
import { Inline, Organ, OrganEmpty, partUrl } from "./parts";
import { nextStrength, planOf, programWeek, setsNow, useTraining } from "../../lib/trainingMap";

/** What every organ gets: the theme, the data, and the `sections:` string it was named by. */
export interface OrganProps { name: string; theme: string; life: Life; vault: Vault; today: string; root: string; overview: Page | undefined; view: ThemeView }
export type OrganComponent = (p: OrganProps) => ReactNode;

/** How many card titles the compact organ shows; the rest is behind «все →». */
const HEADING_TITLES = 6;

/**
 * A `sections:` string that is not a key: the overview's own `## <name>` — a table as a table, a list as the titles
 * of its first cards (`sectionGroups`); «все →» opens the section's full screen of cards, not the overview file.
 */
function HeadingSection(p: OrganProps) {
  const sec = findSection(p.view.sections, p.name);
  const more = partUrl(p.theme, p.name);
  if (!sec || !sec.md.trim()) return <OrganEmpty title={p.name} more={more} />;
  const table = sectionTable(sec.md);
  const groups = sectionGroups(sec.md);
  const cards = groups.flatMap((g) => g.cards);
  const cellOf = (text: string) => { const c = phraseOf(text); return <><Inline md={c.md} />{c.note && <em>{c.note}</em>}</>; };
  if (table) {
    return (
      <Organ title={p.name} more={more} wide>
        <div className="g-tbl" style={{ ["--cols" as string]: Math.max(1, table.head.length - 1) }}>
          <div className="hd">{table.head.map((h, i) => <span key={i}>{i ? h : ""}</span>)}</div>
          {table.rows.map((row, i) => (
            <div key={i}>
              {table.head.map((h, j) => j === 0
                ? <b key={j}>{row[0] ? <Inline md={row[0]} /> : ""}</b>
                : <span key={j} className={row[j] ? "" : "none"} data-h={h}>{row[j] ? cellOf(row[j]) : "—"}</span>)}
            </div>
          ))}
        </div>
      </Organ>
    );
  }
  const note = groups.flatMap((g) => g.notes)[0];
  if (!cards.length) return <Organ title={p.name} more={more}>{note ? <p className="g-lead clamp"><Inline md={note} /></p> : null}</Organ>;
  const shown = cards.slice(0, HEADING_TITLES);
  return (
    <Organ title={p.name} right={`${cards.length} ${plural(cards.length, "пункт", "пункта", "пунктов")}`} more={more}>
      <div className="g-vals">{shown.map((c, i) => <div key={i} className={c.struck ? "x" : ""}><i>{i + 1}</i><b><Inline md={c.title} /></b></div>)}</div>
      {cards.length > shown.length && <p className="g-cap">ещё {cards.length - shown.length}</p>}
    </Organ>
  );
}

/** `skills`: every skill by its status — name · level 0–5 · status, Eldar's own marks in `life/skills`. */
function SkillsOrgan(p: OrganProps) {
  const more = partUrl(p.theme, "skills");
  if (!p.life.skills.length) return <OrganEmpty title="Навыки" more={more} />;
  return (
    <Organ title="Навыки" right="уровень 0–5 и статус — твои отметки" more={more} wide>
      <div className="g-skills">
        {SKILL_STATUS.map((st) => {
          const list = p.life.skills.filter((x) => x.status === st.key);
          if (!list.length) return null;
          return (
            <div key={st.key} className={st.key}>
              <span>{st.label} · {list.length}</span>
              <div>
                {list.map((x) => (
                  <div key={x.rel} className="sk">
                    <b>{x.title}</b>
                    {st.key !== "gap" && <span className="lv" aria-label={`уровень ${x.level} из 5`}>{[1, 2, 3, 4, 5].map((k) => <i key={k} className={k <= x.level ? "on" : ""} />)}</span>}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </Organ>
  );
}

/** Archived habits named on the theme page, the latest first; the rest are on «Привычки». */
const ARCHIVE_SHOWN = 10;

/**
 * `habits` (2027-01-02): every habit he keeps beside his values and skills — what he builds, what he holds out against,
 * the prayers — and those that went to the archive. A name opens its window.
 */
function HabitsOrgan(p: OrganProps) {
  const hs = habitRows(p.life), { days } = p.life;
  const old = p.life.habits.filter((h) => h.status === "archived").sort((a, b) => (b.archivedOn ?? "").localeCompare(a.archivedOn ?? "") || a.title.localeCompare(b.title, "ru"));
  const groups = [
    { key: "growing", label: "полезные", list: hs.filter((h) => h.kind === "good") },
    { key: "keeping", label: "держусь", list: hs.filter((h) => h.kind === "bad") },
    { key: "wanted", label: "намаз", list: hs.filter((h) => h.kind === "prayer") },
    { key: "old", label: "архив", list: old },
  ].filter((g) => g.list.length);
  return (
    <Organ title="Привычки" right={`${hs.length} ведёшь · ${old.length} в архиве`} more="/habits" wide>
      <div className="g-skills">
        {groups.map((g) => (
          <div key={g.key} className={g.key}>
            <span>{g.label} · {g.list.length}</span>
            <div>
              {(g.key === "old" ? g.list.slice(0, ARCHIVE_SHOWN) : g.list).map((h) => {
                const idle = idleDays(h, days, p.today) ?? 0, run = g.key === "old" ? 0 : streak(h, days, p.today);
                return (
                  <button key={h.rel} type="button" className="sk hb" title="История" onClick={() => openHabit(h.title)}>
                    <b>{h.title}</b>
                    {run > 0 && <em><FlameIcon />{run}</em>}
                    {idle >= SWEEP_WARN && <small>{idle} {plural(idle, "день", "дня", "дней")} не делал</small>}
                  </button>
                );
              })}
              {g.key === "old" && g.list.length > ARCHIVE_SHOWN && <Link className="g-more" to="/habits">ещё {g.list.length - ARCHIVE_SHOWN} →</Link>}
            </div>
          </div>
        ))}
      </div>
      <p className="g-cap">Полезная привычка, которую не делал больше {SWEEP_DAYS} дней, сама уходит в архив. Намазы и «держусь» остаются.</p>
    </Organ>
  );
}

const MON = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

/** `sport`: what he played in 60 days — a day strip and the list: date · what · time · with whom. */
function SportOrgan(p: OrganProps) {
  const g = sportGames(p.life, p.theme, p.today);
  const more = partUrl(p.theme, "sport");
  if (!g.games.length) return <OrganEmpty title="Спорт" more={more} />;
  return (
    <Organ title="Спорт" right={`что играл · 60 дней · ${g.games.length}`} more={more}>
      <div className="g-strip60" role="img" aria-label={`60 дней: ${g.games.length}`}>
        {g.days.map((d) => <i key={d.date} className={d.on ? "on" : ""} title={shortDate(d.date)} />)}
      </div>
      <div className="g-strip-ax">
        {g.days.map((d, i) => (i === 0 || d.date.endsWith("-01")) && <span key={d.date} style={{ left: `${(i / g.days.length) * 100}%` }}>{i === 0 ? shortDate(d.date) : MON[Number(d.date.slice(5, 7)) - 1]}</span>)}
      </div>
      <ul className="g-dated">
        {g.games.map((x, i) => (
          <li key={i}><span>{shortDate(x.date)}</span><div><b>{x.title}</b><small>{[x.from && (x.to ? `${x.from}–${x.to}` : x.from), x.people.length ? `с ${x.people.join(", ")}` : ""].filter(Boolean).join(", ") || "—"}</small></div></li>
        ))}
      </ul>
    </Organ>
  );
}

/** `training`: today's line of the week — a strength day with its exercises, or the row's words and the next strength day. */
function TrainingOrgan(p: OrganProps) {
  const { data } = useTraining(p.root);
  const more = partUrl(p.theme, "training");
  if (!data) return <OrganEmpty title="Тренировки" more={more} />;
  const P = data.PROGRAM, pl = planOf(P, p.today), wk = programWeek(P, p.today), next = nextStrength(P, p.today);
  const ex = new Map(data.EX.map((e) => [e.id, e.name]));
  return (
    <Organ title="Тренировки" right={wk ? `неделя ${wk}` : undefined} more={more}>
      <div className="g-today-line"><em>сегодня</em><b>{pl.day ? pl.day.name : pl.text || "—"}</b></div>
      {pl.day && <div className="g-exchips">{pl.day.items.map(([id, sets, reps]) => <span key={id}>{ex.get(id) ?? id}<small>{setsNow(sets, wk)}×{reps.split(" · ")[0]}</small></span>)}</div>}
      {!pl.day && next && <p className="g-cap">Следующая силовая: {next.wd} — {next.day.name}.</p>}
      {P.ladders?.[0] && <p className="g-cap"><b>{P.ladders[0].name}:</b> {P.ladders[0].steps[0]}</p>}
    </Organ>
  );
}

/** `nutrition`: late meals in 14 days, days in a row without one, the last record. No record in the 14 days: the first two are «—», not 0. */
function NutritionOrgan(p: OrganProps) {
  const n = nutritionGlance(p.life, p.today);
  const plan = useTraining(p.root).data?.NUTRITION;
  const more = partUrl(p.theme, "nutrition");
  const target = (k: string) => plan?.targets.find((t) => t.k === k)?.v;
  const planLine = plan && [target("Калории") && `${target("Калории")} ккал`, target("Белок") && `белок ${target("Белок")}`, target("Жир") && `жир ${target("Жир")}`, `${plan.meals.length} приёма`].filter(Boolean).join(" · ");
  if (!n.days && !n.last) return plan ? <Organ title="Питание" more={more}><p className="g-cap"><b>План на день:</b> {planLine}</p></Organ> : <OrganEmpty title="Питание" more={more} />;
  return (
    <Organ title="Питание" right="14 дней" more={more}>
      <div className="g-minis">
        <div className={n.days && n.late ? "bad" : ""}><b>{n.days ? n.late : "—"}</b><span>раз после {LATE_MEAL_HOUR}:00</span></div>
        <div className={n.days && n.clean ? "good" : ""}><b>{n.days ? n.clean : "—"}</b><span>дней подряд без поздней еды</span></div>
        <div><b>{n.days || "—"}</b><span>дней с записями еды</span></div>
      </div>
      {planLine && <p className="g-cap"><b>План на день:</b> {planLine}</p>}
      <p className="g-cap"><b>Последняя запись:</b> {n.last ? `${shortDate(n.last.date)} — ${n.last.meals.map((m) => (m.time ? `${m.what} в ${m.time}` : m.what)).join(", ")}` : "—"}</p>
    </Organ>
  );
}

/** Key → its organ (spec v4 «Ключи `sections:`»). A key without one is a button in «Страницы». */
export const ORGANS: Partial<Record<SectionKey, OrganComponent>> = {
  focus: FocusOrgan,
  skills: SkillsOrgan,
  habits: HabitsOrgan,
  medical: MedicalOrgan,
  sport: SportOrgan,
  training: TrainingOrgan,
  nutrition: NutritionOrgan,
  circle: CircleOrgan,
  talks: TalksOrgan,
  horizon: HorizonOrgan,
  finance: FinanceOrgan,
  events: EventsOrgan,
  wishes: WishesOrgan,
};

/** The organ of a `sections:` string that is not a key: the overview's own `## <name>` section. */
export const HEADING: OrganComponent | undefined = HeadingSection;

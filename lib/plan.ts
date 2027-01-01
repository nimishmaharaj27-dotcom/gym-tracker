import type { State, Template, TemplateItem } from "./types";
import { addDays, dayNum, gymDays, today, weekStart } from "./stats";

/** Rough session length: ~45 s per set, rest after each set (or after each superset round), ~1 min to move between stations. */
export function estimateMinutes(items: { sets: { kind: string }[]; superset?: number }[], restSec = 120) {
  let sec = 0;
  const seen = new Set<number>();
  for (const it of items) {
    const warm = it.sets.filter((s) => s.kind === "W").length;
    const work = it.sets.length - warm;
    sec += warm * (45 + 60) + work * 45;
    if (it.superset === undefined) { sec += work * restSec + 60; continue; }
    if (seen.has(it.superset)) continue; // rest once per round for the pair
    seen.add(it.superset);
    const rounds = Math.max(...items.filter((x) => x.superset === it.superset).map((x) => x.sets.filter((s) => s.kind !== "W").length));
    sec += rounds * restSec + 60;
  }
  return Math.max(5, Math.round(sec / 60));
}

/** Nippard: 1-4 sets/wk ≈ 64% of max growth, 5-9 ≈ 84%, 10+ ≈ max. */
export function tier(sets: number) {
  if (sets < 0.5) return { key: "none", label: "No sets yet", pct: 0, color: "#5a5a60" } as const;
  if (sets < 4.5) return { key: "min", label: "≈64% of max", pct: 64, color: "#f0b429" } as const;
  if (sets < 9.5) return { key: "good", label: "≈84% of max", pct: 84, color: "#3ddc84" } as const;
  return { key: "max", label: "≈max growth", pct: 100, color: "#2f9bff" } as const;
}

export const EASY_DAYS = 14;

/**
 * Easy start: for the first 2 weeks after a user first does any easy-start template,
 * each exercise gets 1 hard set (warm-ups kept). From week 3 it's the full template.
 */
export function easyStartInfo(state: State, userId: number, t: Pick<Template, "name" | "options"> | null) {
  if (!t?.options?.easyStart) return null;
  const easyNames = new Set(state.templates.filter((x) => x.user_id === userId && x.options?.easyStart).map((x) => x.name));
  const first = state.workouts.filter((w) => w.user_id === userId && easyNames.has(w.name)).map((w) => w.day).sort()[0];
  const start = first ?? today();
  const day = dayNum(today()) - dayNum(start); // 0-based day of the programme
  if (day >= EASY_DAYS) return { active: false, week: Math.floor(day / 7) + 1, fullFrom: addDays(start, EASY_DAYS) };
  return { active: true, week: Math.floor(day / 7) + 1, fullFrom: addDays(start, EASY_DAYS) };
}

/** Apply easy start to a template's items: keep warm-ups, keep only the first working set. */
export function easyItems(items: TemplateItem[]): TemplateItem[] {
  return items.map((it) => {
    const warm = it.sets.filter((s) => s.kind === "W");
    const firstWork = it.sets.find((s) => s.kind !== "W");
    return { ...it, sets: firstWork ? [...warm, firstWork] : it.sets };
  });
}

/** Sessions this week (Mon to Sun) vs the user's weekly goal. */
export function weekProgress(state: State, userId: number) {
  const u = state.users.find((x) => x.id === userId);
  const goal = u?.weekly_goal ?? 3;
  const ws = weekStart(today());
  const done = gymDays(state, userId).filter((d) => d >= ws && d <= addDays(ws, 6)).length;
  return { done, goal, hit: done >= goal };
}

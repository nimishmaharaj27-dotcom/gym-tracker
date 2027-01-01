/**
 * Muscle model: recovery "heat" and long-term "growth" per muscle.
 *
 * Research the numbers are based on:
 * - Muscle protein synthesis roughly doubles ~24 h after heavy training and is almost back to
 *   baseline by ~36 h (MacDougall et al. 1995). → heat decays with a ~26 h time constant
 *   (≈25% left at 36 h) and a "growth window" is open for 36 h after a session.
 * - ~10 hard sets per muscle per week is a general minimum for maximising hypertrophy, with
 *   more volume giving more growth up to a point (Schoenfeld et al. 2017 dose-response).
 *   Jeff Nippard's summary: 1-4 sets/week ≈ 64% of max gains, 5-9 ≈ 84%, 10+ ≈ max.
 *   → weekly dose curve fitted to those tiers, little extra past ~20.
 * - Training a muscle at least twice a week beats once a week (Schoenfeld et al. 2016).
 *   → consistency rewards 2+ sessions per muscle per week.
 * - 1 to 3 weeks off causes little measurable muscle loss, and retraining after a break restores
 *   size quickly ("muscle memory") (Ogasawara et al. 2011/2013; Psilander et al. 2019; 2024 RCT).
 *   → missed weeks stop growth straight away (no stimulus, no gains) and drop consistency,
 *     but size only starts to fall after a 21-day grace period, and regaining lost size is 2× faster.
 */
import type { Exercise, State } from "./types";
import { dayNum, today } from "./stats";

export const MUSCLES = [
  "chest", "frontDelts", "sideDelts", "rearDelts", "biceps", "triceps", "forearms", "abs", "obliques",
  "traps", "lats", "upperBack", "lowerBack", "glutes", "abductors", "adductors", "quads", "hamstrings", "calves",
] as const;
export type Muscle = (typeof MUSCLES)[number];

export const MUSCLE_LABEL: Record<Muscle, string> = {
  chest: "Chest", frontDelts: "Front delts", sideDelts: "Side delts", rearDelts: "Rear delts", biceps: "Biceps",
  triceps: "Triceps", forearms: "Forearms", abs: "Abs", obliques: "Obliques", traps: "Traps", lats: "Lats",
  upperBack: "Upper back", lowerBack: "Lower back", glutes: "Glutes", abductors: "Abductors", adductors: "Adductors",
  quads: "Quads", hamstrings: "Hamstrings", calves: "Calves",
};

type Map = { p: Muscle[]; s?: Muscle[] };
// Ordered: first match wins. p = primary (1 set), s = secondary (0.5 set).
const RULES: [RegExp, Map][] = [
  [/lat pulldown.*(underhand|close|reverse)|chin.?up/i, { p: ["lats", "biceps"], s: ["upperBack", "rearDelts", "forearms"] }],
  [/pulldown|pull.?up/i, { p: ["lats"], s: ["biceps", "upperBack", "rearDelts", "forearms"] }],
  [/row/i, { p: ["upperBack", "lats"], s: ["rearDelts", "biceps", "traps", "forearms"] }],
  [/face pull|rear delt|reverse fly/i, { p: ["rearDelts"], s: ["upperBack", "traps"] }],
  [/hammer curl/i, { p: ["biceps", "forearms"] }],
  [/curl/i, { p: ["biceps"], s: ["forearms"] }],
  [/romanian|rdl|stiff/i, { p: ["hamstrings", "glutes"], s: ["lowerBack", "adductors"] }],
  [/deadlift/i, { p: ["hamstrings", "glutes", "lowerBack"], s: ["traps", "lats", "quads", "forearms", "upperBack"] }],
  [/leg curl|hamstring/i, { p: ["hamstrings"], s: ["calves"] }],
  [/leg extension/i, { p: ["quads"] }],
  [/squat|leg press|hack/i, { p: ["quads", "glutes"], s: ["adductors", "hamstrings", "lowerBack"] }],
  [/lunge|split squat|step.?up/i, { p: ["quads", "glutes"], s: ["adductors", "hamstrings"] }],
  [/hip thrust|glute bridge|kickback/i, { p: ["glutes"], s: ["hamstrings"] }],
  [/adductor/i, { p: ["adductors"] }],
  [/abductor/i, { p: ["abductors"], s: ["glutes"] }],
  [/calf/i, { p: ["calves"] }],
  [/incline.*(bench|press)|(bench|press).*incline/i, { p: ["chest", "frontDelts"], s: ["triceps"] }],
  [/bench|chest press|push.?up|dip/i, { p: ["chest"], s: ["triceps", "frontDelts"] }],
  [/fly|crossover|pec deck/i, { p: ["chest"], s: ["frontDelts"] }],
  [/lateral raise|upright row/i, { p: ["sideDelts"], s: ["traps"] }],
  [/front raise/i, { p: ["frontDelts"] }],
  [/shoulder press|overhead press|military|arnold/i, { p: ["frontDelts"], s: ["sideDelts", "triceps"] }],
  [/shrug/i, { p: ["traps"] }],
  [/tricep|pushdown|skull|close.?grip bench/i, { p: ["triceps"] }],
  [/crunch|sit.?up|leg raise|plank|ab /i, { p: ["abs"], s: ["obliques"] }],
  [/twist|oblique|side bend|woodchop/i, { p: ["obliques"], s: ["abs"] }],
  [/back extension|hyperextension|good morning/i, { p: ["lowerBack"], s: ["glutes", "hamstrings"] }],
];
const BY_GROUP: Record<string, Map> = {
  Chest: { p: ["chest"], s: ["triceps", "frontDelts"] }, Back: { p: ["lats", "upperBack"], s: ["biceps"] },
  Shoulders: { p: ["sideDelts", "frontDelts"] }, Arms: { p: ["biceps", "triceps"] }, Legs: { p: ["quads", "hamstrings", "glutes"] },
  Core: { p: ["abs"], s: ["obliques"] },
};

export function musclesFor(ex: Exercise): { muscle: Muscle; w: number }[] {
  const m = RULES.find(([re]) => re.test(ex.name))?.[1] ?? BY_GROUP[ex.muscle];
  if (!m) return [];
  return [...m.p.map((muscle) => ({ muscle, w: 1 })), ...(m.s ?? []).map((muscle) => ({ muscle, w: 0.5 }))];
}

// ---- model constants (see header) ----
const HEAT_TAU_H = 26;          // hours; ≈25% heat left at 36 h
const WINDOW_H = 36;            // growth window after a session
const WEEKLY_TARGET = 5;        // sets per muscle per week for consistency: the start of Nippard's ≈84% tier
const SESSION_SOFT_CAP = 8;     // sets per muscle in one session before returns fade
const K = 0.002;                // per day; calibrated so ~10 sets/wk for a year ≈ 50% of potential
const GRACE_DAYS = 21;          // no size loss within 3 weeks off
const DECAY_HALF_LIFE = 90;     // days, after the grace period
const MEMORY_BOOST = 2;         // regaining previously built size is faster

export type MuscleState = {
  muscle: Muscle;
  heat: number;            // 0..1 recovery heat right now
  growth: number;          // 0..1 developed size relative to potential
  peak: number;
  consistency: number;     // 0..1 over the last 4 weeks
  setsThisWeek: number;    // effective sets in the last 7 days
  sessionsThisWeek: number;
  lastTrained: string | null; // ISO timestamp
  hoursSince: number | null;
  hoursToFresh: number;
  status: "fresh" | "window" | "recovering" | "growing" | "paused" | "detraining" | "untrained";
  trend: number;           // growth change over the last 14 days
};

type Hit = { t: number; day: number; sets: number };

/** Effective sets per muscle per session, with diminishing returns past the soft cap. */
function sessionHits(state: State, userId: number, asOf: number) {
  const exById = new Map(state.exercises.map((e) => [e.id, e]));
  const hits = new Map<Muscle, Hit[]>(MUSCLES.map((m) => [m, []]));
  for (const w of state.workouts) {
    if (w.user_id !== userId) continue;
    const t = new Date(w.started_at).getTime();
    const day = dayNum(w.day);
    if (day > asOf) continue;
    const per = new Map<Muscle, number>();
    for (const s of w.sets) {
      if (s.kind === "W" || s.reps <= 0) continue;
      const ex = exById.get(s.exercise_id);
      if (!ex) continue;
      for (const { muscle, w: wt } of musclesFor(ex)) per.set(muscle, (per.get(muscle) ?? 0) + wt);
    }
    for (const [m, raw] of per) {
      const sets = raw <= SESSION_SOFT_CAP ? raw : SESSION_SOFT_CAP + (raw - SESSION_SOFT_CAP) * 0.25;
      hits.get(m)!.push({ t, day, sets });
    }
  }
  for (const list of hits.values()) list.sort((a, b) => a.t - b.t);
  return hits;
}

/**
 * Fraction of the maximum weekly growth stimulus for W hard sets per week.
 * Fitted to Nippard's summary of the volume research: 1-4 sets ≈ 64%, 5-9 ≈ 84%, ~12 ≈ 100%,
 * with only a little extra up to 20 sets.
 */
export function weeklyDose(w: number) {
  if (w <= 0) return 0;
  if (w <= 12) return Math.pow(w / 12, 0.284);
  return 1 + 0.08 * (Math.min(w, 20) - 12) / 8;
}

export function muscleModel(state: State, userId: number, opts: { asOfDay?: string; now?: number } = {}): MuscleState[] {
  const asOfDay = opts.asOfDay ?? today();
  const asOf = dayNum(asOfDay);
  const isToday = asOfDay === today();
  const now = isToday ? (opts.now ?? Date.now()) : (asOf + 1) * 86400000 - 1; // end of that day
  const hits = sessionHits(state, userId, asOf);

  return MUSCLES.map((muscle) => {
    const list = hits.get(muscle)!;
    // ---- growth: simulate day by day so gaps really matter ----
    let g = 0, peak = 0, g14 = 0;
    if (list.length) {
      let i = 0;
      const start = list[0].day;
      for (let d = start; d <= asOf; d++) {
        while (i < list.length && list[i].day <= d) i++;
        // Each day earns growth from the hard sets done in the last 7 days (the weekly dose).
        let w = 0;
        for (let j = i - 1; j >= 0 && list[j].day > d - 7; j--) w += list[j].sets;
        if (w > 0) {
          const boost = g < peak * 0.98 ? MEMORY_BOOST : 1;
          g += K * weeklyDose(w) * (1 - g) * boost;
          peak = Math.max(peak, g);
        }
        const last = i > 0 ? list[i - 1].day : start;
        if (d - last > GRACE_DAYS) g *= Math.pow(0.5, 1 / DECAY_HALF_LIFE);
        if (d === asOf - 14) g14 = g;
      }
      if (asOf - start < 14) g14 = 0;
    }

    // ---- heat: exponential decay of recent sets ----
    const decayed = list.reduce((a, h) => (h.t <= now ? a + h.sets * Math.exp(-(now - h.t) / 3600000 / HEAT_TAU_H) : a), 0);
    const heat = 1 - Math.exp(-decayed / 4);
    const hoursToFresh = decayed > 0.6 ? Math.max(0, HEAT_TAU_H * Math.log(decayed / 0.6)) : 0;

    // ---- consistency: last 4 weeks, each week scored on volume (5+ sets) and frequency (2x) ----
    let cons = 0;
    for (let wk = 0; wk < 4; wk++) {
      const hi = asOf - wk * 7, lo = hi - 6;
      const inWk = list.filter((h) => h.day >= lo && h.day <= hi);
      const sets = inWk.reduce((a, h) => a + h.sets, 0);
      const sessions = new Set(inWk.map((h) => h.day)).size;
      cons += Math.min(1, sets / WEEKLY_TARGET) * (0.6 + 0.4 * Math.min(1, sessions / 2));
    }
    cons /= 4;

    const wk = list.filter((h) => h.day > asOf - 7 && h.day <= asOf);
    const last = list.filter((h) => h.t <= now).slice(-1)[0];
    const hoursSince = last ? (now - last.t) / 3600000 : null;
    const daysSince = last ? asOf - last.day : null;
    let status: MuscleState["status"] = "untrained";
    if (last) {
      if (hoursSince! < WINDOW_H) status = heat > 0.55 ? "recovering" : "window";
      else if (daysSince! < 7) status = heat > 0.4 ? "recovering" : "growing";
      else if (daysSince! <= GRACE_DAYS) status = "paused";
      else status = "detraining";
    }
    if (status === "growing" && heat < 0.15 && hoursSince! > 48) status = "fresh";
    return {
      muscle, heat, growth: g, peak, consistency: cons,
      setsThisWeek: wk.reduce((a, h) => a + h.sets, 0), sessionsThisWeek: new Set(wk.map((h) => h.day)).size,
      lastTrained: last ? new Date(last.t).toISOString() : null, hoursSince, hoursToFresh, status, trend: g - g14,
    };
  });
}

export const STATUS_TEXT: Record<MuscleState["status"], string> = {
  untrained: "Not trained yet",
  window: "Growth window open (protein synthesis elevated for ~36 h)",
  recovering: "Recovering",
  growing: "Growing: trained this week",
  fresh: "Recovered and ready",
  paused: "Gains on hold: no stimulus this week (no size loss yet)",
  detraining: "Detraining: 3+ weeks since trained, slowly losing size",
};

export const WEEKLY_SET_TARGET = WEEKLY_TARGET;

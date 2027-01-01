import type { Exercise, ExSetting, Kind, State, Workout, WSet } from "./types";

// ---------- dates (all YYYY-MM-DD, Auckland) ----------
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Auckland" }).format(new Date());
const toMs = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
export const dayNum = (d: string) => Math.round(toMs(d) / 86400000);
export const fromNum = (n: number) => new Date(n * 86400000).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => fromNum(dayNum(d) + n);
export const weekStart = (d: string) => { const n = dayNum(d); const dow = (new Date(n * 86400000).getUTCDay() + 6) % 7; return fromNum(n - dow); };
export const monthKey = (d: string) => d.slice(0, 7);
export const fmtDay = (d: string) => new Date(toMs(d)).toLocaleDateString("en-NZ", { day: "numeric", month: "short", timeZone: "UTC" });
export const fmtMonth = (m: string) => new Date(toMs(m + "-01")).toLocaleDateString("en-NZ", { month: "long", year: "numeric", timeZone: "UTC" });

// ---------- strength maths ----------
/** Epley: weight x (1 + reps/30). A single rep is just the weight. */
export const e1rm = (kg: number, reps: number) => (reps <= 0 ? 0 : reps === 1 ? kg : kg * (1 + reps / 30));
export const working = (sets: WSet[]) => sets.filter((s) => s.kind !== "W");
export const round = (n: number, step = 0.5) => Math.round(n / step) * step;
export const r1 = (n: number) => Math.round(n * 10) / 10;

export function defaultIncrement(equipment: string) {
  const e = equipment.toLowerCase();
  if (e.includes("dumbbell")) return 2;
  if (e.includes("band")) return 5;
  if (e.includes("bodyweight")) return 0;
  return 2.5;
}

export function settingFor(state: State, userId: number, ex: Exercise): ExSetting {
  const s = state.settings.find((x) => x.user_id === userId && x.exercise_id === ex.id);
  return {
    user_id: userId, exercise_id: ex.id, rep_min: s?.rep_min ?? 8, rep_max: s?.rep_max ?? 12,
    increment: s?.increment ?? defaultIncrement(ex.equipment), overload_on: s?.overload_on ?? true,
    goal_1rm: s?.goal_1rm ?? null, rest_sec: s?.rest_sec ?? 120,
  };
}

export type Session = {
  workoutId: number; day: string; sets: WSet[];
  e1rm: number; top: number; bestSetVol: number; volume: number; reps: number; maxReps: number;
};

export function sessionsFor(state: State, userId: number, exerciseId: number): Session[] {
  const out: Session[] = [];
  const ws = state.workouts.filter((w) => w.user_id === userId).sort((a, b) => a.day.localeCompare(b.day) || a.started_at.localeCompare(b.started_at));
  for (const w of ws) {
    const sets = w.sets.filter((s) => s.exercise_id === exerciseId);
    if (!sets.length) continue;
    const wk = working(sets);
    if (!wk.length) continue;
    out.push({
      workoutId: w.id, day: w.day, sets,
      e1rm: Math.max(...wk.map((s) => e1rm(s.kg, s.reps))),
      top: Math.max(...wk.map((s) => s.kg)),
      bestSetVol: Math.max(...wk.map((s) => s.kg * s.reps)),
      volume: wk.reduce((a, s) => a + s.kg * s.reps, 0),
      reps: wk.reduce((a, s) => a + s.reps, 0),
      maxReps: Math.max(...wk.map((s) => s.reps)),
    });
  }
  return out;
}

export const workoutVolume = (w: Workout) => working(w.sets).reduce((a, s) => a + s.kg * s.reps, 0);

// ---------- PRs ----------
export type PR = { day: string; workoutId: number; exerciseId: number; userId: number; type: "1RM" | "Weight" | "Reps"; value: number };

export function allPRs(state: State, userId: number): PR[] {
  const prs: PR[] = [];
  const exIds = new Set(state.workouts.filter((w) => w.user_id === userId).flatMap((w) => w.sets.map((s) => s.exercise_id)));
  for (const exId of exIds) {
    const ss = sessionsFor(state, userId, exId);
    let b1 = 0, bw = 0, br = 0;
    ss.forEach((s, i) => {
      if (i > 0) {
        if (s.e1rm > b1 + 0.01) prs.push({ day: s.day, workoutId: s.workoutId, exerciseId: exId, userId, type: "1RM", value: r1(s.e1rm) });
        if (s.top > bw + 0.01) prs.push({ day: s.day, workoutId: s.workoutId, exerciseId: exId, userId, type: "Weight", value: s.top });
        if (s.maxReps > br) prs.push({ day: s.day, workoutId: s.workoutId, exerciseId: exId, userId, type: "Reps", value: s.maxReps });
      }
      b1 = Math.max(b1, s.e1rm); bw = Math.max(bw, s.top); br = Math.max(br, s.maxReps);
    });
  }
  return prs.sort((a, b) => a.day.localeCompare(b.day));
}

// ---------- attendance ----------
export function gymDays(state: State, userId: number): string[] {
  const set = new Set(state.checkins.filter((c) => c.user_id === userId).map((c) => c.day));
  state.workouts.filter((w) => w.user_id === userId).forEach((w) => set.add(w.day));
  return [...set].sort();
}

/** A streak survives up to 2 rest days in a row (gap of 3 days between sessions). */
export const STREAK_GAP = 3;
export function streaks(days: string[]) {
  if (!days.length) return { current: 0, longest: 0 };
  const nums = days.map(dayNum);
  let longest = 1, run = 1;
  for (let i = 1; i < nums.length; i++) {
    run = nums[i] - nums[i - 1] <= STREAK_GAP ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  const current = dayNum(today()) - nums[nums.length - 1] <= STREAK_GAP ? run : 0;
  return { current, longest };
}

export const inRange = (d: string, from: string, to: string) => d >= from && d <= to;

export function userStats(state: State, userId: number, from: string, to: string) {
  const days = gymDays(state, userId).filter((d) => inRange(d, from, to));
  const ws = state.workouts.filter((w) => w.user_id === userId && inRange(w.day, from, to));
  const prs = allPRs(state, userId).filter((p) => inRange(p.day, from, to));
  const cardioKm = state.cardio.filter((c) => c.user_id === userId && inRange(c.day, from, to)).reduce((a, c) => a + (c.km ?? 0), 0);
  return { gymDays: days.length, workouts: ws.length, volume: ws.reduce((a, w) => a + workoutVolume(w), 0), prs: prs.length, cardioKm };
}

/** Weekly head-to-head: most gym days wins, volume breaks ties. */
export function weeklyWins(state: State) {
  const wins = new Map<number, number>(state.users.map((u) => [u.id, 0]));
  const weeks = new Set<string>();
  for (const u of state.users) gymDays(state, u.id).forEach((d) => weeks.add(weekStart(d)));
  const thisWeek = weekStart(today());
  const history: { week: string; winner: number | null }[] = [];
  for (const wk of [...weeks].sort()) {
    if (wk >= thisWeek) continue; // only finished weeks
    const end = addDays(wk, 6);
    const scored = state.users.map((u) => ({ id: u.id, ...userStats(state, u.id, wk, end) }));
    scored.sort((a, b) => b.gymDays - a.gymDays || b.volume - a.volume);
    const winner = scored.length > 1 && (scored[0].gymDays !== scored[1].gymDays || scored[0].volume !== scored[1].volume) ? scored[0].id : null;
    if (winner) wins.set(winner, (wins.get(winner) ?? 0) + 1);
    history.push({ week: wk, winner });
  }
  return { wins, history };
}

// ---------- progressive overload ----------
export type Suggestion = { kind: Kind; kg: number; reps: number; reason: string; changed: boolean };

export function suggestSets(
  state: State, userId: number, ex: Exercise, planned: { kind: Kind; kg: number; reps: number }[],
): Suggestion[] {
  const user = state.users.find((u) => u.id === userId);
  const st = settingFor(state, userId, ex);
  const sessions = sessionsFor(state, userId, ex.id);
  const last = sessions[sessions.length - 1];
  const prevSets = last?.sets ?? [];
  const lastWorkingSets = working(prevSets);

  // Line each planned set up with the same set from last session (warm-ups with warm-ups, working with working).
  const prevWarm = prevSets.filter((s) => s.kind === "W");
  // With a single hard set planned (e.g. easy start), base it on last session's best set, not its first.
  const singleHard = planned.filter((x) => x.kind !== "W").length === 1 && lastWorkingSets.length > 1;
  const topSet = singleHard ? lastWorkingSets.reduce((a, x) => (e1rm(x.kg, x.reps) > e1rm(a.kg, a.reps) ? x : a)) : null;
  const base = planned.map((p, i) => {
    const before = planned.slice(0, i);
    if (p.kind === "W") return prevWarm[before.filter((x) => x.kind === "W").length] ?? p;
    if (topSet) return topSet;
    return lastWorkingSets[before.filter((x) => x.kind !== "W").length] ?? lastWorkingSets[lastWorkingSets.length - 1] ?? p;
  });

  if (!user?.overload_on || !st.overload_on || !last) {
    return planned.map((p, i) => ({ kind: p.kind, kg: base[i].kg, reps: base[i].reps, reason: "", changed: false }));
  }

  // stall detection: how many recent sessions failed to beat the previous best est. 1RM
  let best = 0, stalled = 0;
  for (const s of sessions) {
    if (s.e1rm > best + 0.01) { best = s.e1rm; stalled = 0; } else stalled++;
  }
  const failedLast = lastWorkingSets.some((s) => s.reps < st.rep_min);
  const prevSession = sessions[sessions.length - 2];
  const failedTwice = failedLast && prevSession && working(prevSession.sets).some((s) => s.reps < st.rep_min);
  const allTop = lastWorkingSets.length > 0 && lastWorkingSets.every((s) => s.reps >= st.rep_max);
  const inc = st.increment ?? 2.5;

  return planned.map((p, i) => {
    const b = base[i];
    if (p.kind === "W") return { kind: p.kind, kg: b.kg, reps: b.reps, reason: "Warm-up stays the same", changed: false };
    if (stalled >= 3) {
      const kg = Math.max(0, round(b.kg * 0.9, inc || 0.5));
      return { kind: p.kind, kg, reps: Math.max(b.reps, st.rep_min), reason: `No est. 1RM progress for ${stalled} sessions, so deload 10% and build back up`, changed: true };
    }
    // Way below the rep range (e.g. a heavy double): pick the weight that should give rep_min, from est. 1RM.
    if (b.reps > 0 && b.reps < st.rep_min - 2 && b.kg > 0) {
      const oneRm = e1rm(b.kg, b.reps);
      const kg = Math.max(0, round(oneRm / (1 + st.rep_min / 30), inc || 0.5));
      return { kind: p.kind, kg, reps: st.rep_min, reason: `Last time was ${b.kg} kg × ${b.reps}, well below your ${st.rep_min}-${st.rep_max} range. That's about ${r1(oneRm)} kg est. 1RM, so ${kg} kg should give ${st.rep_min} reps`, changed: true };
    }
    if (failedTwice) return { kind: p.kind, kg: b.kg, reps: b.reps, reason: `Below ${st.rep_min} reps two sessions running, so hold this weight`, changed: false };
    if (allTop && inc > 0) {
      return { kind: p.kind, kg: r1(b.kg + inc), reps: st.rep_min, reason: `Hit ${st.rep_max}+ reps on every working set last time, so +${inc} kg`, changed: true };
    }
    if (b.reps < st.rep_max) {
      return { kind: p.kind, kg: b.kg, reps: b.reps + 1, reason: `Same weight, aim for +1 rep (target range ${st.rep_min}-${st.rep_max})`, changed: true };
    }
    return { kind: p.kind, kg: b.kg, reps: b.reps, reason: `At the top of the range on this set. Get every set to ${st.rep_max} to move up`, changed: false };
  });
}

// ---------- trends ----------
export function linreg(pts: { x: number; y: number }[]) {
  const n = pts.length;
  if (n < 2) return null;
  const mx = pts.reduce((a, p) => a + p.x, 0) / n;
  const my = pts.reduce((a, p) => a + p.y, 0) / n;
  let num = 0, den = 0;
  for (const p of pts) { num += (p.x - mx) * (p.y - my); den += (p.x - mx) ** 2; }
  if (den === 0) return null;
  const slope = num / den;
  return { slope, intercept: my - slope * mx, at: (x: number) => my + slope * (x - mx) };
}

/** Stretches (start/end day) where est. 1RM didn't beat its running best for 3+ sessions or 21+ days. */
export function plateaus(sessions: Session[]) {
  const out: { from: string; to: string; sessions: number }[] = [];
  let best = 0, startIdx = -1;
  sessions.forEach((s, i) => {
    if (s.e1rm > best + 0.01) {
      if (startIdx >= 0) push(startIdx, i - 1);
      best = s.e1rm; startIdx = -1;
    } else if (startIdx < 0) startIdx = i - 1 < 0 ? 0 : i - 1;
  });
  if (startIdx >= 0) push(startIdx, sessions.length - 1);
  function push(a: number, b: number) {
    const count = b - a;
    const days = dayNum(sessions[b].day) - dayNum(sessions[a].day);
    if (count >= 3 || (count >= 2 && days >= 21)) out.push({ from: sessions[a].day, to: sessions[b].day, sessions: count });
  }
  return out;
}

export function bodyweightOn(state: State, userId: number, day: string) {
  const bw = state.bodyweight.filter((b) => b.user_id === userId && b.day <= day);
  return bw.length ? bw[bw.length - 1].kg : state.bodyweight.find((b) => b.user_id === userId)?.kg ?? null;
}

export const fmtKg = (n: number) => (n >= 10000 ? `${r1(n / 1000)}t` : `${Math.round(n).toLocaleString("en-NZ")} kg`);

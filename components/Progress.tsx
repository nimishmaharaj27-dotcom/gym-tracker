"use client";
import { useEffect, useMemo, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis,
} from "recharts";
import { useApp } from "./App";
import { Card, Dot, H, Stat } from "./ui";
import { motion } from "motion/react";
import { GlideSeg, Reveal, SearchExpand, Switch } from "./motion";
import { ExerciseSettings } from "./ExercisePicker";
import BodyMap from "./BodyMap";
import {
  addDays, allPRs, bodyweightOn, dayNum, fmtDay, fmtKg, fmtMonth, fromNum, gymDays, linreg, monthKey, plateaus, r1, Session,
  sessionsFor, settingFor, today, userStats, weekStart, working,
} from "@/lib/stats";
import type { Exercise, State } from "@/lib/types";

type Range = "1m" | "3m" | "1y" | "all";
type Metric = "e1rm" | "top" | "bestSetVol" | "volume" | "reps";
const RANGE_DAYS: Record<Range, number> = { "1m": 30, "3m": 91, "1y": 365, all: 100000 };
const RANGES: Range[] = ["1m", "3m", "1y", "all"];
const METRICS: { v: Metric; l: string; unit: string }[] = [
  { v: "e1rm", l: "Est. 1RM", unit: "kg" }, { v: "top", l: "Top set", unit: "kg" }, { v: "volume", l: "Volume", unit: "kg" },
  { v: "bestSetVol", l: "Best set vol", unit: "kg" }, { v: "reps", l: "Total reps", unit: "reps" },
];
// (9) Hick's law: three main choices up front, the rest one tap away
const MAIN_METRICS = METRICS.slice(0, 3);
const MUSCLE_COLORS: Record<string, string> = { Chest: "#2f9bff", Back: "#3ddc84", Shoulders: "#b18cff", Arms: "#ffc53d", Legs: "#ff7a45", Core: "#46d4d4", Cardio: "#ff5d9e", Other: "#8b93a1" };

const loadPref = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };
const savePref = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };

export default function Progress() {
  const { state, viewing, setViewing } = useApp();
  const [view, setView] = useState<"overview" | "body" | "exercises">("overview");
  const [exId, setExId] = useState<number | null>(null);
  // Only the tapped exercise carries the shared layoutId, so other rows don't fly around while filtering.
  const [handoff, setHandoff] = useState<number | null>(null);
  const pick = (id: number) => { setHandoff(id); requestAnimationFrame(() => setExId(id)); };
  const user = state.users.find((u) => u.id === viewing) ?? state.users[0];
  const ex = state.exercises.find((e) => e.id === exId) ?? null;

  if (ex) return <ExerciseDetail ex={ex} userId={user.id} onBack={() => setExId(null)} />;
  const onPick = pick;
  return (
    <div>
      <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
        {state.users.map((u) => (
          <button key={u.id} onClick={() => setViewing(u.id)} className={`flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-4 text-sm ${u.id === user.id ? "bg-white text-black" : "bg-card"}`}>
            <Dot color={u.color} />{u.name}
          </button>
        ))}
      </div>
      <div className="mt-3"><GlideSeg value={view} onChange={setView} options={[{ v: "overview", l: "Overview" }, { v: "body", l: "Body" }, { v: "exercises", l: "Exercises" }]} /></div>
      {view === "overview" ? <Overview userId={user.id} onPick={onPick} /> : view === "body" ? <BodyMap userId={user.id} /> : <ExerciseList userId={user.id} onPick={onPick} handoff={handoff} />}
    </div>
  );
}

function exerciseTrend(state: State, userId: number, exId: number, days = 30) {
  const ss = sessionsFor(state, userId, exId);
  if (ss.length < 2) return null;
  const cut = addDays(today(), -days);
  const before = ss.filter((s) => s.day < cut);
  const recent = ss.filter((s) => s.day >= cut);
  if (!recent.length) return null;
  const base = before.length ? Math.max(...before.map((s) => s.e1rm)) : ss[0].e1rm;
  const now = Math.max(...recent.map((s) => s.e1rm));
  return { pct: base ? ((now - base) / base) * 100 : 0, now, base };
}

function Overview({ userId, onPick }: { userId: number; onPick: (id: number) => void }) {
  const { state } = useApp();
  const t = today();
  const thisMonth = monthKey(t);
  const prevMonth = monthKey(addDays(t.slice(0, 8) + "01", -1));
  const cur = userStats(state, userId, thisMonth + "-01", t);
  const prev = userStats(state, userId, prevMonth + "-01", addDays(thisMonth + "-01", -1));
  const exIds = [...new Set(state.workouts.filter((w) => w.user_id === userId).flatMap((w) => w.sets.map((s) => s.exercise_id)))];
  const improvers = exIds.map((id) => ({ id, tr: exerciseTrend(state, userId, id) })).filter((x) => x.tr && x.tr.pct > 0.5)
    .sort((a, b) => b.tr!.pct - a.tr!.pct).slice(0, 3);
  const stalled = exIds.filter((id) => {
    const ss = sessionsFor(state, userId, id);
    const p = plateaus(ss);
    return p.length && p[p.length - 1].to === ss[ss.length - 1]?.day && dayNum(t) - dayNum(ss[ss.length - 1].day) < 45;
  });
  const prs = allPRs(state, userId).filter((p) => p.day.startsWith(thisMonth));
  const exName = (id: number) => state.exercises.find((e) => e.id === id)?.name ?? "";

  const arrow = (a: number, b: number) => (a > b ? <span className="text-[#3ddc84]">▲ {r1(a - b)}</span> : a < b ? <span className="text-bad">▼ {r1(b - a)}</span> : <span className="text-muted">=</span>);

  // weekly volume by muscle, last 8 weeks
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(weekStart(t), -7 * (7 - i)));
  const muscles = new Set<string>();
  const volData = weeks.map((wk) => {
    const row: Record<string, number | string> = { week: fmtDay(wk) };
    state.workouts.filter((w) => w.user_id === userId && weekStart(w.day) === wk).forEach((w) => working(w.sets).forEach((s) => {
      const m = state.exercises.find((e) => e.id === s.exercise_id)?.muscle ?? "Other";
      muscles.add(m);
      row[m] = ((row[m] as number) ?? 0) + s.kg * s.reps;
    }));
    return row;
  });

  return (
    <div>
      <H>{fmtMonth(thisMonth)} vs last month</H>
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Gym days" value={cur.gymDays} sub={arrow(cur.gymDays, prev.gymDays)} />
        <Stat label="Volume" value={fmtKg(cur.volume)} sub={cur.volume >= prev.volume ? <span className="text-[#3ddc84]">▲ {fmtKg(cur.volume - prev.volume)}</span> : <span className="text-bad">▼ {fmtKg(prev.volume - cur.volume)}</span>} />
        <Stat label="PRs" value={cur.prs} sub={arrow(cur.prs, prev.prs)} />
        <Stat label="Workouts" value={cur.workouts} sub={arrow(cur.workouts, prev.workouts)} />
      </div>

      <H>Biggest improvers (30 days)</H>
      <Card className="p-0">
        {!improvers.length && <div className="p-4 text-sm text-muted">Need at least two sessions of an exercise to spot improvement.</div>}
        {improvers.map(({ id, tr }) => (
          <button key={id} onClick={() => onPick(id)} className="flex min-h-[52px] w-full items-center justify-between border-b border-line/50 px-4 py-3 text-left last:border-0">
            <span className="text-sm">{exName(id)}</span><span className="font-bold text-[#3ddc84]">+{r1(tr!.pct)}%</span>
          </button>
        ))}
      </Card>

      {stalled.length > 0 && <>
        <H>Plateaued</H>
        <Card className="p-0">
          {stalled.map((id) => (
            <button key={id} onClick={() => onPick(id)} className="flex min-h-[52px] w-full items-center justify-between border-b border-line/50 px-4 py-3 text-left last:border-0">
              <span className="text-sm">{exName(id)}</span><span className="rounded-full bg-warn/20 px-2 py-0.5 text-xs text-warn">Plateau</span>
            </button>
          ))}
        </Card>
      </>}

      <H>PRs this month</H>
      <Card className="p-0">
        {!prs.length && <div className="p-4 text-sm text-muted">No PRs yet this month. Go get one.</div>}
        {prs.slice().reverse().slice(0, 8).map((p, i) => (
          <button key={i} onClick={() => onPick(p.exerciseId)} className="flex min-h-[52px] w-full items-center justify-between border-b border-line/50 px-4 py-3 text-left last:border-0">
            <span className="text-sm">⭐ {exName(p.exerciseId)} <span className="text-muted">({p.type === "1RM" ? "est. 1RM" : p.type === "Weight" ? "heaviest" : "most reps"})</span></span>
            <span className="text-sm font-bold text-gold">{p.value}{p.type === "Reps" ? "" : " kg"}</span>
          </button>
        ))}
      </Card>

      <H>Weekly volume by muscle</H>
      <Card className="px-1 pb-2">
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={volData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
            <CartesianGrid stroke="#38383a" vertical={false} />
            <XAxis dataKey="week" tick={{ fill: "#8b93a1", fontSize: 10 }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fill: "#8b93a1", fontSize: 10 }} tickLine={false} axisLine={false} tickFormatter={(v) => (v >= 1000 ? `${v / 1000}t` : v)} />
            <Tooltip contentStyle={{ background: "#2c2c2e", border: "none", borderRadius: 12 }} formatter={(v) => fmtKg(Number(v))} cursor={{ fill: "#ffffff10" }} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            {[...muscles].map((m) => <Bar key={m} dataKey={m} stackId="a" fill={MUSCLE_COLORS[m] ?? "#8b93a1"} />)}
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <BodyweightChart userId={userId} />
      <p className="mt-4 text-center text-xs text-muted">{gymDays(state, userId).length} gym days logged in total</p>
    </div>
  );
}

function BodyweightChart({ userId }: { userId: number }) {
  const { state } = useApp();
  const [range, setRange] = useState<Range>(() => { const r = loadPref<Range>("gt_bw_range", "3m"); return RANGES.includes(r) ? r : "3m"; });
  const all = state.bodyweight.filter((b) => b.user_id === userId);
  const cut = addDays(today(), -RANGE_DAYS[range]);
  const pts = all.filter((b) => b.day >= cut);
  const reg = linreg(pts.map((p) => ({ x: dayNum(p.day), y: p.kg })));
  const data = pts.map((p) => ({ x: dayNum(p.day), kg: p.kg, trend: reg ? r1(reg.at(dayNum(p.day))) : undefined }));
  return (
    <>
      <H>Bodyweight</H>
      <Card>
        {!all.length ? <p className="text-sm text-muted">Log bodyweight in the Me tab to see it here.</p> : <>
          <GlideSeg small value={range} onChange={(v) => { setRange(v); savePref("gt_bw_range", v); }} options={RANGES.map((v) => ({ v, l: v === "all" ? "All" : v.toUpperCase() }))} />
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold">{all[all.length - 1].kg} kg</span>
            {reg && <span className="text-sm text-muted">{reg.slope >= 0 ? "+" : ""}{r1(reg.slope * 30)} kg / month</span>}
          </div>
          <ResponsiveContainer width="100%" height={160}>
            <ComposedChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid stroke="#38383a" vertical={false} />
              <XAxis dataKey="x" type="number" domain={["dataMin", "dataMax"]} tickFormatter={(v) => fmtDay(fromNum(v))} tick={{ fill: "#8b93a1", fontSize: 10 }} tickLine={false} axisLine={false} />
              <YAxis domain={["dataMin - 1", "dataMax + 1"]} tick={{ fill: "#8b93a1", fontSize: 10 }} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ background: "#2c2c2e", border: "none", borderRadius: 12 }} labelFormatter={(v) => fmtDay(fromNum(Number(v)))} />
              <Line dataKey="kg" stroke="#fff" strokeWidth={2} dot={{ r: 2 }} isAnimationActive />
              <Line dataKey="trend" stroke="#2f9bff" strokeDasharray="5 4" dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </>}
      </Card>
    </>
  );
}

function ExerciseList({ userId, onPick, handoff }: { userId: number; onPick: (id: number) => void; handoff: number | null }) {
  const { state } = useApp();
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const ids = [...new Set(state.workouts.filter((w) => w.user_id === userId).flatMap((w) => w.sets.map((s) => s.exercise_id)))];
    return ids.map((id) => {
      const ss = sessionsFor(state, userId, id);
      return { ex: state.exercises.find((e) => e.id === id)!, last: ss[ss.length - 1], n: ss.length, tr: exerciseTrend(state, userId, id, 90) };
    }).filter((x) => x.ex && x.last).sort((a, b) => b.last.day.localeCompare(a.last.day));
  }, [state, userId]);
  if (!list.length) return <Card className="mt-3 text-sm text-muted">No exercises logged yet.</Card>;
  const shown = list.filter((x) => x.ex.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
    <div className="mt-3 flex justify-end"><SearchExpand value={q} onChange={setQ} placeholder="Search exercises" /></div>
    <Card className="mt-2 p-0">
      {!shown.length && <div className="p-4 text-sm text-muted">No match for &quot;{q}&quot;.</div>}
      {shown.map(({ ex, last, n, tr }) => (
        <button key={ex.id} onClick={() => onPick(ex.id)} className="flex min-h-[64px] w-full items-center gap-3 border-b border-line/50 px-4 py-3 text-left last:border-0 active:bg-card2">
          <div className="min-w-0 flex-1">
            <motion.div layoutId={handoff === ex.id ? `ex-title-${ex.id}` : undefined} className="truncate font-medium">{ex.name}</motion.div>
            <div className="text-xs text-muted">{n} session{n > 1 ? "s" : ""} · last {fmtDay(last.day)}</div>
          </div>
          <div className="text-right">
            <div className="font-bold">{r1(last.e1rm)}<span className="text-xs text-muted"> kg</span></div>
            {tr && <div className={`text-xs ${tr.pct >= 0 ? "text-[#3ddc84]" : "text-bad"}`}>{tr.pct >= 0 ? "▲" : "▼"} {Math.abs(r1(tr.pct))}%</div>}
          </div>
        </button>
      ))}
    </Card>
    </>
  );
}

function ExerciseDetail({ ex, userId, onBack }: { ex: Exercise; userId: number; onBack: () => void }) {
  const { state } = useApp();
  const [range, setRange] = useState<Range>("3m");
  const [metric, setMetric] = useState<Metric>("e1rm");
  const [moreMetrics, setMoreMetrics] = useState(false);
  const [compare, setCompare] = useState(false);
  const [relative, setRelative] = useState(false);
  const [picked, setPicked] = useState<Session | null>(null);
  const [settings, setSettings] = useState(false);
  useEffect(() => { const r = loadPref<Range>("gt_range", "3m"); setRange(RANGES.includes(r) ? r : "3m"); }, []);
  const user = state.users.find((u) => u.id === userId)!;
  const other = state.users.find((u) => u.id !== userId && sessionsFor(state, u.id, ex.id).length > 0);
  const st = settingFor(state, userId, ex);
  const goal = metric === "e1rm" && !relative ? st.goal_1rm : null;
  const unit = relative ? "× bw" : METRICS.find((m) => m.v === metric)!.unit;

  const valOf = (s: Session, uid: number) => {
    const v = s[metric];
    if (!relative) return r1(v);
    const bw = bodyweightOn(state, uid, s.day);
    return bw ? Math.round((v / bw) * 100) / 100 : null;
  };

  const allSessions = sessionsFor(state, userId, ex.id);
  const cut = addDays(today(), -RANGE_DAYS[range]);
  const ss = allSessions.filter((s) => s.day >= cut);
  const otherSs = other && compare ? sessionsFor(state, other.id, ex.id).filter((s) => s.day >= cut) : [];
  const pts = ss.map((s) => ({ x: dayNum(s.day), y: valOf(s, userId) })).filter((p): p is { x: number; y: number } => p.y !== null);
  const reg = linreg(pts);
  const prDays = new Set(allPRs(state, userId).filter((p) => p.exerciseId === ex.id && (metric === "e1rm" ? p.type === "1RM" : metric === "top" ? p.type === "Weight" : p.type === "Reps")).map((p) => p.day));
  const plat = metric === "e1rm" ? plateaus(allSessions).filter((p) => p.to >= cut) : [];
  const lastX = pts.length ? pts[pts.length - 1].x : dayNum(today());
  const projDays = 56;

  type Row = { x: number; me?: number; trend?: number; proj?: number; other?: number; pr?: number };
  const rows = new Map<number, Row>();
  const row = (x: number) => { if (!rows.has(x)) rows.set(x, { x }); return rows.get(x)!; };
  pts.forEach((p) => { const r = row(p.x); r.me = p.y; if (reg) r.trend = r1(reg.at(p.x)); if (prDays.has(fromNum(p.x))) r.pr = p.y; });
  if (reg && pts.length >= 3 && reg.slope > 0) {
    row(lastX).proj = r1(reg.at(lastX));
    row(lastX + projDays).proj = r1(reg.at(lastX + projDays));
  }
  otherSs.forEach((s) => { const v = valOf(s, other!.id); if (v !== null) row(dayNum(s.day)).other = v; });
  const data = [...rows.values()].sort((a, b) => a.x - b.x);

  // insights
  const first = pts[0], last = pts[pts.length - 1];
  const pct = first && last && first.y ? ((last.y - first.y) / first.y) * 100 : 0;
  const perMonth = reg ? reg.slope * 30 : 0;
  const goalEta = goal && reg && reg.slope > 0 && last && last.y < goal ? fromNum(Math.round(lastX + (goal - reg.at(lastX)) / reg.slope)) : null;
  const currentPlateau = metric === "e1rm" && plat.length && plat[plat.length - 1].to === allSessions[allSessions.length - 1]?.day ? plat[plat.length - 1] : null;
  const best = allSessions.length ? Math.max(...allSessions.map((s) => s[metric])) : 0;

  return (
    <div>
      <div className="mt-2 flex items-center justify-between">
        <button onClick={onBack} className="min-h-[44px] pr-4 text-sm text-accent">‹ Back</button>
        {state.me === userId && <button onClick={() => setSettings(true)} className="min-h-[44px] pl-4 text-sm text-accent">⚙︎ Settings & goal</button>}
      </div>
      <motion.h2 layoutId={`ex-title-${ex.id}`} className="mt-1 text-xl font-bold">{ex.name}</motion.h2>
      <div className="text-sm text-muted"><Dot color={user.color} /> {user.name} · {allSessions.length} sessions</div>

      <div className="mt-3"><GlideSeg small value={range} onChange={(v) => { setRange(v); savePref("gt_range", v); }} options={RANGES.map((v) => ({ v, l: v === "all" ? "All" : v.toUpperCase() }))} /></div>
      <div className="mt-2 flex gap-2">
        <div className="flex-1"><GlideSeg small value={metric} onChange={setMetric} options={(moreMetrics ? METRICS : MAIN_METRICS.some((m) => m.v === metric) ? MAIN_METRICS : [...MAIN_METRICS, METRICS.find((m) => m.v === metric)!]).map((m) => ({ v: m.v, l: m.l }))} /></div>
        <button onClick={() => setMoreMetrics(!moreMetrics)} className="min-h-[34px] rounded-xl bg-card2 px-3 text-xs font-semibold text-muted">{moreMetrics ? "Less" : "More"}</button>
      </div>

      <Reveal key={`${range}`}><Card className="mt-3 px-1 pb-2">
        {pts.length === 0 ? <p className="p-4 text-sm text-muted">No sessions in this range. Try a longer range.</p> : (
          <ResponsiveContainer width="100%" height={250}>
            <ComposedChart data={data} margin={{ top: 10, right: 12, left: -12, bottom: 0 }} onClick={(e) => {
              const x = (e as { activeLabel?: number } | null)?.activeLabel;
              const s = ss.find((q) => dayNum(q.day) === Number(x));
              if (s) setPicked(s);
            }}>
              <CartesianGrid stroke="#38383a" vertical={false} />
              <XAxis dataKey="x" type="number" domain={["dataMin", "dataMax"]} tickFormatter={(v) => fmtDay(fromNum(v))} tick={{ fill: "#8b93a1", fontSize: 10 }} tickLine={false} axisLine={false} />
              <YAxis domain={[(min: number) => Math.floor(min * 0.92), (max: number) => Math.ceil(Math.max(max, goal ?? 0) * 1.05)]} tick={{ fill: "#8b93a1", fontSize: 10 }} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ background: "#2c2c2e", border: "none", borderRadius: 12 }} labelFormatter={(v) => fmtDay(fromNum(Number(v)))}
                formatter={(v, n) => [`${v} ${unit}`, n === "me" ? user.name : n === "other" ? other?.name : n === "trend" ? "Trend" : n === "proj" ? "Projection" : "PR"]} />
              {plat.map((p, i) => <ReferenceArea key={i} x1={dayNum(p.from < cut ? cut : p.from)} x2={dayNum(p.to)} fill="#f0b429" fillOpacity={0.1} />)}
              {goal && <ReferenceLine y={goal} stroke="#3ddc84" strokeDasharray="4 4" label={{ value: `Goal ${goal}`, fill: "#3ddc84", fontSize: 10, position: "insideTopLeft" }} />}
              <Line dataKey="trend" stroke={user.color} strokeOpacity={0.45} strokeDasharray="6 4" dot={false} connectNulls isAnimationActive={false} />
              <Line dataKey="proj" stroke={user.color} strokeOpacity={0.7} strokeDasharray="2 4" dot={false} connectNulls isAnimationActive={false} />
              {compare && other && <Line dataKey="other" stroke={other.color} strokeWidth={2} dot={{ r: 2.5, fill: other.color }} connectNulls />}
              <Line dataKey="me" stroke={user.color} strokeWidth={2.5} dot={{ r: 3, fill: user.color }} activeDot={{ r: 6 }} connectNulls />
              <Scatter dataKey="pr" fill="#ffc53d" shape="star" />
            </ComposedChart>
          </ResponsiveContainer>
        )}
        <div className="flex flex-wrap gap-x-3 gap-y-1 px-3 text-[11px] text-muted">
          <span>— {user.name}</span><span>- - trend</span>{reg && reg.slope > 0 && pts.length >= 3 && <span>··· 8-week projection</span>}
          <span className="text-gold">★ PR</span>{plat.length > 0 && <span className="text-warn">▮ plateau</span>}
        </div>
      </Card></Reveal>

      <Card className="mt-3 grid gap-3 py-3">
        {other && <label className="flex items-center justify-between text-sm"><span className="flex items-center gap-2">Compare with <Dot color={other.color} /> {other.name}</span><Switch on={compare} onChange={setCompare} label="Compare" /></label>}
        <label className="flex items-center justify-between text-sm"><span>Relative to bodyweight</span><Switch on={relative} onChange={setRelative} label="Relative to bodyweight" /></label>
      </Card>
      {relative && !state.bodyweight.some((b) => b.user_id === userId) && <p className="mt-1 text-xs text-warn">Log bodyweight in Me to use this.</p>}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Stat label="Best ever" value={`${r1(best)} ${METRICS.find((m) => m.v === metric)!.unit}`} />
        <Stat label="Rate" value={reg ? `${perMonth >= 0 ? "+" : ""}${relative ? Math.round(perMonth * 100) / 100 : r1(perMonth)}` : "—"} sub={`${unit} per month`} color={perMonth > 0 ? "#3ddc84" : perMonth < 0 ? "#ff5d5d" : undefined} />
        <Stat label={`Change (${range === "all" ? "all time" : range.toUpperCase()})`} value={pts.length > 1 ? `${pct >= 0 ? "+" : ""}${r1(pct)}%` : "—"} />
        <Stat label="Next session" value={st.overload_on ? "Overload on" : "Overload off"} sub={`${st.rep_min}-${st.rep_max} reps, +${st.increment} kg steps`} />
      </div>

      <Card className="mt-3 grid gap-2 text-sm">
        {pts.length < 2 && <p className="text-muted">Log a couple more sessions and the trend, rate and projection will appear here.</p>}
        {reg && pts.length >= 3 && reg.slope > 0 && <p>📈 On track for <b>{r1(reg.at(lastX + projDays))} {unit}</b> around <b>{fmtDay(fromNum(lastX + projDays))}</b> at the current rate.</p>}
        {reg && reg.slope <= 0 && pts.length >= 3 && <p>📉 Trending flat or down over this range.</p>}
        {goal && (last && last.y >= goal ? <p>🎯 Goal of {goal} kg reached!</p> : <p>🎯 Goal {goal} kg: {last ? Math.round((last.y / goal) * 100) : 0}% there{goalEta ? `, ETA ${fmtDay(goalEta)}` : ""}.</p>)}
        {currentPlateau && <p className="text-warn">⚠️ Plateau: no est. 1RM gain for {currentPlateau.sessions} sessions. Try a 10% deload, a new rep range (e.g. 6 to 8), or a different variation for a few weeks.</p>}
      </Card>

      <H>Sessions</H>
      {allSessions.slice().reverse().map((s) => (
        <Card key={s.workoutId} className={`mb-2 ${picked?.workoutId === s.workoutId ? "ring-2 ring-accent" : ""}`}>
          <div className="flex justify-between text-sm"><b>{fmtDay(s.day)}</b><span className="text-muted">est. 1RM {r1(s.e1rm)} kg {prDays.has(s.day) && "⭐"}</span></div>
          <div className="mt-1 text-xs text-muted">{s.sets.map((x) => `${x.kg}×${x.reps}${x.kind !== "N" ? ` (${x.kind})` : ""}`).join(", ")}</div>
          {state.workouts.find((w) => w.id === s.workoutId)?.notes && <div className="mt-1 text-xs italic text-muted">“{state.workouts.find((w) => w.id === s.workoutId)?.notes}”</div>}
        </Card>
      ))}
      <ExerciseSettings ex={ex} open={settings} onClose={() => setSettings(false)} />
    </div>
  );
}

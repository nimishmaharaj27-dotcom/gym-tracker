"use client";
import { useMemo, useState } from "react";
import { useApp } from "./App";
import { Btn, Card, Dot, Field, H, Sheet, inputCls } from "./ui";
import { motion } from "motion/react";
import { ConfirmButton, DrawCheck, GlideSeg, LiquidHeart, Magnetic, OriginMenu, Reveal, Swap, useConfirm } from "./motion";
import {
  addDays, allPRs, dayNum, fmtDay, fmtKg, fromNum, gymDays, monthKey, streaks, today, userStats, weekStart, weeklyWins, workoutVolume,
} from "@/lib/stats";
import type { State, User } from "@/lib/types";

type Period = "week" | "month" | "all";

function range(p: Period): [string, string] {
  const t = today();
  if (p === "week") return [weekStart(t), addDays(weekStart(t), 6)];
  if (p === "month") return [t.slice(0, 8) + "01", t];
  return ["1900-01-01", t];
}

export default function Home() {
  const { state, act, toast, requireLogin } = useApp();
  const [period, setPeriod] = useState<Period>("week");
  const [more, setMore] = useState(false);
  const [justChecked, setJustChecked] = useState(false);
  const [from, to] = range(period);
  const users = state.users;
  const wins = useMemo(() => weeklyWins(state), [state]);
  const rows = users.map((u) => {
    const s = userStats(state, u.id, from, to);
    const st = streaks(gymDays(state, u.id));
    return { u, ...s, ...st, wins: wins.wins.get(u.id) ?? 0 };
  });
  const me = users.find((u) => u.id === state.me);
  const checkedToday = me && gymDays(state, me.id).includes(today());

  const metrics: { key: keyof (typeof rows)[number]; label: string; fmt?: (n: number) => string }[] = [
    { key: "gymDays", label: "Gym days" },
    { key: "workouts", label: "Workouts" },
    { key: "volume", label: "Volume", fmt: fmtKg },
    { key: "prs", label: "PRs" },
    { key: "current", label: "Current streak" },
    { key: "longest", label: "Longest streak" },
    { key: "wins", label: "Weekly wins (all time)" },
  ];

  const lastWeek = wins.history[wins.history.length - 1];

  return (
    <div>
      {me ? (
        <motion.div layoutId="hero" className="mt-3 rounded-2xl">
          <Magnetic strength={0.12}>
            <motion.button
              onClick={async () => {
                if (checkedToday) return toast("Already counted today 💪");
                setJustChecked(true);
                try {
                  await act("checkin", {}, (s) => ({ ...s, checkins: [...s.checkins, { user_id: me.id, day: today(), source: "manual" }] }));
                } catch (e) { setJustChecked(false); toast((e as Error).message); }
              }}
              animate={justChecked ? { scale: [1, 1.04, 1] } : { scale: 1 }}
              transition={{ duration: 0.36 }}
              className={`flex min-h-[76px] w-full items-center gap-3 rounded-2xl p-4 text-left transition-colors duration-300 ${checkedToday ? "bg-card" : "bg-accent"}`}>
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${checkedToday ? "bg-[#2fb36b] text-white" : "bg-white/20"}`}>
                <Swap k={!!checkedToday}>{checkedToday ? <DrawCheck size={22} stroke={3.2} /> : <span className="text-xl">📍</span>}</Swap>
              </span>
              <span>
                <Swap k={!!checkedToday} className="!place-items-start"><span className="block text-lg font-bold">{checkedToday ? "Gym day counted" : "I'm at the gym"}</span></Swap>
                <span className="block text-sm opacity-80">{checkedToday ? "Logging a workout also counts automatically" : "One tap to count today"}</span>
              </span>
            </motion.button>
          </Magnetic>
        </motion.div>
      ) : (
        <motion.div layoutId="hero" className="mt-3 rounded-2xl bg-card p-4 text-sm text-muted">Viewing as a guest. Log in to check in and log workouts.</motion.div>
      )}

      <motion.div layoutId="period" className="mt-4 rounded-xl"><GlideSeg value={period} onChange={setPeriod} options={[{ v: "week", l: "This week" }, { v: "month", l: "This month" }, { v: "all", l: "All time" }]} /></motion.div>

      <motion.div layoutId="board" className="mt-3 rounded-2xl bg-card">
        <div className="grid border-b border-line px-4 py-3 text-sm font-semibold" style={{ gridTemplateColumns: `1.3fr repeat(${users.length}, 1fr)` }}>
          <span />
          {users.map((u) => <span key={u.id} className="flex items-center justify-end gap-1.5 truncate"><Dot color={u.color} />{u.name}</span>)}
        </div>
        {metrics.filter((m) => more || PRIMARY.includes(m.key as string)).map((m) => {
          const vals = rows.map((r) => r[m.key] as number);
          const max = Math.max(...vals);
          const Row = PRIMARY.includes(m.key as string) ? "div" : Reveal;
          return (
            <Row key={m.key}><div className="grid items-center border-b border-line/50 px-4 py-2.5 last:border-0" style={{ gridTemplateColumns: `1.3fr repeat(${users.length}, 1fr)` }}>
              <span className="text-sm text-muted">{m.label}</span>
              {rows.map((r, i) => {
                const lead = max > 0 && vals[i] === max && vals.filter((v) => v === max).length === 1;
                return (
                  <span key={r.u.id} className={`whitespace-nowrap text-right text-[15px] font-bold tabular-nums ${lead ? "" : "opacity-70"}`} style={lead ? { color: r.u.color } : undefined}>
                    {lead && "👑 "}{m.fmt ? m.fmt(vals[i]) : vals[i]}
                  </span>
                );
              })}
            </div></Row>
          );
        })}
        <button onClick={() => setMore(!more)} className="flex min-h-[48px] w-full items-center justify-center gap-1 text-sm font-semibold text-accent">
          <Swap k={more}>{more ? "Fewer stats" : "More stats"}</Swap>
          <motion.span animate={{ rotate: more ? 180 : 0 }}>▾</motion.span>
        </button>
      </motion.div>
      <p className="mt-2 px-1 text-xs text-muted">
        Streaks allow up to 2 rest days in a row. Weekly winner = most gym days, volume breaks ties.
        {lastWeek && <> Last week: <b className="text-white">{users.find((u) => u.id === lastWeek.winner)?.name ?? "draw"}</b>.</>}
      </p>

      <H>Attendance</H>
      {users.map((u, i) => i === 0 ? <motion.div key={u.id} layoutId="heat" className="rounded-2xl"><Heatmap user={u} state={state} /></motion.div> : <Heatmap key={u.id} user={u} state={state} />)}

      <Challenges />

      <H>Achievements</H>
      {users.map((u) => <Badges key={u.id} user={u} state={state} />)}

      <H>Activity</H>
      <Feed />
      {!state.me && <Btn kind="soft" className="mt-4 w-full" onClick={requireLogin}>Log in to track your own</Btn>}
    </div>
  );
}

function Heatmap({ user, state }: { user: User; state: State }) {
  const days = new Set(gymDays(state, user.id));
  const t = today();
  const weeks = 26;
  const start = dayNum(weekStart(t)) - (weeks - 1) * 7;
  const cols = Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => fromNum(start + w * 7 + d)));
  const m = monthKey(t), y = t.slice(0, 4), wk = weekStart(t);
  const all = [...days];
  return (
    <Card className="mb-2">
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="flex items-center gap-2 font-semibold"><Dot color={user.color} />{user.name}</span>
        <span className="text-xs text-muted">
          <b className="text-white">{all.filter((d) => d >= wk).length}</b> wk · <b className="text-white">{all.filter((d) => d.startsWith(m)).length}</b> mo · <b className="text-white">{all.filter((d) => d.startsWith(y)).length}</b> yr
        </span>
      </div>
      <div className="flex gap-[3px] overflow-hidden">
        {cols.map((c, i) => (
          <div key={i} className="flex flex-1 flex-col gap-[3px]">
            {c.map((d) => (
              <motion.div key={d} title={fmtDay(d)} className="aspect-square w-full rounded-[3px]"
                initial={false} animate={d === t && days.has(d) ? { scale: [1, 1.6, 1] } : undefined} transition={{ duration: 0.4 }}
                style={{ background: d > t ? "transparent" : days.has(d) ? user.color : "#2c2c2e", outline: d === t ? "1px solid #fff" : undefined }} />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-muted"><span>{fmtDay(fromNum(start))}</span><span>Today</span></div>
    </Card>
  );
}

const PRIMARY = ["gymDays", "volume", "prs", "current"];

const METRIC_LABEL = { gym_days: "Gym days", volume: "Volume (kg)", prs: "PRs", cardio_km: "Cardio km" } as const;

function Challenges() {
  const { state, act, toast, requireLogin } = useApp();
  const [open, setOpen] = useState(false);
  const t = today();
  const [f, setF] = useState({ name: "", metric: "gym_days", start_day: t, end_day: addDays(t, 30), target: "" });
  const c = useConfirm(900);
  const active = state.challenges.filter((c) => c.end_day >= addDays(t, -14));
  return (
    <>
      <H right={<button className="min-h-[44px] px-2 text-sm font-semibold text-accent" onClick={() => requireLogin() && setOpen(true)}>+ New</button>}>Challenges</H>
      {!active.length && <Card className="text-sm text-muted">No challenges yet. Try &quot;Most gym days in January&quot;.</Card>}
      {active.map((c) => {
        const vals = state.users.map((u) => {
          const s = userStats(state, u.id, c.start_day, c.end_day);
          const v = c.metric === "gym_days" ? s.gymDays : c.metric === "volume" ? s.volume : c.metric === "prs" ? s.prs : s.cardioKm;
          return { u, v };
        });
        const max = Math.max(c.target ?? 0, ...vals.map((x) => x.v), 1);
        const done = c.end_day < t;
        const leader = [...vals].sort((a, b) => b.v - a.v)[0];
        return (
          <Card key={c.id} className="mb-2">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-semibold">{c.name}</div>
                <div className="text-xs text-muted">{METRIC_LABEL[c.metric]} · {fmtDay(c.start_day)} to {fmtDay(c.end_day)}{c.target ? ` · first to ${c.target}` : ""}</div>
              </div>
              <div className="flex items-center gap-2">
                {done ? <span className="rounded-full bg-gold/20 px-2 py-0.5 text-xs text-gold">🏆 {leader.v > 0 ? leader.u.name : "No winner"}</span>
                  : <span className="text-xs text-muted">{dayNum(c.end_day) - dayNum(t)}d left</span>}
                {state.me && <OriginMenu items={[{ label: "Delete", icon: "🗑", hold: true, onSelect: () => act("deleteChallenge", { id: c.id }, (s) => ({ ...s, challenges: s.challenges.filter((x) => x.id !== c.id) })).catch((e) => toast(e.message)) }]} />}
              </div>
            </div>
            <div className="mt-3 grid gap-2">
              {vals.map(({ u, v }) => (
                <div key={u.id}>
                  <div className="mb-1 flex justify-between text-xs"><span>{u.name}</span><b>{c.metric === "volume" ? fmtKg(v) : Math.round(v * 10) / 10}</b></div>
                  <div className="h-2.5 rounded-full bg-card2"><motion.div className="h-full rounded-full" initial={{ width: 0 }} animate={{ width: `${Math.min(100, (v / max) * 100)}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} style={{ background: u.color }} /></div>
                </div>
              ))}
            </div>
          </Card>
        );
      })}
      <Sheet open={open} onClose={() => setOpen(false)} title="New challenge">
        <div className="grid gap-3">
          <Field label="Name"><input className={inputCls} value={f.name} placeholder="Most gym days in January" onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Metric">
            <select className={inputCls} value={f.metric} onChange={(e) => setF({ ...f, metric: e.target.value })}>
              {Object.entries(METRIC_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Start"><input type="date" className={inputCls} value={f.start_day} onChange={(e) => setF({ ...f, start_day: e.target.value })} /></Field>
            <Field label="End"><input type="date" className={inputCls} value={f.end_day} onChange={(e) => setF({ ...f, end_day: e.target.value })} /></Field>
          </div>
          <Field label="Target (optional, e.g. first to 20)"><input inputMode="decimal" className={inputCls} value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })} /></Field>
          <ConfirmButton state={c.state} idle="Create challenge" done="Challenge on" onClick={async () => {
            try {
              await c.run(() => act("addChallenge", f, (s) => ({ ...s, challenges: [{ id: -Date.now(), name: f.name || "Challenge", metric: f.metric as "gym_days", start_day: f.start_day, end_day: f.end_day, target: f.target ? +f.target : null }, ...s.challenges] })));
              setTimeout(() => setOpen(false), 700);
            } catch (e) { toast((e as Error).message); }
          }} />
        </div>
      </Sheet>
    </>
  );
}

function badgesFor(state: State, userId: number) {
  const ws = state.workouts.filter((w) => w.user_id === userId);
  const prs = allPRs(state, userId);
  const days = gymDays(state, userId);
  const st = streaks(days);
  const weekVol = new Map<string, number>();
  ws.forEach((w) => weekVol.set(weekStart(w.day), (weekVol.get(weekStart(w.day)) ?? 0) + workoutVolume(w)));
  const monthDays = new Map<string, number>();
  days.forEach((d) => monthDays.set(monthKey(d), (monthDays.get(monthKey(d)) ?? 0) + 1));
  const list = [
    { icon: "🎉", name: "First workout", got: ws.length >= 1 },
    { icon: "🔟", name: "10 workouts", got: ws.length >= 10 },
    { icon: "💯", name: "100 workouts", got: ws.length >= 100 },
    { icon: "🔥", name: "7 day streak", got: st.longest >= 7 },
    { icon: "☄️", name: "30 day streak", got: st.longest >= 30 },
    { icon: "⭐", name: "First PR", got: prs.length >= 1 },
    { icon: "🏅", name: "25 PRs", got: prs.length >= 25 },
    { icon: "🦍", name: "10 t in a week", got: Math.max(0, ...weekVol.values()) >= 10000 },
    { icon: "📅", name: "20 days in a month", got: Math.max(0, ...monthDays.values()) >= 20 },
  ];
  return list;
}

function Badges({ user, state }: { user: User; state: State }) {
  const list = badgesFor(state, user.id);
  return (
    <Card className="mb-2">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><Dot color={user.color} />{user.name} <span className="text-xs font-normal text-muted">{list.filter((b) => b.got).length}/{list.length}</span></div>
      <div className="no-scrollbar flex gap-2 overflow-x-auto">
        {list.map((b) => (
          <div key={b.name} className={`flex w-16 shrink-0 flex-col items-center rounded-xl bg-card2 p-2 text-center ${b.got ? "" : "opacity-30 grayscale"}`}>
            <span className="text-2xl">{b.icon}</span>
            <span className="mt-1 text-[10px] leading-tight">{b.name}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

function Feed() {
  const { state, act, toast } = useApp();
  const items = useMemo(() => {
    const ex = new Map(state.exercises.map((e) => [e.id, e.name]));
    const out: { day: string; at: string; user: User; text: string; sub: string; pr?: boolean; workoutId?: number }[] = [];
    for (const u of state.users) {
      state.workouts.filter((w) => w.user_id === u.id).forEach((w) => {
        const names = [...new Set(w.sets.map((s) => ex.get(s.exercise_id)))];
        out.push({ workoutId: w.id, day: w.day, at: w.started_at, user: u, text: `${w.name}`, sub: `${names.length} exercise${names.length === 1 ? "" : "s"} · ${fmtKg(workoutVolume(w))}` });
      });
      allPRs(state, u.id).filter((p) => p.type === "1RM").forEach((p) => {
        out.push({ day: p.day, at: p.day + "T23", user: u, text: `New PR: ${ex.get(p.exerciseId)}`, sub: `est. 1RM ${p.value} kg`, pr: true });
      });
    }
    return out.sort((a, b) => b.day.localeCompare(a.day) || b.at.localeCompare(a.at)).slice(0, 15);
  }, [state]);
  if (!items.length) return <Card className="text-sm text-muted">Nothing yet. Log a workout to get things started.</Card>;
  return (
    <Card className="p-0">
      {items.map((it, i) => (
        <div key={i} className="flex items-center gap-3 border-b border-line/50 py-2 pl-4 pr-2 last:border-0">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold" style={{ background: it.user.color + "33", color: it.user.color }}>
            {it.pr ? "⭐" : it.user.name[0]}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm"><b>{it.user.name}</b> · {it.text}</div>
            <div className="text-xs text-muted">{it.sub}</div>
          </div>
          <span className="shrink-0 text-xs text-muted">{fmtDay(it.day)}</span>
          {it.workoutId && it.workoutId > 0 && (() => {
            const likes = state.reactions.filter((r) => r.workout_id === it.workoutId);
            const liked = likes.some((r) => r.user_id === state.me);
            const own = it.user.id === state.me;
            return <LiquidHeart liked={liked} count={likes.length} disabled={!state.me || own} onToggle={() => {
              act("react", { workout_id: it.workoutId, on: !liked }, (s) => ({
                ...s, reactions: liked ? s.reactions.filter((r) => !(r.user_id === state.me && r.workout_id === it.workoutId)) : [...s.reactions, { user_id: state.me!, workout_id: it.workoutId! }],
              })).catch((e) => toast(e.message));
            }} />;
          })()}
        </div>
      ))}
    </Card>
  );
}

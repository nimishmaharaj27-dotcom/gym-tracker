"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "./App";
import { GlideSeg, Reveal } from "./motion";
import { Dot } from "./ui";
import { addDays, dayNum, fmtKg, fromNum, gymDays, monthKey, streaks, today, weekStart, workoutVolume } from "@/lib/stats";
import type { State, User } from "@/lib/types";

const WD = ["M", "T", "W", "T", "F", "S", "S"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (m: string) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1, 1)).toLocaleDateString("en-NZ", { month: "long", year: "numeric", timeZone: "UTC" });
const shiftMonth = (m: string, d: number) => {
  const y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1 + d;
  const dt = new Date(Date.UTC(y, mo, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
};
const daysIn = (m: string) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate();
const hexA = (hex: string, a: number) => hex + Math.round(a * 255).toString(16).padStart(2, "0");

/** Per user: which days they went, and how big each day was (0 to 4) for heatmap shading. */
function useAttendance(state: State) {
  return useMemo(() => state.users.map((u) => {
    const days = new Set(gymDays(state, u.id));
    const vol = new Map<string, number>();
    state.workouts.filter((w) => w.user_id === u.id).forEach((w) => vol.set(w.day, (vol.get(w.day) ?? 0) + workoutVolume(w)));
    const vols = [...vol.values()].sort((a, b) => a - b);
    const q = (p: number) => vols[Math.floor((vols.length - 1) * p)] ?? 0;
    const [q1, q2, q3] = [q(0.33), q(0.66), q(0.9)];
    const level = (d: string) => {
      if (!days.has(d)) return 0;
      const v = vol.get(d) ?? 0;
      if (!v) return 1; // checked in or cardio only
      return v >= q3 ? 4 : v >= q2 ? 3 : v >= q1 ? 2 : 1;
    };
    const run = streaks([...days].sort());
    return { user: u, days, vol, level, streak: run.current };
  }), [state]);
}

export default function AttendanceCalendar() {
  const { state } = useApp();
  const [view, setView] = useState<"month" | "year">("month");
  const att = useAttendance(state);
  return (
    <div id="attendance" className="min-w-0 overflow-hidden rounded-2xl bg-card p-4">
      <GlideSeg small value={view} onChange={setView} options={[{ v: "month", l: "Month" }, { v: "year", l: "Year" }]} />
      {view === "month" ? <MonthView att={att} state={state} /> : <YearView att={att} />}
    </div>
  );
}

function MonthView({ att, state }: { att: ReturnType<typeof useAttendance>; state: State }) {
  const t = today();
  const thisMonth = monthKey(t);
  const [month, setMonth] = useState(thisMonth);
  const [dir, setDir] = useState(0);
  const [picked, setPicked] = useState<string | null>(t);
  const go = (d: number) => {
    const next = shiftMonth(month, d);
    if (next > thisMonth) return;
    setDir(d); setMonth(next); setPicked(next === thisMonth ? t : null);
  };
  const first = `${month}-01`;
  const lead = (new Date(dayNum(first) * 86400000).getUTCDay() + 6) % 7; // Monday first
  const n = daysIn(month);
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);
  const me = state.me;
  const meAtt = att.find((a) => a.user.id === me);

  return (
    <div className="mt-3">
      <div className="flex items-center justify-between">
        <button aria-label="Previous month" onClick={() => go(-1)} className="grid h-11 w-11 place-items-center rounded-full bg-card2 text-lg">‹</button>
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div key={month} custom={dir} className="text-center"
            initial={{ opacity: 0, y: dir > 0 ? 8 : -8, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, filter: "blur(4px)" }}
            transition={{ duration: 0.2 }}>
            <div className="text-lg font-bold">{monthLabel(month)}</div>
          </motion.div>
        </AnimatePresence>
        <button aria-label="Next month" onClick={() => go(1)} disabled={month >= thisMonth} className="grid h-11 w-11 place-items-center rounded-full bg-card2 text-lg disabled:opacity-25">›</button>
      </div>

      {/* month totals */}
      <div className="mt-3 grid gap-1.5">
        {att.map((a) => {
          const c = [...a.days].filter((d) => d.startsWith(month)).length;
          const max = Math.max(1, ...att.map((x) => [...x.days].filter((d) => d.startsWith(month)).length));
          return (
            <div key={a.user.id} className="flex items-center gap-2 text-xs">
              <span className="flex w-20 items-center gap-1.5 truncate"><Dot color={a.user.color} />{a.user.name}</span>
              <div className="h-2 flex-1 rounded-full bg-card2">
                <motion.div className="h-full rounded-full" style={{ background: a.user.color }} initial={false} animate={{ width: `${(c / max) * 100}%` }} transition={{ type: "spring", stiffness: 160, damping: 22 }} />
              </div>
              <span className="w-12 text-right font-semibold tabular-nums">{c} day{c === 1 ? "" : "s"}</span>
            </div>
          );
        })}
      </div>

      <div className="mt-4 grid grid-cols-7 text-center text-[11px] font-semibold text-muted">{WD.map((d, i) => <span key={i}>{d}</span>)}</div>

      {/* swipe left/right to change month; rubber-bands at the edge */}
      <AnimatePresence mode="popLayout" initial={false} custom={dir}>
        <motion.div key={month} custom={dir}
          initial={{ x: dir * 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: dir * -60, opacity: 0 }}
          transition={{ type: "spring", stiffness: 420, damping: 38 }}
          drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.22} dragDirectionLock
          onDragEnd={(_, i) => { if (i.offset.x < -50) go(1); else if (i.offset.x > 50) go(-1); }}
          className="mt-1 grid touch-pan-y grid-cols-7 gap-y-1">
          {cells.map((d, i) => {
            if (!d) return <span key={i} />;
            const future = d > t;
            const who = att.filter((a) => a.days.has(d));
            const mine = meAtt?.days.has(d);
            const lone = !me && who.length === 1 ? who[0].user.color : null;
            const fill = mine ? meAtt!.user.color : lone;
            const isToday = d === t, isPicked = d === picked;
            return (
              <button key={d} disabled={future} onClick={() => setPicked(d === picked ? null : d)}
                className="flex min-h-[48px] flex-col items-center justify-start pt-1 disabled:opacity-25">
                <motion.span
                  animate={isPicked ? { scale: 1.08 } : { scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 26 }}
                  className={`grid h-9 w-9 place-items-center rounded-full text-sm tabular-nums ${fill ? "font-bold text-white" : who.length ? "font-semibold" : "text-muted"}`}
                  style={{
                    background: fill ? fill : who.length ? hexA(who[0].user.color, 0.18) : isPicked ? "#2c2c2e" : "transparent",
                    boxShadow: isToday ? "0 0 0 2px #fff" : isPicked ? "0 0 0 2px #ffffff55" : undefined,
                  }}>
                  {+d.slice(8)}
                </motion.span>
                <span className="mt-0.5 flex h-1.5 gap-0.5">
                  {who.filter((a) => a.user.id !== me || !mine).map((a) => <span key={a.user.id} className="h-1.5 w-1.5 rounded-full" style={{ background: a.user.color }} />)}
                </span>
              </button>
            );
          })}
        </motion.div>
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {picked && picked.startsWith(month) && <DayDetail key={picked} day={picked} state={state} att={att} />}
      </AnimatePresence>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-muted">
        {meAtt && <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full" style={{ background: meAtt.user.color }} />You went</span>}
        {att.filter((a) => a.user.id !== me).map((a) => <span key={a.user.id} className="flex items-center gap-1.5"><Dot color={a.user.color} />{a.user.name}</span>)}
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full ring-2 ring-white" />Today</span>
        <span>Swipe to change month</span>
      </div>
    </div>
  );
}

function DayDetail({ day, state, att }: { day: string; state: State; att: ReturnType<typeof useAttendance> }) {
  const label = new Date(dayNum(day) * 86400000).toLocaleDateString("en-NZ", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return (
    <motion.div exit={{ opacity: 0, transition: { duration: 0.1 } }}>
      <Reveal className="mt-3">
        <div className="rounded-xl bg-card2 p-3">
          <div className="mb-2 text-sm font-semibold">{label}</div>
          <div className="grid gap-2">
            {att.map((a) => {
              const ws = state.workouts.filter((w) => w.user_id === a.user.id && w.day === day);
              const cardio = state.cardio.filter((c) => c.user_id === a.user.id && c.day === day);
              const went = a.days.has(day);
              return (
                <div key={a.user.id} className="flex items-start gap-2 text-sm">
                  <span className="mt-1.5"><Dot color={a.user.color} /></span>
                  <div className="min-w-0 flex-1">
                    <span className="font-medium">{a.user.name}</span>
                    <span className="text-muted">{" · "}
                      {ws.length ? ws.map((w) => `${w.name} (${fmtKg(workoutVolume(w))})`).join(", ")
                        : cardio.length ? cardio.map((c) => `${c.kind}${c.km ? ` ${c.km} km` : ""}${c.minutes ? ` ${c.minutes} min` : ""}`).join(", ")
                        : went ? "Checked in" : "Rest day"}
                    </span>
                  </div>
                  {went && <span className="text-[#3ddc84]">✓</span>}
                </div>
              );
            })}
          </div>
        </div>
      </Reveal>
    </motion.div>
  );
}

function YearView({ att }: { att: ReturnType<typeof useAttendance> }) {
  return (
    <div className="mt-3 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
      {att.map((a) => <YearHeat key={a.user.id} a={a} />)}
      <div className="flex items-center justify-end gap-1.5 text-[11px] text-muted">
        Lighter
        {[1, 2, 3, 4].map((l) => <span key={l} className="h-3 w-3 rounded-[3px]" style={{ background: hexA("#ffffff", 0.18 + l * 0.18) }} />)}
        Bigger sessions
      </div>
    </div>
  );
}

function YearHeat({ a }: { a: ReturnType<typeof useAttendance>[number] }) {
  const t = today();
  const weeks = 53;
  const start = dayNum(weekStart(t)) - (weeks - 1) * 7;
  const cols = Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => fromNum(start + w * 7 + d)));
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current; if (!el) return;
    const toEnd = () => { el.scrollLeft = el.scrollWidth; };
    toEnd(); const r = requestAnimationFrame(toEnd); const t2 = setTimeout(toEnd, 120);
    return () => { cancelAnimationFrame(r); clearTimeout(t2); };
  }, []);
  const year = [...a.days].filter((d) => d >= addDays(t, -364)).length;
  const alpha = [0, 0.35, 0.55, 0.78, 1];
  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="flex items-center gap-2 font-semibold"><Dot color={a.user.color} />{a.user.name}</span>
        <span className="text-xs text-muted"><b className="text-white">{year}</b> days in the last year{a.streak > 1 && <> · 🔥 <b className="text-white">{a.streak}</b> streak</>}</span>
      </div>
      <div className="flex gap-1.5">
        <div className="mt-[18px] grid grid-rows-7 gap-[3px] text-[9px] leading-[11px] text-muted">
          {["M", "", "W", "", "F", "", ""].map((d, i) => <span key={i}>{d}</span>)}
        </div>
        <div ref={scroller} className="no-scrollbar min-w-0 flex-1 overflow-x-auto">
          <div className="inline-flex flex-col">
            <div className="relative mb-1 h-[14px]">
              {cols.map((c, i) => {
                const firstOfMonth = c.find((d) => d.endsWith("-01"));
                return firstOfMonth ? <span key={i} className="absolute text-[10px] text-muted" style={{ left: i * 14 }}>{MONTHS[+firstOfMonth.slice(5, 7) - 1]}</span> : null;
              })}
            </div>
            <div className="flex gap-[3px]">
              {cols.map((c, i) => (
                <div key={i} className="flex flex-col gap-[3px]">
                  {c.map((d) => {
                    const l = a.level(d);
                    return (
                      <span key={d} title={d} className="h-[11px] w-[11px] rounded-[3px]"
                        style={{ background: d > t ? "transparent" : l ? hexA(a.user.color, alpha[l]) : "#2c2c2e", boxShadow: d === t ? "0 0 0 1.5px #fff" : undefined }} />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export type { User };

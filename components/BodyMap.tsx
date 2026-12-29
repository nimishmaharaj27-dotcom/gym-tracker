"use client";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "./App";
import { Card, H } from "./ui";
import { GlideSeg, Reveal, TiltSlider } from "./motion";
import { MUSCLE_LABEL, STATUS_TEXT, WEEKLY_SET_TARGET, muscleModel, type Muscle, type MuscleState } from "@/lib/muscles";
import { addDays, fmtDay, today } from "@/lib/stats";
import { BACK_BODY, BACK_NEUTRAL, BACK_SHAPES, FRONT_BODY, FRONT_NEUTRAL, FRONT_SHAPES } from "@/lib/bodyShapes";

const heatColor = (h: number) => `hsl(${Math.round(48 - 48 * h)} 100% ${Math.round(58 - 6 * h)}%)`;

function Figure({ side, data, maxG, selected, onPick }: {
  side: "front" | "back"; data: Map<Muscle, MuscleState>; maxG: number; selected: Muscle | null; onPick: (m: Muscle) => void;
}) {
  const shapes = side === "front" ? FRONT_SHAPES : BACK_SHAPES;
  const val = (ms: Muscle[]) => {
    const st = ms.map((m) => data.get(m)!);
    return { heat: Math.max(...st.map((x) => x.heat)), growth: st.reduce((a, x) => a + x.growth, 0) / st.length };
  };
  return (
    <svg viewBox="6 16 164 314" className="mx-auto h-[440px] w-auto max-w-full" role="img" aria-label={`${side} body map`}>
      <defs><filter id={`glow-${side}`} x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.6" /></filter></defs>
      <path d={side === "front" ? FRONT_BODY : BACK_BODY} fill="#4a4a4f" />
      <path d={side === "front" ? FRONT_NEUTRAL : BACK_NEUTRAL} fill="#2a2a2d" />
      {/* growth: muscles tint blue and swell slightly as they develop */}
      {shapes.map((s, i) => {
        const rel = Math.min(1, val(s.m).growth / maxG);
        const sel = selected !== null && s.m.includes(selected);
        return (
          <motion.path key={`g${i}`} d={s.d} initial={false}
            animate={{ fill: `color-mix(in oklab, #2a2a2d, #3b82f6 ${Math.round(rel * 75)}%)`, scale: 1 + rel * 0.05 }}
            transition={{ type: "spring", stiffness: 120, damping: 18 }}
            style={{ transformBox: "fill-box", transformOrigin: "center", cursor: "pointer" }}
            stroke={sel ? "#fff" : "none"} strokeWidth={sel ? 1.2 : 0}
            onClick={() => onPick(s.m[0])} />
        );
      })}
      {/* heat: warm glow on recently trained muscles, fading over 1 to 3 days */}
      <g style={{ pointerEvents: "none" }}>
        {shapes.map((s, i) => {
          const h = val(s.m).heat;
          return h > 0.02 ? <motion.path key={`hb${i}`} d={s.d} fill={heatColor(h)} filter={`url(#glow-${side})`} initial={false} animate={{ opacity: Math.min(0.9, h * 1.05) }} /> : null;
        })}
        {shapes.map((s, i) => {
          const h = val(s.m).heat;
          return h > 0.02 ? <motion.path key={`h${i}`} d={s.d} fill={heatColor(h)} initial={false} animate={{ opacity: Math.min(0.92, h) }} /> : null;
        })}
      </g>
    </svg>
  );
}

const ago = (h: number | null) => h === null ? "never" : h < 1 ? "just now" : h < 36 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} days ago`;

export default function BodyMap({ userId }: { userId: number }) {
  const { state } = useApp();
  const [back, setBack] = useState(0);
  const [selected, setSelected] = useState<Muscle | null>(null);
  const [side, setSide] = useState<"front" | "back">("front");
  // Tapping a muscle in a list turns the body to the side where that muscle is visible.
  const pick = (m: Muscle) => {
    setSelected(m);
    const onFront = FRONT_SHAPES.some((x) => x.m.includes(m)), onBack = BACK_SHAPES.some((x) => x.m.includes(m));
    if (side === "front" && !onFront && onBack) setSide("back");
    if (side === "back" && !onBack && onFront) setSide("front");
  };
  const asOfDay = back ? addDays(today(), -back) : today();
  const model = useMemo(() => muscleModel(state, userId, { asOfDay }), [state, userId, asOfDay]);
  const data = useMemo(() => new Map(model.map((m) => [m.muscle, m])), [model]);
  const maxG = Math.max(0.12, ...model.map((m) => m.growth));
  const trained = model.filter((m) => m.status !== "untrained");
  const overall = trained.length ? trained.reduce((a, m) => a + m.consistency, 0) / trained.length : 0;
  const sel = selected ? data.get(selected)! : null;
  const under = trained.filter((m) => m.setsThisWeek < WEEKLY_SET_TARGET).sort((a, b) => a.setsThisWeek - b.setsThisWeek);
  const ready = trained.filter((m) => m.heat < 0.15 && m.status !== "detraining");
  const hot = trained.filter((m) => m.heat >= 0.35).sort((a, b) => b.heat - a.heat);

  return (
    <div>
      <Card className="mt-3 px-2 pt-3">
        <div className="px-2"><GlideSeg value={side} onChange={setSide} options={[{ v: "front", l: "Front" }, { v: "back", l: "Back" }]} /></div>
        {/* swipe sideways or tap the switch to turn the body around */}
        <motion.div className="relative mt-2 touch-pan-y" drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.2}
          onDragEnd={(_, i) => { if (Math.abs(i.offset.x) > 60) setSide(side === "front" ? "back" : "front"); }}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={side} initial={{ opacity: 0, scale: 0.96, filter: "blur(6px)", rotateY: side === "back" ? -25 : 25 }}
              animate={{ opacity: 1, scale: 1, filter: "blur(0px)", rotateY: 0 }} exit={{ opacity: 0, scale: 0.96, filter: "blur(6px)" }}
              transition={{ duration: 0.28, ease: [0.2, 0.7, 0.1, 1] }} style={{ transformPerspective: 800 }}>
              <Figure side={side} data={data} maxG={maxG} selected={selected} onPick={setSelected} />
            </motion.div>
          </AnimatePresence>
        </motion.div>
        <div className="mt-3 grid grid-cols-2 gap-3 px-2 text-[11px] text-muted">
          <div>
            <div className="h-2 rounded-full" style={{ background: `linear-gradient(90deg, #34343a, ${heatColor(0.3)}, ${heatColor(1)})` }} />
            <div className="mt-1 flex justify-between"><span>Fresh</span><span>Just trained</span></div>
          </div>
          <div>
            <div className="h-2 rounded-full" style={{ background: "linear-gradient(90deg, #34343a, #3b82f6)" }} />
            <div className="mt-1 flex justify-between"><span>Less</span><span>More developed</span></div>
          </div>
        </div>
        <div className="px-2 pb-1">
          <TiltSlider label="Rewind" min={0} max={90} value={90 - back} onChange={(v) => setBack(90 - v)}
            format={(v) => (v === 90 ? "Now" : fmtDay(addDays(today(), -(90 - v))))} />
          <p className="-mt-1 text-center text-[11px] text-muted">Drag back in time to watch your muscles change</p>
        </div>
      </Card>

      <AnimatePresence mode="wait">
        {sel ? (
          <motion.div key={sel.muscle} exit={{ opacity: 0, transition: { duration: 0.1 } }}>
            <Reveal className="mt-3">
              <Card>
                <div className="flex items-center justify-between">
                  <div className="text-lg font-bold">{MUSCLE_LABEL[sel.muscle]}</div>
                  <button onClick={() => setSelected(null)} className="grid h-10 w-10 place-items-center rounded-full bg-card2" aria-label="Close">✕</button>
                </div>
                <p className="text-sm text-muted">{STATUS_TEXT[sel.status]}{sel.status === "recovering" && sel.hoursToFresh > 0 ? `, fresh in ~${Math.round(sel.hoursToFresh)} h` : ""}</p>
                <div className="mt-3 grid gap-3">
                  <Meter label="Recovery heat" value={sel.heat} color={heatColor(sel.heat)} right={`${Math.round(sel.heat * 100)}%`} />
                  <Meter label={`Sets this week (target ${WEEKLY_SET_TARGET}+)`} value={Math.min(1, sel.setsThisWeek / 20)} mark={WEEKLY_SET_TARGET / 20} color="#2f9bff" right={`${Math.round(sel.setsThisWeek * 10) / 10}`} />
                  <Meter label="Sessions this week (target 2)" value={Math.min(1, sel.sessionsThisWeek / 3)} mark={2 / 3} color="#2f9bff" right={`${sel.sessionsThisWeek}`} />
                  <Meter label="Consistency (last 4 weeks)" value={sel.consistency} color="#3ddc84" right={`${Math.round(sel.consistency * 100)}%`} />
                  <Meter label="Development" value={Math.min(1, sel.growth / maxG)} color="#3b82f6"
                    right={sel.trend > 0.0005 ? "▲ growing" : sel.trend < -0.0005 ? "▼ losing" : sel.status === "untrained" ? "—" : "= holding"} />
                </div>
                <p className="mt-3 text-xs text-muted">Last trained {ago(sel.hoursSince)}. Secondary muscles in an exercise count as half a set.</p>
              </Card>
            </Reveal>
          </motion.div>
        ) : (
          <motion.p key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-2 text-center text-xs text-muted">Tap a muscle for details</motion.p>
        )}
      </AnimatePresence>

      <H>Overall consistency</H>
      <Card>
        <div className="flex items-baseline justify-between"><span className="text-3xl font-extrabold">{Math.round(overall * 100)}%</span><span className="text-xs text-muted">last 4 weeks, trained muscles</span></div>
        <div className="mt-2 h-2.5 rounded-full bg-card2"><motion.div className="h-full rounded-full bg-[#3ddc84]" initial={false} animate={{ width: `${overall * 100}%` }} /></div>
        <p className="mt-2 text-xs text-muted">Each week scores 10+ sets and 2+ sessions per muscle. A week off drops this right away, even though real muscle loss only starts after about 3 weeks.</p>
      </Card>

      {hot.length > 0 && <>
        <H>Still recovering</H>
        <Chips list={hot} onPick={pick} sub={(m) => m.hoursToFresh > 0 ? `~${Math.round(m.hoursToFresh)} h` : ""} />
      </>}
      {ready.length > 0 && <>
        <H>Ready to train</H>
        <Chips list={ready} onPick={pick} sub={(m) => ago(m.hoursSince)} />
      </>}
      {under.length > 0 && <>
        <H>Under {WEEKLY_SET_TARGET} sets this week</H>
        <Chips list={under} onPick={pick} sub={(m) => `${Math.round(m.setsThisWeek * 10) / 10}/${WEEKLY_SET_TARGET}`} />
      </>}

      <Card className="mt-6 text-xs text-muted">
        <b className="text-white">How this is calculated.</b> Heat is highest right after training and fades over 1 to 3 days depending on how many sets you did. The growth window lasts about 36 hours, matching how long protein synthesis stays raised after a session.
        Growth is added per session with diminishing returns, rewarding about 10 to 20 sets per muscle per week spread over 2+ sessions. Weeks off add nothing,
        size only starts dropping after 3 weeks off, and rebuilding lost size is faster. It&apos;s an estimate from your logged sets, not a scan.
      </Card>
    </div>
  );
}

function Meter({ label, value, color, right, mark }: { label: string; value: number; color: string; right: string; mark?: number }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs"><span className="text-muted">{label}</span><b>{right}</b></div>
      <div className="relative h-2.5 rounded-full bg-card2">
        <motion.div className="h-full rounded-full" style={{ background: color }} initial={{ width: 0 }} animate={{ width: `${Math.max(2, value * 100)}%` }} transition={{ type: "spring", stiffness: 140, damping: 20 }} />
        {mark !== undefined && <span className="absolute -top-0.5 h-3.5 w-0.5 rounded bg-white/70" style={{ left: `${mark * 100}%` }} />}
      </div>
    </div>
  );
}

function Chips({ list, onPick, sub }: { list: MuscleState[]; onPick: (m: Muscle) => void; sub: (m: MuscleState) => string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {list.map((m) => (
        <button key={m.muscle} onClick={() => onPick(m.muscle)} className="flex min-h-[44px] items-center gap-2 rounded-full bg-card px-4 text-sm active:scale-[.97]">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: m.heat > 0.05 ? heatColor(m.heat) : "#3b82f6" }} />
          {MUSCLE_LABEL[m.muscle]}<span className="text-xs text-muted">{sub(m)}</span>
        </button>
      ))}
    </div>
  );
}

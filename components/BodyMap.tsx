"use client";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "./App";
import { Card, H } from "./ui";
import { Reveal, TiltSlider } from "./motion";
import { MUSCLE_LABEL, STATUS_TEXT, WEEKLY_SET_TARGET, muscleModel, type Muscle, type MuscleState } from "@/lib/muscles";
import { addDays, fmtDay, today } from "@/lib/stats";

type Shape = { m: Muscle | null; e?: [number, number, number, number, number]; d?: string; r?: [number, number, number, number, number] };
const mx = (x: number) => 200 - x;
const mirror = (s: Shape): Shape => ({
  m: s.m,
  e: s.e ? [mx(s.e[0]), s.e[1], s.e[2], s.e[3], -s.e[4]] : undefined,
  d: s.d?.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x, y) => `${mx(+x)} ${y}`),
  r: s.r,
});
const both = (s: Shape) => [s, mirror(s)];

const NEUTRAL_FRONT: Shape[] = [
  { m: null, e: [100, 30, 15, 17, 0] }, { m: null, d: "M93 44 L107 44 L108 58 L92 58 Z" },
  { m: null, d: "M78 178 L122 178 L117 204 L83 204 Z" },
  ...both({ m: null, e: [48, 190, 6, 9, 8] }), ...both({ m: null, e: [85, 290, 9, 8, 0] }), ...both({ m: null, e: [84, 372, 9, 6, 0] }),
];
const FRONT: Shape[] = [
  ...both({ m: "traps", d: "M93 56 L76 66 L93 67 Z" }),
  ...both({ m: "sideDelts", e: [59, 82, 7, 13, 18] }),
  ...both({ m: "frontDelts", e: [69, 77, 10, 12, -25] }),
  ...both({ m: "chest", d: "M99 69 L77 71 Q68 86 72 101 Q86 112 99 106 Z" }),
  ...both({ m: "biceps", e: [60, 117, 8, 18, 10] }),
  ...both({ m: "forearms", e: [53, 158, 7, 22, 12] }),
  { m: "abs", r: [88, 110, 24, 66, 8] },
  ...both({ m: "obliques", d: "M86 112 Q75 117 76 140 Q77 164 86 177 Z" }),
  ...both({ m: "quads", e: [84, 244, 13, 40, 4] }),
  ...both({ m: "adductors", d: "M98 208 Q89 222 92 262 L98 262 Z" }),
  ...both({ m: "calves", e: [84, 331, 9, 28, 3] }),
];
const NEUTRAL_BACK: Shape[] = [
  { m: null, e: [100, 30, 15, 17, 0] }, { m: null, d: "M93 44 L107 44 L108 56 L92 56 Z" },
  ...both({ m: null, e: [48, 190, 6, 9, 8] }), ...both({ m: null, e: [85, 290, 9, 7, 0] }), ...both({ m: null, e: [84, 368, 9, 6, 0] }),
];
const BACK: Shape[] = [
  { m: "traps", d: "M100 50 L79 66 L88 96 L100 104 L112 96 L121 66 Z" },
  ...both({ m: "rearDelts", e: [65, 80, 11, 12, -10] }),
  ...both({ m: "upperBack", d: "M87 97 L99 106 L99 132 Q90 130 85 119 Z" }),
  ...both({ m: "lats", d: "M84 100 Q71 110 74 134 Q80 154 97 162 L97 136 Q87 133 83 119 Z" }),
  { m: "lowerBack", r: [88, 160, 24, 24, 6] },
  ...both({ m: "triceps", e: [59, 115, 8, 18, 8] }),
  ...both({ m: "forearms", e: [53, 158, 7, 22, 12] }),
  ...both({ m: "abductors", e: [75, 194, 6, 12, -15] }),
  ...both({ m: "glutes", e: [88, 203, 13, 15, 0] }),
  ...both({ m: "hamstrings", e: [86, 252, 12, 36, 3] }),
  ...both({ m: "calves", e: [85, 322, 11, 26, 3] }),
];

const heatColor = (h: number) => `hsl(${Math.round(48 - 48 * h)} 100% ${Math.round(58 - 6 * h)}%)`;

function Figure({ shapes, neutral, data, maxG, selected, onPick, label }: {
  shapes: Shape[]; neutral: Shape[]; data: Map<Muscle, MuscleState>; maxG: number; selected: Muscle | null; onPick: (m: Muscle) => void; label: string;
}) {
  const draw = (s: Shape, props: React.SVGProps<SVGElement> & Record<string, unknown>, key: string) =>
    s.e ? <motion.ellipse key={key} cx={s.e[0]} cy={s.e[1]} rx={s.e[2]} ry={s.e[3]} transform={`rotate(${s.e[4]} ${s.e[0]} ${s.e[1]})`} {...(props as object)} />
      : s.r ? <motion.rect key={key} x={s.r[0]} y={s.r[1]} width={s.r[2]} height={s.r[3]} rx={s.r[4]} {...(props as object)} />
      : <motion.path key={key} d={s.d} {...(props as object)} />;
  return (
    <div className="flex-1">
      <svg viewBox="40 8 120 380" className="w-full" role="img" aria-label={`${label} body map`}>
        <defs>
          <filter id={`glow-${label}`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.5" /></filter>
        </defs>
        {neutral.map((s, i) => draw(s, { fill: "#232326" }, `n${i}`))}
        {/* growth: muscles tint blue and swell slightly as they develop */}
        {shapes.map((s, i) => {
          const st = data.get(s.m!)!;
          const rel = Math.min(1, st.growth / maxG);
          return draw(s, {
            initial: false,
            animate: { fill: `color-mix(in oklab, #34343a, #3b82f6 ${Math.round(rel * 70)}%)`, scale: 1 + rel * 0.06 },
            transition: { type: "spring", stiffness: 120, damping: 18 },
            style: { transformBox: "fill-box", transformOrigin: "center", cursor: "pointer" },
            stroke: selected === s.m ? "#fff" : "#000", strokeWidth: selected === s.m ? 1.6 : 1.2,
            onClick: () => onPick(s.m!),
          }, `g${i}`);
        })}
        {/* heat: warm glow on recently trained muscles, fading over 1 to 3 days */}
        <g style={{ pointerEvents: "none", mixBlendMode: "screen" }}>
          {shapes.map((s, i) => {
            const h = data.get(s.m!)!.heat;
            return h > 0.02 ? draw(s, { initial: false, animate: { opacity: Math.min(0.95, h * 1.1) }, fill: heatColor(h), filter: `url(#glow-${label})` }, `hb${i}`) : null;
          })}
          {shapes.map((s, i) => {
            const h = data.get(s.m!)!.heat;
            return h > 0.02 ? draw(s, { initial: false, animate: { opacity: Math.min(0.9, h) }, fill: heatColor(h) }, `h${i}`) : null;
          })}
        </g>
        {/* abs segments */}
        {label === "Front" && <g stroke="#000" strokeWidth="1" opacity="0.6" style={{ pointerEvents: "none" }}>
          <line x1="100" y1="112" x2="100" y2="174" /><line x1="89" y1="128" x2="111" y2="128" /><line x1="89" y1="144" x2="111" y2="144" /><line x1="89" y1="160" x2="111" y2="160" />
        </g>}
      </svg>
      <div className="text-center text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</div>
    </div>
  );
}

const ago = (h: number | null) => h === null ? "never" : h < 1 ? "just now" : h < 36 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} days ago`;

export default function BodyMap({ userId }: { userId: number }) {
  const { state } = useApp();
  const [back, setBack] = useState(0);
  const [selected, setSelected] = useState<Muscle | null>(null);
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
        <div className="flex items-start gap-1">
          <Figure shapes={FRONT} neutral={NEUTRAL_FRONT} data={data} maxG={maxG} selected={selected} onPick={setSelected} label="Front" />
          <Figure shapes={BACK} neutral={NEUTRAL_BACK} data={data} maxG={maxG} selected={selected} onPick={setSelected} label="Back" />
        </div>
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
        <Chips list={hot} onPick={setSelected} sub={(m) => m.hoursToFresh > 0 ? `~${Math.round(m.hoursToFresh)} h` : ""} />
      </>}
      {ready.length > 0 && <>
        <H>Ready to train</H>
        <Chips list={ready} onPick={setSelected} sub={(m) => ago(m.hoursSince)} />
      </>}
      {under.length > 0 && <>
        <H>Under {WEEKLY_SET_TARGET} sets this week</H>
        <Chips list={under} onPick={setSelected} sub={(m) => `${Math.round(m.setsThisWeek * 10) / 10}/${WEEKLY_SET_TARGET}`} />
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

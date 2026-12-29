"use client";
import {
  AnimatePresence, animate, motion, useMotionValue, useSpring, useTransform, useVelocity, type Transition,
} from "motion/react";
import { ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/* Shared motion primitives. Rule of thumb used everywhere:
   the more often something happens, the less it animates. */

export const spring: Transition = { type: "spring", stiffness: 520, damping: 34, mass: 0.8 };
export const softSpring: Transition = { type: "spring", stiffness: 300, damping: 30 };

/** (3) Crossfade between icons/labels with scale + blur instead of a hard swap. */
export function Swap({ k, children, className = "" }: { k: string | number | boolean; children: ReactNode; className?: string }) {
  return (
    <span className={`relative inline-grid place-items-center ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={String(k)}
          className="col-start-1 row-start-1 inline-flex items-center justify-center"
          initial={{ opacity: 0, scale: 0.5, filter: "blur(4px)" }}
          animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
          exit={{ opacity: 0, scale: 0.5, filter: "blur(4px)" }}
          transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/** (1) A check mark that draws itself in. */
export function DrawCheck({ size = 18, stroke = 3, duration = 0.28, delay = 0 }: { size?: number; stroke?: number; duration?: number; delay?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <motion.path
        d="M4.5 12.5l5 5L19.5 7"
        stroke="currentColor"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration, delay, ease: [0.65, 0, 0.35, 1] }}
      />
    </svg>
  );
}

/** (1) Pulse once whenever `trigger` flips to true. */
export function Pulse({ trigger, children, className = "", scale = 1.06 }: { trigger: boolean; children: ReactNode; className?: string; scale?: number }) {
  return (
    <motion.span
      className={`inline-block ${className}`}
      animate={trigger ? { scale: [1, scale, 1] } : { scale: 1 }}
      transition={{ duration: 0.32, ease: "easeOut" }}
    >
      {children}
    </motion.span>
  );
}

/** (5) Reveal with a mask that wipes open from the top, rather than a plain fade. */
export function Reveal({ children, delay = 0, className = "", from = "top" }: { children: ReactNode; delay?: number; className?: string; from?: "top" | "left" }) {
  const hidden = from === "left" ? "inset(0 100% 0 0 round 16px)" : "inset(0 0 100% 0 round 16px)";
  return (
    <motion.div
      className={className}
      initial={{ clipPath: hidden, y: 6 }}
      animate={{ clipPath: "inset(0 0% 0% 0 round 16px)", y: 0 }}
      transition={{ duration: 0.42, delay, ease: [0.2, 0.7, 0.1, 1] }}
    >
      {children}
    </motion.div>
  );
}

/** (6) Staged focus: while any overlay is open, the app behind it steps back. */
let openCount = 0;
export function useStageFocus(open: boolean) {
  useEffect(() => {
    if (!open) return;
    openCount++;
    document.body.dataset.stage = "back";
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      openCount = Math.max(0, openCount - 1);
      if (!openCount) { delete document.body.dataset.stage; document.body.style.overflow = prev; }
    };
  }, [open]);
}

/** (1) Button that confirms success: label crossfades to a drawn check + "Saved", with a pulse. */
export type ConfirmState = "idle" | "busy" | "done";
export function ConfirmButton({ state, idle, done = "Saved", onClick, className = "", disabled }: {
  state: ConfirmState; idle: ReactNode; done?: ReactNode; onClick: () => void; className?: string; disabled?: boolean;
}) {
  return (
    <motion.button
      type="button"
      disabled={disabled || state !== "idle"}
      onClick={onClick}
      whileTap={state === "idle" ? { scale: 0.97 } : undefined}
      animate={state === "done" ? { scale: [1, 1.05, 1], backgroundColor: "#2fb36b" } : { scale: 1, backgroundColor: "#2f9bff" }}
      transition={{ duration: 0.34 }}
      className={`min-h-[52px] rounded-2xl px-4 py-3 font-semibold text-white disabled:cursor-default ${disabled ? "opacity-40" : ""} ${className}`}
    >
      <Swap k={state === "done" ? "done" : "idle"}>
        {state === "done" ? <span className="flex items-center gap-2"><DrawCheck size={20} delay={0.08} />{done}</span> : idle}
      </Swap>
    </motion.button>
  );
}

/** Small helper: flip to "done" for a moment after an async action succeeds. */
export function useConfirm(ms = 1400) {
  const [state, setState] = useState<ConfirmState>("idle");
  const run = async (fn: () => Promise<unknown> | unknown) => {
    setState("busy");
    try {
      await fn();
      setState("done");
      setTimeout(() => setState("idle"), ms);
      return true;
    } catch (e) {
      setState("idle");
      throw e;
    }
  };
  return { state, run, setState };
}

/** (B1) Toggle whose thumb squashes and stretches as it travels, then settles. */
export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors duration-200 ${on ? "bg-[#2fb36b]" : "bg-card2"}`}>
      <motion.span
        className="absolute left-1 top-1 h-6 w-6 rounded-full bg-white shadow"
        style={{ originX: on ? 1 : 0 }}
        initial={false}
        animate={{ x: on ? 20 : 0, scaleX: [1, 1.45, on ? 1 : 1.0001], scaleY: [1, 0.82, 1] }}
        transition={{ x: { type: "spring", stiffness: 600, damping: 32 }, scaleX: { duration: 0.32, times: [0, 0.4, 1] }, scaleY: { duration: 0.32, times: [0, 0.4, 1] } }}
      />
    </button>
  );
}

/** (B2) Destructive actions: hold to confirm. Fill grows while held; letting go early resets. */
export function HoldButton({ label = "Hold to delete", onConfirm, ms = 1100, className = "" }: { label?: string; onConfirm: () => void; ms?: number; className?: string }) {
  const p = useMotionValue(0);
  const ctrl = useRef<ReturnType<typeof animate> | null>(null);
  const [done, setDone] = useState(false);
  const start = () => {
    if (done) return;
    ctrl.current?.stop();
    try { navigator.vibrate?.(8); } catch { /* unsupported */ }
    ctrl.current = animate(p, 1, {
      duration: ms / 1000 * (1 - p.get()), ease: "linear",
      onComplete: () => { setDone(true); try { navigator.vibrate?.(30); } catch { /* unsupported */ } setTimeout(onConfirm, 250); },
    });
  };
  const cancel = () => { if (done) return; ctrl.current?.stop(); ctrl.current = animate(p, 0, { type: "spring", stiffness: 400, damping: 30 }); };
  // Two copies of the label: red on the track, white on the fill, so it stays readable as it fills.
  const clip = useTransform(p, (v) => `inset(0 ${100 - v * 100}% 0 0)`);
  const content = (light: boolean) => (
    <Swap k={done ? "d" : "l"}>{done ? <span className="flex items-center gap-2 text-white"><DrawCheck size={18} />Done</span> : <span className={light ? "text-white" : ""}>{label}</span>}</Swap>
  );
  return (
    <motion.button type="button" onPointerDown={start} onPointerUp={cancel} onPointerLeave={cancel} onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
      animate={done ? { scale: [1, 1.04, 1] } : undefined}
      className={`relative min-h-[48px] select-none overflow-hidden rounded-xl bg-bad/15 px-4 py-3 font-semibold text-bad touch-none ${className}`}>
      <span className="relative">{content(false)}</span>
      <motion.span aria-hidden className="absolute inset-0 flex items-center justify-center bg-bad px-4" style={{ clipPath: clip }}>{content(true)}</motion.span>
    </motion.button>
  );
}

/** (B3) Magnetic: the button leans toward a nearby pointer (mouse hover, or your finger while pressing). */
export function Magnetic({ children, strength = 0.25, className = "" }: { children: ReactNode; strength?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const x = useSpring(0, { stiffness: 300, damping: 18 });
  const y = useSpring(0, { stiffness: 300, damping: 18 });
  const sx = useSpring(1, { stiffness: 300, damping: 18 });
  const move = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" && e.buttons === 0) return;
    const r = ref.current!.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    x.set(Math.max(-14, Math.min(14, dx * strength)));
    y.set(Math.max(-8, Math.min(8, dy * strength)));
    sx.set(1 + Math.min(0.06, Math.abs(dx) / r.width * 0.12));
  };
  const reset = () => { x.set(0); y.set(0); sx.set(1); };
  return (
    <div ref={ref} className={`-m-4 p-4 ${className}`} onPointerMove={move} onPointerLeave={reset} onPointerUp={reset} onPointerCancel={reset}>
      <motion.div style={{ x, y, scaleX: sx }}>{children}</motion.div>
    </div>
  );
}

/** (B4) Segmented control whose selected pill glides between options. */
export function GlideSeg<T extends string>({ value, options, onChange, small }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void; small?: boolean }) {
  const id = useId();
  return (
    <div className="flex gap-1 rounded-xl bg-card2 p-1">
      {options.map((o) => (
        <button key={o.v} onClick={() => onChange(o.v)}
          className={`relative flex-1 whitespace-nowrap rounded-lg ${small ? "min-h-[34px] px-2 text-xs" : "min-h-[40px] px-3 text-sm"} font-semibold transition-colors ${value === o.v ? "text-white" : "text-muted"}`}>
          {value === o.v && <motion.span layoutId={`pill-${id}`} className="absolute inset-0 rounded-lg bg-accent" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
          <span className="relative z-10">{o.l}</span>
        </button>
      ))}
    </div>
  );
}

/** (B6) A button that becomes its own progress bar, fills, then becomes the next action. */
export function ProgressButton({ phase, progress, idle, done, onIdle, onDone }: {
  phase: "idle" | "working" | "done"; progress: number; idle: ReactNode; done: ReactNode; onIdle?: () => void; onDone?: () => void;
}) {
  const working = phase === "working";
  return (
    <motion.div layout transition={softSpring} onClick={phase === "idle" ? onIdle : phase === "done" ? onDone : undefined}
      className={`relative mx-auto cursor-pointer overflow-hidden ${working ? "bg-card2" : phase === "done" ? "bg-[#2fb36b]" : "bg-accent"}`}
      style={{ borderRadius: working ? 999 : 14, height: working ? 12 : 52, width: working ? "86%" : "100%" }}>
      {working && <motion.div className="absolute inset-y-0 left-0 rounded-full bg-accent" initial={{ width: "0%" }} animate={{ width: `${Math.round(progress * 100)}%` }} transition={{ ease: "easeOut", duration: 0.25 }} />}
      {!working && (
        <motion.div layout="position" className="flex h-full items-center justify-center gap-2 font-semibold text-white"
          initial={{ opacity: 0, filter: "blur(4px)" }} animate={{ opacity: 1, filter: "blur(0px)" }}>
          {phase === "done" && <DrawCheck size={20} />}{phase === "done" ? done : idle}
        </motion.div>
      )}
    </motion.div>
  );
}

/** (B7) Menu that grows out of the button that opened it. */
export type MenuItem = { label: string; icon?: string; onSelect?: () => void; danger?: boolean; hold?: boolean };
export function OriginMenu({ items, label = "More" }: { items: MenuItem[]; label?: string }) {
  const btn = useRef<HTMLButtonElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  useStageFocus(!!rect);
  const close = () => setRect(null);
  const W = 220;
  return (
    <>
      <button ref={btn} type="button" aria-label={label} onClick={() => setRect(btn.current!.getBoundingClientRect())}
        className="grid h-10 w-10 place-items-center rounded-full bg-card2 text-lg leading-none">⋯</button>
      {typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {rect && (() => {
            const right = Math.min(window.innerWidth - 12, rect.right);
            const below = rect.bottom + 8 + items.length * 52 < window.innerHeight;
            const top = below ? rect.bottom + 8 : undefined;
            const bottom = below ? undefined : window.innerHeight - rect.top + 8;
            const ox = `${W - (right - (rect.left + rect.width / 2))}px`;
            return (
              <motion.div key="m" className="fixed inset-0 z-[70]" onClick={close} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <motion.div onClick={(e) => e.stopPropagation()} role="menu"
                  className="fixed overflow-hidden rounded-2xl border border-line bg-card shadow-2xl"
                  style={{ width: W, left: right - W, top, bottom, transformOrigin: `${ox} ${below ? "0%" : "100%"}` }}
                  initial={{ scale: 0.4, opacity: 0, filter: "blur(6px)" }} animate={{ scale: 1, opacity: 1, filter: "blur(0px)" }}
                  exit={{ scale: 0.5, opacity: 0, filter: "blur(6px)" }} transition={{ type: "spring", stiffness: 520, damping: 36 }}>
                  {items.map((it, i) => it.hold ? (
                    <div key={i} className="p-1.5"><HoldButton className="w-full text-sm" label={`Hold to ${it.label.toLowerCase()}`} onConfirm={() => { close(); it.onSelect?.(); }} /></div>
                  ) : (
                    <button key={i} role="menuitem" onClick={() => { close(); it.onSelect?.(); }}
                      className={`flex min-h-[48px] w-full items-center gap-3 border-b border-line/50 px-4 text-left text-[15px] last:border-0 active:bg-card2 ${it.danger ? "text-bad" : ""}`}>
                      <span className="w-5 text-center">{it.icon}</span>{it.label}
                    </button>
                  ))}
                </motion.div>
              </motion.div>
            );
          })()}
        </AnimatePresence>, document.body)}
    </>
  );
}

/** (B8) Search icon that expands into the search field itself. */
export function SearchExpand({ value, onChange, placeholder = "Search", startOpen = false }: { value: string; onChange: (v: string) => void; placeholder?: string; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open && !startOpen) input.current?.focus(); }, [open, startOpen]);
  return (
    <motion.div layout transition={spring} onClick={() => !open && setOpen(true)}
      className={`flex h-11 items-center overflow-hidden rounded-full bg-card2 ${open ? "w-full px-3" : "w-11 cursor-pointer justify-center"}`}>
      <motion.svg layout="position" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="shrink-0 text-muted">
        <circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" />
      </motion.svg>
      {open && <>
        <motion.input ref={input} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.08 }}
          className="ml-2 min-w-0 flex-1 bg-transparent outline-none" />
        {!startOpen && <button aria-label="Close search" onClick={(e) => { e.stopPropagation(); onChange(""); setOpen(false); }} className="ml-1 grid h-8 w-8 place-items-center rounded-full text-muted">✕</button>}
      </>}
    </motion.div>
  );
}

/** (B9) Slider whose value bubble tilts with drag speed, then straightens. */
export function TiltSlider({ min, max, step = 1, value, onChange, format = String, label }: {
  min: number; max: number; step?: number; value: number; onChange: (v: number) => void; format?: (v: number) => ReactNode; label?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = track.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const x = useMotionValue(0);
  const vel = useVelocity(x);
  const tilt = useSpring(useTransform(vel, [-1500, 0, 1500], [22, 0, -22], { clamp: true }), { stiffness: 260, damping: 16 });
  const [drag, setDrag] = useState(false);
  const frac = (value - min) / (max - min);
  useEffect(() => { if (!drag) animate(x, frac * w, { type: "spring", stiffness: 500, damping: 40 }); }, [frac, w, drag, x]);
  const fill = useTransform(x, (v) => `${v}px`);
  const setFrom = (clientX: number) => {
    const r = track.current!.getBoundingClientRect();
    const px = Math.max(0, Math.min(r.width, clientX - r.left));
    x.set(px);
    const raw = min + (px / r.width) * (max - min);
    const v = Math.round(raw / step) * step;
    if (v !== value) onChange(Math.max(min, Math.min(max, v)));
  };
  return (
    <div className="select-none pt-12" aria-label={label}>
      <div ref={track} className="relative h-11 touch-none"
        onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); setDrag(true); setFrom(e.clientX); }}
        onPointerMove={(e) => drag && setFrom(e.clientX)}
        onPointerUp={() => setDrag(false)} onPointerCancel={() => setDrag(false)}>
        <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-card2" />
        <motion.div className="absolute left-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-accent" style={{ width: fill }} />
        <motion.div className="absolute top-1/2" style={{ x, translateX: "-50%", translateY: "-50%" }}>
          <motion.div style={{ rotate: tilt, originY: 1 }} animate={{ scale: drag ? 1.08 : 1, y: drag ? -4 : 0 }}
            className="absolute bottom-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-xl bg-white px-2.5 py-1 text-sm font-bold text-black shadow-lg">
            {format(value)}
          </motion.div>
          <motion.div animate={{ scale: drag ? 1.15 : 1 }} className="h-7 w-7 rounded-full border-4 border-accent bg-white shadow" />
        </motion.div>
      </div>
    </div>
  );
}

/** (B10) Heart that fills like liquid rising inside it. */
export function LiquidHeart({ liked, count, onToggle, disabled }: { liked: boolean; count: number; onToggle: () => void; disabled?: boolean }) {
  const id = useId().replace(/:/g, "");
  const HEART = "M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3 4.5 6.6 4.5c2.1 0 3.6 1.2 4.4 2.6.8-1.4 2.3-2.6 4.4-2.6 3.6 0 5.7 3.8 4.2 7.2C19.5 16.4 12 21 12 21z";
  return (
    <motion.button type="button" disabled={disabled} onClick={onToggle} whileTap={{ scale: 0.85 }} aria-pressed={liked} aria-label={liked ? "Unlike" : "Like"}
      className="flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-full px-2 disabled:opacity-40">
      <motion.svg width="24" height="24" viewBox="0 0 24 24" animate={liked ? { scale: [1, 1.25, 1] } : { scale: 1 }} transition={{ duration: 0.4, delay: liked ? 0.35 : 0 }}>
        <defs>
          <clipPath id={`h${id}`}><path d={HEART} /></clipPath>
        </defs>
        <g clipPath={`url(#h${id})`}>
          <motion.g initial={false} animate={{ y: liked ? 0 : 24 }} transition={liked ? { duration: 0.55, ease: [0.3, 0, 0.2, 1] } : { duration: 0.2 }}>
            <motion.path fill="#ff4d6d"
              animate={liked ? { d: ["M0 3 Q6 0 12 3 T24 3 V24 H0Z", "M0 3 Q6 6 12 3 T24 3 V24 H0Z", "M0 3 Q6 3 12 3 T24 3 V24 H0Z"] } : { d: "M0 3 Q6 0 12 3 T24 3 V24 H0Z" }}
              transition={{ duration: 0.7, ease: "easeInOut" }} />
          </motion.g>
        </g>
        <path d={HEART} fill="none" stroke={liked ? "#ff4d6d" : "#8b93a1"} strokeWidth="1.8" />
      </motion.svg>
      {count > 0 && <Swap k={count}><span className={`text-sm font-semibold tabular-nums ${liked ? "text-[#ff4d6d]" : "text-muted"}`}>{count}</span></Swap>}
    </motion.button>
  );
}

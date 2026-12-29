"use client";
import { ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useDragControls } from "motion/react";
import { useStageFocus } from "./motion";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-card p-4 ${className}`}>{children}</div>;
}

export function H({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 mt-5 flex items-center justify-between px-1">
      <h2 className="text-[15px] font-semibold text-muted uppercase tracking-wide">{children}</h2>
      {right}
    </div>
  );
}

export function Btn({ children, onClick, kind = "primary", className = "", disabled, type = "button" }: {
  children: ReactNode; onClick?: () => void; kind?: "primary" | "ghost" | "danger" | "soft"; className?: string; disabled?: boolean; type?: "button" | "submit";
}) {
  const k = {
    primary: "bg-accent text-white",
    soft: "bg-accent/15 text-accent",
    ghost: "bg-card2 text-white",
    danger: "bg-bad/15 text-bad",
  }[kind];
  return (
    <button type={type} disabled={disabled} onClick={onClick}
      className={`min-h-[48px] rounded-xl px-4 py-3 font-semibold active:scale-[.97] transition-transform duration-75 disabled:opacity-40 ${k} ${className}`}>
      {children}
    </button>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useStageFocus(open);
  const controls = useDragControls();
  // Render on document.body so the sheet isn't caught inside the app layer that scales back.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div key="sheet" className="fixed inset-0 z-50 flex items-end justify-center" initial={false}>
          {/* (6) the backdrop dims; the app itself scales back via body[data-stage] */}
          <motion.div className="absolute inset-0 bg-black/55" onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
          <motion.div
            role="dialog" aria-label={title}
            className="relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-bg pb-safe shadow-2xl"
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 420, damping: 40 }}
            // (4) drag down to dismiss; dragging up past the top rubber-bands and springs back
            drag="y" dragListener={false} dragControls={controls}
            dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.12, bottom: 0.8 }}
            onDragEnd={(_, i) => { if (i.offset.y > 110 || i.velocity.y > 600) onClose(); }}
          >
            <div className="sticky top-0 z-10 cursor-grab touch-none bg-bg px-4 pb-2 pt-2.5" onPointerDown={(e) => controls.start(e)}>
              <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-line" />
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold">{title}</h3>
                <button onClick={onClose} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full bg-card2 text-lg">✕</button>
              </div>
            </div>
            <div className="px-4 pb-4">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function Seg<T extends string>({ value, options, onChange, small }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void; small?: boolean }) {
  return (
    <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-card2 p-1">
      {options.map((o) => (
        <button key={o.v} onClick={() => onChange(o.v)}
          className={`flex-1 whitespace-nowrap rounded-lg ${small ? "px-2 py-1 text-xs" : "px-3 py-1.5 text-sm"} font-medium transition ${value === o.v ? "bg-accent text-white" : "text-muted"}`}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-muted">{label}</span>
      {children}
    </label>
  );
}

export const inputCls = "w-full rounded-xl bg-card2 px-3 py-2.5 outline-none focus:ring-2 focus:ring-accent";

export function Stat({ label, value, sub, color }: { label: string; value: ReactNode; sub?: ReactNode; color?: string }) {
  return (
    <div className="rounded-xl bg-card2 p-3">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-0.5 text-xl font-bold" style={color ? { color } : undefined}>{value}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </div>
  );
}

export function Dot({ color }: { color: string }) {
  return <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color }} />;
}

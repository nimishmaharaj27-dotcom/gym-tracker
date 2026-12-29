"use client";
import { ReactNode, useEffect } from "react";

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
      className={`rounded-xl px-4 py-3 font-semibold active:scale-[.98] transition disabled:opacity-40 ${k} ${className}`}>
      {children}
    </button>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60" onClick={onClose}>
      <div className="fadeup max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-bg p-4 pb-safe" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-bold">{title}</h3>
          <button onClick={onClose} className="rounded-lg bg-card2 px-3 py-1.5 text-sm">Close</button>
        </div>
        {children}
      </div>
    </div>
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

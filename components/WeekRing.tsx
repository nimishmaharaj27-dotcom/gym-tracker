"use client";
import { motion } from "motion/react";

/** Ring showing sessions done this week against the weekly goal. */
export default function WeekRing({ done, goal, size = 64, color = "#3ddc84", label = true }: { done: number; goal: number; size?: number; color?: string; label?: boolean }) {
  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;
  const frac = Math.min(1, done / Math.max(1, goal));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#2c2c2e" strokeWidth={7} />
        {/* goal ticks */}
        {Array.from({ length: goal }, (_, i) => {
          const a = (i / goal) * 2 * Math.PI;
          return <line key={i} x1={size / 2 + (r - 4) * Math.cos(a)} y1={size / 2 + (r - 4) * Math.sin(a)} x2={size / 2 + (r + 4) * Math.cos(a)} y2={size / 2 + (r + 4) * Math.sin(a)} stroke="#000" strokeWidth={2} />;
        })}
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={7} strokeLinecap="round"
          strokeDasharray={c} initial={false} animate={{ strokeDashoffset: c * (1 - frac) }} transition={{ type: "spring", stiffness: 90, damping: 18 }} />
      </svg>
      {label && (
        <div className="absolute inset-0 grid place-items-center text-center leading-none">
          <span><b className="text-base tabular-nums">{done}</b><span className="text-xs text-muted">/{goal}</span></span>
        </div>
      )}
    </div>
  );
}

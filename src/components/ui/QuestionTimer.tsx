"use client";
import { useEffect, useRef } from "react";
import { motion } from "motion/react";
import { useElapsed } from "@/hooks/useElapsed";
import { secondsLeft } from "@/hooks/useAutoTick";

/**
 * The question's countdown. "ring": a big number in a draining ring (TV).
 * "bar": a thin draining bar with the seconds (phones). It turns urgent in
 * the last five seconds, and calls onTick for each of them (the TV ticks).
 */
export function QuestionTimer({
  seconds,
  msInState,
  stamp,
  variant,
  label,
  onTick,
}: {
  seconds: number;
  msInState: () => number;
  /** Restarts the countdown (the state's start time). */
  stamp: string;
  variant: "ring" | "bar";
  label: (n: number) => string;
  onTick?: (left: number) => void;
}) {
  const elapsed = useElapsed(msInState, seconds * 1000 + 200, stamp);
  const left = secondsLeft(seconds, elapsed) ?? 0;
  const frac = Math.max(0, Math.min(1, 1 - elapsed / (seconds * 1000)));
  const urgent = left <= 5;

  const lastTick = useRef(-1);
  useEffect(() => {
    if (!onTick || left === lastTick.current) return;
    lastTick.current = left;
    if (left > 0 && left <= 5) onTick(left);
  }, [left, onTick]);

  if (variant === "bar") {
    return (
      <div className="flex items-center gap-3" role="timer" aria-label={label(left)}>
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-ink-800">
          <div
            className={`h-full rounded-full transition-[width] duration-200 ease-linear ${urgent ? "bg-[#e5383b]" : "bg-gold"}`}
            style={{ width: `${frac * 100}%` }}
          />
        </div>
        <motion.span
          key={urgent ? left : "calm"}
          initial={urgent ? { scale: 1.5 } : false}
          animate={{ scale: 1 }}
          className={`w-10 text-end font-display text-2xl font-black tabular-nums ${urgent ? "text-[#e5383b]" : ""}`}
        >
          {left}
        </motion.span>
      </div>
    );
  }

  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative -my-[1vh] h-[11vh] w-[11vh]" role="timer" aria-label={label(left)}>
      <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90">
        <circle cx="32" cy="32" r={r} fill="var(--color-ink-900)" strokeWidth="7" style={{ stroke: "var(--color-ink-800)" }} />
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          style={{ stroke: urgent ? "#e5383b" : "var(--color-gold)", transition: "stroke-dashoffset 0.2s linear" }}
        />
      </svg>
      <motion.span
        key={urgent ? left : "calm"}
        initial={urgent ? { scale: 1.6 } : false}
        animate={{ scale: 1 }}
        className={`absolute inset-0 flex items-center justify-center font-display text-[5vh] font-black tabular-nums ${urgent ? "text-[#e5383b]" : ""}`}
      >
        {left}
      </motion.span>
    </div>
  );
}

/** A thin bar along the screen's bottom edge that fills until autopilot moves on. */
export function AutoNextBar({ dueMs, msInState, stamp, label }: { dueMs: number; msInState: () => number; stamp: string; label: string }) {
  const elapsed = useElapsed(msInState, dueMs + 200, stamp);
  const frac = Math.max(0, Math.min(1, elapsed / dueMs));
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-[0.7vh] bg-ink-800/40" role="progressbar" aria-label={label} aria-valuenow={Math.round(frac * 100)}>
      <div className="h-full bg-gold transition-[width] duration-200 ease-linear" style={{ width: `${frac * 100}%` }} />
    </div>
  );
}

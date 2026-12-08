"use client";
// The sleek "soft quiz" look on the phones: a slim top bar with segmented
// progress, a small tinted pill, a big headline whose star's name is in the
// accent color, and a 2x2 grid of frosted answer cards with a big picture on
// top (the option's own emoji, or its answer shape) and the label below.
// Colors come from the event's theme.
import type { ReactNode } from "react";
import { motion } from "motion/react";
import type { PublicPlayer } from "@/lib/types";
import { AnswerShape } from "./AnswerShape";
import { Avatar } from "./Avatar";

/** Round avatar slot / segmented progress / score: the top bar. */
export function SoftTopBar({
  start,
  end,
  done,
  total,
  label,
}: {
  start: ReactNode;
  end: ReactNode;
  /** Questions finished, and how many there are (0 hides the progress). */
  done: number;
  total: number;
  label?: string;
}) {
  return (
    <header className="flex items-center gap-3 px-4 pb-1 pt-3">
      <div className="shrink-0">{start}</div>
      <div className="flex min-w-0 flex-1 items-center justify-center" aria-label={label} role={total > 0 ? "progressbar" : undefined} aria-valuenow={done} aria-valuemax={total}>
        {total > 0 && total <= 16 ? (
          <div className="flex w-full max-w-[220px] gap-1.5">
            {Array.from({ length: total }, (_, i) => (
              <span key={i} className={`h-[5px] flex-1 rounded-full transition-colors ${i < done ? "bg-gold" : i === done ? "bg-gold/45" : "bg-cream/12"}`} />
            ))}
          </div>
        ) : total > 16 ? (
          <div className="h-[5px] w-full max-w-[220px] overflow-hidden rounded-full bg-cream/12">
            <div className="h-full rounded-full bg-gold" style={{ width: `${(done / total) * 100}%` }} />
          </div>
        ) : null}
      </div>
      <div className="shrink-0">{end}</div>
    </header>
  );
}

/** A small circle for the top bar (a photo, an emoji, a number). */
export function SoftCircle({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`soft-card flex h-11 min-w-11 items-center justify-center rounded-full px-1 text-base font-black ${className}`}>{children}</span>;
}

export function SoftPill({ children }: { children: ReactNode }) {
  return <span className="inline-block rounded-full bg-gold/12 px-3.5 py-1 text-sm font-bold text-gold-soft">{children}</span>;
}

/** The headline, with the star's name in the accent color. */
export function SoftHeadline({ text, highlight, className = "" }: { text: string; highlight?: string; className?: string }) {
  const at = highlight ? text.indexOf(highlight) : -1;
  return (
    <h1 className={`text-balance font-display text-[1.85rem] font-bold leading-[1.15] ${className}`}>
      {at < 0 ? (
        text
      ) : (
        <>
          {text.slice(0, at)}
          <span className="text-gold">{highlight}</span>
          {text.slice(at + highlight!.length)}
        </>
      )}
    </h1>
  );
}

const EMOJI = /\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic}|\p{Emoji_Modifier})*/u;

/** Splits "Cats 🐱" into the emoji (for the picture) and the words. */
export function splitEmoji(label: string): { emoji: string | null; text: string } {
  const m = label.match(EMOJI);
  if (!m) return { emoji: null, text: label };
  const text = label.replace(m[0], "").replace(/\s+/g, " ").trim();
  return text ? { emoji: m[0], text } : { emoji: null, text: label };
}

/** One answer as a frosted card: a big picture on top, the label below. */
export function ChoiceCard({
  index,
  label,
  selected = false,
  dimmed = false,
  checkbox = false,
  onClick,
  delay = 0,
  wide = false,
  player = null,
}: {
  index: number;
  label: string;
  selected?: boolean;
  dimmed?: boolean;
  /** The star can pick several: show a round check in the corner. */
  checkbox?: boolean;
  onClick?: () => void;
  delay?: number;
  /** Spans both columns (the odd one out of three). */
  wide?: boolean;
  /** "Random players as answers": this answer is a player; show their face. */
  player?: PublicPlayer | null;
}) {
  const { emoji, text } = splitEmoji(label);
  return (
    <motion.button
      type="button"
      data-choice={index}
      role={checkbox ? "checkbox" : undefined}
      aria-checked={checkbox ? selected : undefined}
      aria-pressed={checkbox ? undefined : selected}
      onClick={onClick}
      initial={{ opacity: 0, y: 18, scale: 0.97 }}
      animate={{ opacity: dimmed ? 0.45 : 1, y: 0, scale: 1 }}
      transition={{ delay, type: "spring", stiffness: 260, damping: 22 }}
      whileTap={onClick ? { scale: 0.96 } : undefined}
      className={`choice tile-${index} soft-card relative flex flex-col items-center justify-center gap-2.5 rounded-[1.6rem] px-3 pb-4 pt-4 text-center ${
        wide ? "col-span-2" : ""
      } ${selected ? "choice-on" : ""}`}
    >
      <span className="choice-blob flex h-[5.4rem] w-[5.4rem] items-center justify-center rounded-full" aria-hidden>
        {player ? (
          <Avatar player={player} size={86} className="!h-[5.4rem] !w-[5.4rem] ring-[3px] ring-[var(--tile)]" />
        ) : emoji ? (
          <span className="text-[3rem] leading-none drop-shadow-sm">{emoji}</span>
        ) : (
          <AnswerShape index={index} className="h-10 w-10 text-[var(--tile)]" />
        )}
      </span>
      <span className="text-[1.15rem] font-bold leading-tight [overflow-wrap:anywhere]">{text}</span>
      {checkbox && (
        <span
          className={`absolute end-3 top-3 flex h-7 w-7 items-center justify-center rounded-full border-2 text-sm font-black transition ${
            selected ? "border-transparent bg-[var(--tile)] text-white" : "border-cream/25"
          }`}
          aria-hidden
        >
          {selected ? "✓" : ""}
        </span>
      )}
    </motion.button>
  );
}

/** Lays the answers out two by two (a lone last one spans the row). */
export function ChoiceGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3">{children}</div>;
}

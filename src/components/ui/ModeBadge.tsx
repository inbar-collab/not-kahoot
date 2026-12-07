"use client";
import type { AnswerMode } from "@/lib/types";
import { Portrait } from "./Portrait";

/**
 * Who the right answer comes from, as a picture: the star's photo when the
 * star answers, a check when it was set in advance, a crowd when most votes
 * win.
 */
export function ModeBadge({ mode, photoUrl, name, size }: { mode: AnswerMode; photoUrl: string | null; name: string; size: string }) {
  if (mode === "star") return <Portrait url={photoUrl} name={name} size={size} />;
  return (
    <span
      className="card flex items-center justify-center rounded-full"
      style={{ width: size, height: size, fontSize: `calc(${size} * 0.48)` }}
      aria-hidden
    >
      {mode === "preset" ? "✅" : "👥"}
    </span>
  );
}

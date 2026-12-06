"use client";
import { useEffect } from "react";
import { api, gamePath } from "@/lib/api";
import { dueAtMs } from "@/lib/autopilot";
import type { PublicGame } from "@/lib/types";

/**
 * When a countdown in this state runs out (the question timer, or an
 * autopilot pause), ask the server to check and move the game on. The server
 * decides; this only says "now would be a good time to look". The TV calls
 * right on time; the other screens wait a little longer as a backup, so the
 * game keeps going even when the TV is closed.
 */
export function useAutoTick(game: PublicGame | undefined, seconds: number, msInState: () => number, delayMs = 0) {
  const due = game ? dueAtMs({ state: game.state, seconds, autoAdvance: game.autoAdvance }) : null;
  const code = game?.code;
  const stamp = game?.stateChangedAt;
  useEffect(() => {
    if (due === null || !code) return;
    let cancelled = false;
    let timer = 0;
    let tries = 0;
    const check = async () => {
      if (cancelled) return;
      try {
        const r = await api.post<{ changed: boolean }>(gamePath(code, "tick"), {});
        if (r.changed) return;
      } catch {
        // offline for a moment: try again below
      }
      // Not due yet by the server's clock, or someone else already moved it.
      if (++tries < 6 && !cancelled) timer = window.setTimeout(check, 1500);
    };
    timer = window.setTimeout(check, Math.max(0, due - msInState()) + delayMs);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [code, due, stamp, delayMs, msInState]);
}

/** Seconds left on the question timer (null when there is no timer running). */
export function secondsLeft(seconds: number, elapsedMs: number): number | null {
  if (seconds <= 0) return null;
  return Math.max(0, Math.ceil(seconds - elapsedMs / 1000));
}

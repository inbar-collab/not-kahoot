// Question timer and autopilot: when the game moves on by itself.
//
// Pure rules, shared by the server (which decides and applies a step) and
// the browser (which shows countdowns and asks the server to check when a
// deadline passes). The server never trusts a client: /tick only applies a
// step that these rules say is due right now.
//
//   * Timer (per question, or the quiz default): voting closes when time is
//     up, or as soon as every guest has answered.
//   * Autopilot: after voting closes, the answer is revealed (once the star
//     has answered), then the results, the leaderboard when it's due, and the
//     next question, each after a pause long enough to enjoy the animation.
//     The host only starts the game. Without a timer, autopilot closes voting
//     once everyone has answered.

import type { ControlAction, GameState } from "./types";
import { LB_DONE_MS, REVEAL_COUNT_MS } from "./timing";

/** The intro (the rules) before the first question opens. */
export const AUTO_INTRO_MS = 9000;
/** The 3-2-1, the star's answer and "N knew her", then a moment to take it in. */
export const AUTO_REVEAL_MS = REVEAL_COUNT_MS + 3500;
/** How the room voted, and the scoreboard. */
export const AUTO_RESULTS_MS = 10000;
/** The score show, then a moment on the final picture. */
export const AUTO_LEADERBOARD_MS = LB_DONE_MS + 4000;
/** After the timer hits zero, so a last-second tap still counts. */
export const TIMER_GRACE_MS = 700;

/** Choices offered for the timer (seconds; 0 = no timer). */
export const TIMER_CHOICES = [0, 10, 15, 20, 30, 45, 60, 90] as const;

export interface AutoInput {
  state: GameState;
  /** Time spent in the current state (server clock). */
  elapsedMs: number;
  /** The current question's time limit in seconds (0 = no timer). */
  seconds: number;
  autoAdvance: boolean;
  answered: number;
  eligible: number;
}

/** A question's own limit wins over the quiz default; null means "use the default". */
export function effectiveSeconds(own: number | null | undefined, quizDefault: number): number {
  return own ?? quizDefault;
}

/** The step the game should take by itself right now, if any. */
export function dueAction(i: AutoInput): ControlAction | null {
  switch (i.state) {
    case "QUESTION_OPEN": {
      const timed = i.seconds > 0;
      const everyoneIn = i.eligible > 0 && i.answered >= i.eligible;
      if ((timed || i.autoAdvance) && everyoneIn) return "close";
      if (timed && i.elapsedMs >= i.seconds * 1000 + TIMER_GRACE_MS) return "close";
      return null;
    }
    // The star has answered (otherwise the state is WAITING_FOR_BIRTHDAY,
    // which moves on by itself once she locks her answer).
    case "QUESTION_CLOSED":
      return i.autoAdvance ? "reveal" : null;
    case "REVEAL":
      return i.autoAdvance && i.elapsedMs >= AUTO_REVEAL_MS ? "results" : null;
    case "RESULTS":
      return i.autoAdvance && i.elapsedMs >= AUTO_RESULTS_MS ? "next" : null;
    case "LEADERBOARD":
      return i.autoAdvance && i.elapsedMs >= AUTO_LEADERBOARD_MS ? "next" : null;
    case "INTRO":
      return i.autoAdvance && i.elapsedMs >= AUTO_INTRO_MS ? "next" : null;
    default:
      return null;
  }
}

/**
 * When (ms in the current state) a time-based step falls due, or null if
 * nothing here is on a clock. Browsers use it to ask the server to check.
 */
export function dueAtMs(i: Pick<AutoInput, "state" | "seconds" | "autoAdvance">): number | null {
  switch (i.state) {
    case "QUESTION_OPEN":
      return i.seconds > 0 ? i.seconds * 1000 + TIMER_GRACE_MS : null;
    case "QUESTION_CLOSED":
      return i.autoAdvance ? 0 : null;
    case "REVEAL":
      return i.autoAdvance ? AUTO_REVEAL_MS : null;
    case "RESULTS":
      return i.autoAdvance ? AUTO_RESULTS_MS : null;
    case "LEADERBOARD":
      return i.autoAdvance ? AUTO_LEADERBOARD_MS : null;
    case "INTRO":
      return i.autoAdvance ? AUTO_INTRO_MS : null;
    default:
      return null;
  }
}

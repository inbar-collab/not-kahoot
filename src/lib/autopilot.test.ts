import { describe, expect, it } from "vitest";
import { AUTO_LEADERBOARD_MS, AUTO_RESULTS_MS, AUTO_REVEAL_MS, TIMER_GRACE_MS, dueAction, dueAtMs, effectiveSeconds, type AutoInput } from "./autopilot";

const base: AutoInput = { state: "QUESTION_OPEN", elapsedMs: 0, seconds: 0, autoAdvance: false, answered: 0, eligible: 5 };

describe("question timer", () => {
  it("does nothing without a timer or autopilot", () => {
    expect(dueAction({ ...base, elapsedMs: 999_999, answered: 5 })).toBeNull();
    expect(dueAtMs(base)).toBeNull();
  });

  it("closes when time is up (after a short grace)", () => {
    const t = { ...base, seconds: 30 };
    expect(dueAction({ ...t, elapsedMs: 30_000 })).toBeNull();
    expect(dueAction({ ...t, elapsedMs: 30_000 + TIMER_GRACE_MS })).toBe("close");
    expect(dueAtMs(t)).toBe(30_000 + TIMER_GRACE_MS);
  });

  it("closes early once everyone has answered", () => {
    expect(dueAction({ ...base, seconds: 30, elapsedMs: 4000, answered: 5 })).toBe("close");
    expect(dueAction({ ...base, seconds: 30, elapsedMs: 4000, answered: 4 })).toBeNull();
  });

  it("never closes early with no players", () => {
    expect(dueAction({ ...base, seconds: 30, eligible: 0, answered: 0 })).toBeNull();
  });

  it("a question's own time wins over the quiz default", () => {
    expect(effectiveSeconds(null, 20)).toBe(20);
    expect(effectiveSeconds(45, 20)).toBe(45);
    expect(effectiveSeconds(0, 20)).toBe(0);
  });
});

describe("autopilot", () => {
  const auto = { ...base, autoAdvance: true };

  it("without a timer, closes once everyone has answered", () => {
    expect(dueAction({ ...auto, answered: 5 })).toBe("close");
    expect(dueAction({ ...auto, answered: 3, elapsedMs: 999_999 })).toBeNull();
  });

  it("reveals right after voting closes (the star has answered)", () => {
    expect(dueAction({ ...auto, state: "QUESTION_CLOSED" })).toBe("reveal");
    expect(dueAction({ ...base, state: "QUESTION_CLOSED" })).toBeNull();
  });

  it("waits for the star", () => {
    expect(dueAction({ ...auto, state: "WAITING_FOR_BIRTHDAY", elapsedMs: 999_999 })).toBeNull();
  });

  it("moves on after each pause, not before", () => {
    expect(dueAction({ ...auto, state: "REVEAL", elapsedMs: AUTO_REVEAL_MS - 1 })).toBeNull();
    expect(dueAction({ ...auto, state: "REVEAL", elapsedMs: AUTO_REVEAL_MS })).toBe("results");
    expect(dueAction({ ...auto, state: "RESULTS", elapsedMs: AUTO_RESULTS_MS })).toBe("next");
    expect(dueAction({ ...auto, state: "LEADERBOARD", elapsedMs: AUTO_LEADERBOARD_MS })).toBe("next");
    expect(dueAction({ ...auto, state: "RESULTS", elapsedMs: 999_999, autoAdvance: false })).toBeNull();
  });

  it("never starts or finishes a game by itself", () => {
    expect(dueAction({ ...auto, state: "LOBBY", elapsedMs: 999_999 })).toBeNull();
    expect(dueAction({ ...auto, state: "FINISHED", elapsedMs: 999_999 })).toBeNull();
  });
});

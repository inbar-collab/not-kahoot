import { describe, expect, it } from "vitest";
import { SPEED_BASE, SPEED_BONUS, answerPoints, computeStandings, type ScoringRound } from "./scoring";

const open = 1_000_000;
const round: ScoringRound = { id: "r", index: 1, revealed: true, birthdayChoices: [2], optionCount: 4, openedAt: open, seconds: 30 };

describe("speed points", () => {
  it("a right answer at once is worth the most; at the buzzer only the base", () => {
    expect(answerPoints(round, { choice: 2, at: open }, true)).toBe(SPEED_BASE + SPEED_BONUS);
    expect(answerPoints(round, { choice: 2, at: open + 15_000 }, true)).toBe(SPEED_BASE + SPEED_BONUS / 2);
    expect(answerPoints(round, { choice: 2, at: open + 30_000 }, true)).toBe(SPEED_BASE);
    expect(answerPoints(round, { choice: 2, at: open + 31_000 }, true)).toBe(SPEED_BASE);
  });

  it("2 seconds beats 29 seconds", () => {
    expect(answerPoints(round, { choice: 2, at: open + 2_000 }, true)).toBeGreaterThan(answerPoints(round, { choice: 2, at: open + 29_000 }, true));
  });

  it("a wrong answer is worth nothing, however fast", () => {
    expect(answerPoints(round, { choice: 0, at: open }, true)).toBe(0);
  });

  it("without speed points a right answer is worth 1", () => {
    expect(answerPoints(round, { choice: 2, at: open + 2_000 }, false)).toBe(1);
  });

  it("standings add the points up, and practice never counts", () => {
    const players = [
      { id: "a", name: "A", emoji: null, avatarUrl: null, isFake: false },
      { id: "b", name: "B", emoji: null, avatarUrl: null, isFake: false },
    ];
    const practice: ScoringRound = { ...round, id: "p", index: 0, practice: true };
    const st = computeStandings(
      players,
      [practice, round],
      [
        { roundId: "p", playerId: "b", choice: 2, at: open },
        { roundId: "r", playerId: "a", choice: 2, at: open + 3_000 },
        { roundId: "r", playerId: "b", choice: 2, at: open + 27_000 },
      ],
      { speed: true },
    );
    expect(st[0].player.id).toBe("a");
    expect(st[0].score).toBe(950);
    expect(st[1].score).toBe(550);
  });
});

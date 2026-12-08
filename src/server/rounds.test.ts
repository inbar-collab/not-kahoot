import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { buildRounds } from "./rounds";
import type { QuestionRow } from "./rows";

const q = (id: string, practice = false): QuestionRow =>
  ({ id, text: id, options: ["a", "b"], photo_path: "p", is_practice: practice, active: true, seconds: null, answer_mode: null, correct: null, options_source: "fixed" }) as unknown as QuestionRow;

const questions = [q("p1", true), q("p2", true), q("p3", true), ...Array.from({ length: 25 }, (_, i) => q(`s${i}`))];
const ids = (shuffle: boolean, num: number | null = null) =>
  buildRounds({ num_questions: num, answer_mode: "popular", shuffle_questions: shuffle }, questions, []).map((r) => r.question_id);

describe("shuffle questions", () => {
  it("keeps the editor order when off", () => {
    expect(ids(false)).toEqual(questions.map((x) => x.id));
  });
  it("keeps the practice questions first, in order, and shuffles the rest", () => {
    const runs = Array.from({ length: 5 }, () => ids(true));
    for (const r of runs) {
      expect(r.slice(0, 3)).toEqual(["p1", "p2", "p3"]);
      expect([...r.slice(3)].sort()).toEqual(questions.slice(3).map((x) => x.id).sort());
    }
    expect(new Set(runs.map((r) => r.join())).size).toBeGreaterThan(1);
  });
  it("picks a random subset when the game asks fewer questions", () => {
    const r = ids(true, 10);
    expect(r).toHaveLength(13);
    expect(new Set(r).size).toBe(13);
  });
});

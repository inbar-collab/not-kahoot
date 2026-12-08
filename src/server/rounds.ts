import "server-only";
import { randomInt } from "node:crypto";
import { MAX_PRACTICE } from "@/lib/practice";
import type { AnswerMode, OptionsSource } from "@/lib/types";
import type { GameRow, LibraryPhotoRow, QuestionRow } from "./rows";

/** Scored questions that a new game will ask (the practice question is extra). */
export function plannedRoundCount(game: Pick<GameRow, "num_questions">, questions: QuestionRow[]): number {
  const active = questions.filter((q) => q.active && !q.is_practice).length;
  return game.num_questions ? Math.min(game.num_questions, active) : active;
}

export function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface RoundSeed {
  question_id: string;
  text: string;
  options: string[];
  photo_path: string | null;
  is_practice: boolean;
  seconds: number | null;
  answer_mode: AnswerMode;
  /** The right answer(s), for preset rounds. */
  correct: number[] | null;
  options_source: OptionsSource;
}

/**
 * The mode a question plays in: its own, or the quiz default. "Set in
 * advance" without a valid marked answer falls back to the star answering.
 */
export function resolveMode(
  q: Pick<QuestionRow, "answer_mode" | "correct" | "options"> & { options_source?: OptionsSource },
  quizDefault: AnswerMode,
): AnswerMode {
  // Players as answers: the guests vote, the most voted player wins.
  if (q.options_source === "players") return "popular";
  const mode = q.answer_mode ?? quizDefault;
  if (mode === "preset" && !validCorrect(q.correct, q.options.length)) return "star";
  return mode;
}

export function validCorrect(correct: number[] | null | undefined, optionCount: number): correct is number[] {
  return !!correct && correct.length > 0 && correct.every((c) => Number.isInteger(c) && c >= 0 && c < optionCount);
}

/**
 * Picks the questions for this run (active ones, in editor order or shuffled
 * when the game asks for it, limited to the configured number; the practice
 * questions go first, in their order, and don't count toward the limit) and gives every question without its own photo a
 * library photo: shuffled, no repeats until the library is used up, then a
 * fresh shuffle. Done once at start so it stays stable across refreshes.
 */
export function buildRounds(
  game: Pick<GameRow, "num_questions" | "answer_mode"> & Partial<Pick<GameRow, "shuffle_questions">>,
  questions: QuestionRow[],
  library: LibraryPhotoRow[],
): RoundSeed[] {
  const practice = questions.filter((q) => q.active && q.is_practice).slice(0, MAX_PRACTICE);
  const pool = questions.filter((q) => q.active && !q.is_practice);
  const scored = (game.shuffle_questions ? shuffle(pool) : pool).slice(0, plannedRoundCount(game, questions));
  const chosen = [...practice, ...scored];
  let deck: string[] = [];
  const draw = (): string | null => {
    if (library.length === 0) return null;
    if (deck.length === 0) deck = shuffle(library.map((p) => p.path));
    return deck.pop() ?? null;
  };
  return chosen.map((q) => ({
    question_id: q.id,
    text: q.text,
    options: q.options,
    photo_path: q.photo_path ?? draw(),
    is_practice: q.is_practice,
    seconds: q.seconds ?? null,
    ...(() => {
      const mode = resolveMode(q, game.answer_mode ?? "star");
      return { answer_mode: mode, correct: mode === "preset" ? q.correct : null, options_source: q.options_source ?? "fixed" };
    })(),
  }));
}

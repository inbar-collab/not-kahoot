// Row shapes as stored in Postgres (see supabase/migrations).
import type { AnswerMode, GameState, Gender, Locale, OptionsSource, TemplateId } from "@/lib/types";

export interface GameRow {
  id: string;
  code: string;
  admin_token: string;
  birthday_token: string;
  title: string;
  birthday_name: string;
  birthday_gender: Gender;
  birthday_age: number | null;
  birthday_date: string | null;
  birthday_photo_path: string | null;
  owner_id: string | null;
  template: TemplateId;
  locale: Locale;
  created_at: string;
  num_questions: number | null;
  leaderboard_every: number;
  sounds_enabled: boolean;
  allow_late_join: boolean;
  /** Default time limit per question (0 = no timer). */
  question_seconds: number;
  /** Autopilot: the game moves on by itself. */
  auto_advance: boolean;
  /** Right answers earn more the faster they came. */
  speed_points: boolean;
  /** Ask the scored questions in a random order (practice stays first). */
  shuffle_questions: boolean;
  /** Default for who decides the right answer. */
  answer_mode: AnswerMode;
  state: GameState;
  current_index: number;
  state_changed_at: string;
  version: number;
}

export interface QuestionRow {
  id: string;
  game_id: string;
  position: number;
  text: string;
  options: string[];
  photo_path: string | null;
  active: boolean;
  is_practice: boolean;
  /** Own time limit (null = the quiz default, 0 = no timer). */
  seconds: number | null;
  /** Own answer mode (null = the quiz default). */
  answer_mode: AnswerMode | null;
  /** The right answer(s) when set in advance. */
  correct: number[] | null;
  /** "players": random players are the answers (options hold one placeholder per slot). */
  options_source: OptionsSource;
  created_at: string;
}

export interface LibraryPhotoRow {
  id: string;
  game_id: string;
  path: string;
  created_at: string;
}

export interface PlayerRow {
  id: string;
  game_id: string;
  name: string;
  name_key: string;
  token_hash: string;
  avatar_emoji: string | null;
  avatar_path: string | null;
  is_fake: boolean;
  kicked_at: string | null;
  joined_at: string;
}

export interface RoundRow {
  id: string;
  game_id: string;
  round_index: number;
  question_id: string | null;
  text: string;
  options: string[];
  photo_path: string | null;
  birthday_choices: number[] | null;
  birthday_locked_at: string | null;
  opened_at: string | null;
  closed_at: string | null;
  revealed_at: string | null;
  is_practice: boolean;
  /** Copied from the question at start (null = the quiz default). */
  seconds: number | null;
  /** Resolved when the game starts. */
  answer_mode: AnswerMode;
  options_source: OptionsSource;
  /** For "players" rounds: who was picked, in the order of options (set when it first opens). */
  option_player_ids: string[] | null;
}

export interface AnswerRow {
  id: string;
  game_id: string;
  round_id: string;
  player_id: string;
  choice: number;
  created_at: string;
}

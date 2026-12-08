import "server-only";
import { dueAction, effectiveSeconds } from "@/lib/autopilot";
import { planTransition, type MachineContext } from "@/lib/state-machine";
import type { ControlAction } from "@/lib/types";
import { ApiError } from "./http";
import { rpcStatus } from "./players";
import type { GameRow, LibraryPhotoRow, QuestionRow, RoundRow } from "./rows";
import { buildRounds, plannedRoundCount } from "./rounds";
import { db } from "./supabase-admin";

async function fetchContext(game: GameRow) {
  const [rounds, questions, library] = await Promise.all([
    db().from("rounds").select("*").eq("game_id", game.id).order("round_index"),
    db().from("questions").select("*").eq("game_id", game.id).order("position").order("created_at"),
    db().from("library_photos").select("*").eq("game_id", game.id),
  ]);
  for (const r of [rounds, questions, library]) if (r.error) throw r.error;
  return {
    rounds: rounds.data as RoundRow[],
    questions: questions.data as QuestionRow[],
    library: library.data as LibraryPhotoRow[],
  };
}

export function machineContext(game: GameRow, rounds: RoundRow[], questions: QuestionRow[]): MachineContext {
  return {
    state: game.state,
    currentIndex: game.current_index,
    rounds: game.state === "LOBBY" ? [] : rounds.map((r) => ({
      opened: !!r.opened_at,
      revealed: !!r.revealed_at,
      birthdayLocked: !!r.birthday_locked_at,
      practice: r.is_practice,
    })),
    leaderboardEvery: game.leaderboard_every,
    plannedRoundCount: plannedRoundCount(game, questions),
  };
}

/**
 * Runs one host action. The state machine validates it against the current
 * database state; the SQL function applies it atomically with a version
 * check, so double-clicks or two admin phones can never skip a step.
 */
export async function runControl(gameId: string, action: ControlAction): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: g, error } = await db().from("games").select("*").eq("id", gameId).single();
    if (error) throw error;
    const game = g as GameRow;
    const { rounds, questions, library } = await fetchContext(game);

    if (action === "reset") {
      const { data, error: e } = await db().rpc("reset_game", { p_game_id: game.id });
      if (e) throw e;
      return rpcStatus(data);
    }

    const result = planTransition(machineContext(game, rounds, questions), action);
    if (!result.ok) throw new ApiError(result.error, 409);
    const plan = result.plan;

    let status: unknown;
    if (action === "start") {
      const seeds = buildRounds(game, questions, library);
      const { data, error: e } = await db().rpc("start_game", {
        p_game_id: game.id,
        p_expected_version: game.version,
        p_rounds: seeds,
      });
      if (e) throw e;
      status = data;
    } else {
      if (plan.roundEffect === "open") await assignPlayers(game.id, rounds, plan.roundIndex);
      const { data, error: e } = await db().rpc("apply_transition", {
        p_game_id: game.id,
        p_expected_version: game.version,
        p_state: plan.state,
        p_index: plan.index,
        p_round_index: plan.roundIndex,
        p_round_effect: plan.roundEffect,
      });
      if (e) throw e;
      status = data;
    }
    if (status === "conflict") continue; // someone else changed the game; re-plan
    rpcStatus(status);
    if (plan.roundEffect === "close") await lockPopular(game.id);
    return;
  }
  throw new ApiError("conflict", 409);
}

/**
 * "Random players as answers": picks the players the first time the round
 * opens (the database makes the pick once, at random, among active players).
 */
async function assignPlayers(gameId: string, rounds: RoundRow[], roundIndex: number | null): Promise<void> {
  const r = rounds.find((x) => x.round_index === roundIndex);
  if (!r || r.options_source !== "players" || r.option_player_ids) return;
  const { error } = await db().rpc("assign_player_options", { p_game_id: gameId, p_round_id: r.id });
  if (error) throw error;
}

/**
 * "The crowd decides": once voting on the current question has closed, the
 * most picked answer becomes the right one (the database does the counting,
 * atomically). Called after every close; does nothing for other modes.
 */
export async function lockPopular(gameId: string): Promise<void> {
  const { data: g, error } = await db().from("games").select("id, state, current_index").eq("id", gameId).single();
  if (error) throw error;
  if (g.state === "QUESTION_OPEN") return;
  const { data: r, error: e } = await db()
    .from("rounds")
    .select("id, answer_mode, revealed_at")
    .eq("game_id", gameId)
    .eq("round_index", g.current_index)
    .maybeSingle();
  if (e) throw e;
  if (!r || r.answer_mode !== "popular" || r.revealed_at) return;
  const { error: e2 } = await db().rpc("lock_popular", { p_game_id: gameId, p_round_id: r.id });
  if (e2) throw e2;
}

/** Deletes guests' answers for the current question (only before its reveal). */
export async function deleteCurrentAnswers(game: GameRow) {
  const { data: r, error } = await db()
    .from("rounds")
    .select("id, revealed_at")
    .eq("game_id", game.id)
    .eq("round_index", game.current_index)
    .maybeSingle();
  if (error) throw error;
  if (!r) throw new ApiError("invalid_transition", 409);
  if (r.revealed_at) throw new ApiError("already_revealed", 409);
  const { error: e } = await db().from("answers").delete().eq("round_id", r.id);
  if (e) throw e;
}

export async function birthdayLock(gameId: string, roundId: string, choices: number[]) {
  const { data, error } = await db().rpc("birthday_lock", {
    p_game_id: gameId,
    p_round_id: roundId,
    p_choices: choices,
  });
  if (error) throw error;
  rpcStatus(data);
}

/**
 * Autopilot: applies whatever step is due by itself right now (timer ran
 * out, everyone answered, or a pause on the reveal / results / leaderboard
 * is over), then checks again, so "everyone answered" can run straight
 * through close → reveal. Safe to call any time from anywhere: it only acts
 * when the rules in lib/autopilot.ts say a step is due, and the version check
 * means two callers can never take the same step twice.
 */
export async function runAutopilot(gameId: string): Promise<boolean> {
  let changed = false;
  for (let step = 0; step < 4; step++) {
    const { data: g, error } = await db().from("games").select("*").eq("id", gameId).single();
    if (error) throw error;
    const game = g as GameRow;
    if (game.state === "LOBBY" || game.state === "FINISHED") break;

    const [roundsRes, playersRes] = await Promise.all([
      db().from("rounds").select("*").eq("game_id", game.id).order("round_index"),
      db().from("players").select("id").eq("game_id", game.id).is("kicked_at", null),
    ]);
    if (roundsRes.error) throw roundsRes.error;
    if (playersRes.error) throw playersRes.error;
    const rounds = roundsRes.data as RoundRow[];
    const round = rounds.find((r) => r.round_index === game.current_index);
    const seconds = round ? effectiveSeconds(round.seconds, game.question_seconds) : 0;
    // Nothing is on autopilot or a clock here: don't bother counting answers.
    if (!game.auto_advance && seconds === 0) break;

    let answered = 0;
    const active = new Set((playersRes.data ?? []).map((p) => p.id as string));
    if (round && game.state === "QUESTION_OPEN") {
      const { data: ans, error: e } = await db().from("answers").select("player_id").eq("round_id", round.id);
      if (e) throw e;
      answered = (ans ?? []).filter((a) => active.has(a.player_id as string)).length;
    }

    const action = dueAction({
      state: game.state,
      elapsedMs: Date.now() - new Date(game.state_changed_at).getTime(),
      seconds,
      autoAdvance: game.auto_advance,
      answered,
      eligible: active.size,
    });
    if (!action) break;

    // The machine only needs the questions to plan "start", which autopilot never does.
    const plan = planTransition(machineContext(game, rounds, []), action);
    if (!plan.ok) break;
    if (plan.plan.roundEffect === "open") await assignPlayers(game.id, rounds, plan.plan.roundIndex);
    const { data: status, error: e } = await db().rpc("apply_transition", {
      p_game_id: game.id,
      p_expected_version: game.version,
      p_state: plan.plan.state,
      p_index: plan.plan.index,
      p_round_index: plan.plan.roundIndex,
      p_round_effect: plan.plan.roundEffect,
    });
    if (e) throw e;
    if (status === "conflict") continue; // someone else moved it; look again
    if (status !== "ok") break;
    if (plan.plan.roundEffect === "close") await lockPopular(game.id);
    changed = true;
  }
  return changed;
}

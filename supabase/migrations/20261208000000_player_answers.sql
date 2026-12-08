-- "Random players as answers": the question's answers are players from the
-- game, picked at random when the question first opens. The guests vote and
-- the most voted player is the right answer (the crowd decides).
--   questions.options_source / rounds.options_source: 'fixed' | 'players'
--   For 'players', options hold one placeholder per answer slot (2-4), so the
--   number of slots is the length of options.
--   rounds.option_player_ids: who was picked, in the order of options.

alter table public.questions
  add column options_source text not null default 'fixed' check (options_source in ('fixed', 'players'));

alter table public.rounds
  add column options_source text not null default 'fixed' check (options_source in ('fixed', 'players')),
  add column option_player_ids uuid[];

create or replace function public.start_game(
  p_game_id uuid, p_expected_version bigint, p_rounds jsonb)
returns text
language plpgsql
set search_path = public
as $$
declare
  g public.games%rowtype;
begin
  select * into g from public.games where id = p_game_id for update;
  if not found then return 'game_not_found'; end if;
  if g.version <> p_expected_version then return 'conflict'; end if;
  if g.state <> 'LOBBY' then return 'invalid_transition'; end if;
  if jsonb_array_length(p_rounds) = 0 then return 'no_questions'; end if;

  delete from public.rounds where game_id = p_game_id;

  insert into public.rounds (game_id, round_index, question_id, text, options, photo_path, is_practice, seconds,
                             answer_mode, birthday_choices, birthday_locked_at, options_source)
  select p_game_id,
         (e.ord - 1)::int,
         nullif(e.val ->> 'question_id', '')::uuid,
         e.val ->> 'text',
         array(select jsonb_array_elements_text(e.val -> 'options')),
         nullif(e.val ->> 'photo_path', ''),
         coalesce((e.val ->> 'is_practice')::boolean, false),
         nullif(e.val ->> 'seconds', '')::int,
         coalesce(nullif(e.val ->> 'answer_mode', ''), 'star'),
         case when e.val ->> 'answer_mode' = 'preset'
              then array(select jsonb_array_elements_text(e.val -> 'correct'))::int[] end,
         case when e.val ->> 'answer_mode' = 'preset' then now() end,
         coalesce(nullif(e.val ->> 'options_source', ''), 'fixed')
    from jsonb_array_elements(p_rounds) with ordinality as e(val, ord);

  update public.games
     set state = 'INTRO', current_index = 0, state_changed_at = now(), version = version + 1
   where id = p_game_id;

  return 'ok';
end;
$$;

-- Picks the players for a "players as answers" round, at random among the
-- active players, the first time it opens. Idempotent: once picked, the
-- picks never change (a re-open or a second caller keeps them). With fewer
-- players than slots, everyone who is playing is an answer (at least 2).
create or replace function public.assign_player_options(p_game_id uuid, p_round_id uuid)
returns text
language plpgsql
set search_path = public
as $$
declare
  r public.rounds%rowtype;
  ids uuid[];
  names text[];
begin
  perform 1 from public.games where id = p_game_id for update;
  if not found then return 'game_not_found'; end if;
  select * into r from public.rounds where id = p_round_id and game_id = p_game_id;
  if not found then return 'not_current_round'; end if;
  if r.options_source <> 'players' or r.option_player_ids is not null then return 'ok'; end if;

  select array_agg(id order by ord), array_agg(name order by ord)
    into ids, names
    from (
      select p.id, p.name, row_number() over (order by random()) as ord
        from public.players p
       where p.game_id = p_game_id and p.kicked_at is null
       order by random()
       limit array_length(r.options, 1)
    ) picked;

  if ids is null or array_length(ids, 1) < 2 then return 'not_enough_players'; end if;

  -- (no version bump: the "open" transition that follows bumps it)
  update public.rounds set options = names, option_player_ids = ids where id = r.id;
  return 'ok';
end;
$$;

revoke execute on function public.start_game(uuid, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.start_game(uuid, bigint, jsonb) to service_role;
revoke execute on function public.assign_player_options(uuid, uuid) from public, anon, authenticated;
grant execute on function public.assign_player_options(uuid, uuid) to service_role;

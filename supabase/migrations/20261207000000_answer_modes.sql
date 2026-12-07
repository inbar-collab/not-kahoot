-- Who decides the right answer.
--   'star'    the star answers live on their phone (as before)
--   'preset'  the host marks the right answer(s) when writing the question
--   'popular' the answer most guests pick is the right one
-- The game has a default; a question can override it. When the game starts,
-- each round gets its resolved mode, and preset rounds are locked with their
-- answer right away. Popular rounds are locked when voting closes.

alter table public.games
  add column answer_mode text not null default 'star' check (answer_mode in ('star', 'preset', 'popular'));

alter table public.questions
  add column answer_mode text check (answer_mode is null or answer_mode in ('star', 'preset', 'popular')),
  add column correct int[] check (correct is null or (array_length(correct, 1) between 1 and 4
                                                       and array_position(correct, null) is null));

alter table public.rounds
  add column answer_mode text not null default 'star' check (answer_mode in ('star', 'preset', 'popular'));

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
                             answer_mode, birthday_choices, birthday_locked_at)
  select p_game_id,
         (e.ord - 1)::int,
         nullif(e.val ->> 'question_id', '')::uuid,
         e.val ->> 'text',
         array(select jsonb_array_elements_text(e.val -> 'options')),
         nullif(e.val ->> 'photo_path', ''),
         coalesce((e.val ->> 'is_practice')::boolean, false),
         nullif(e.val ->> 'seconds', '')::int,
         coalesce(nullif(e.val ->> 'answer_mode', ''), 'star'),
         -- a preset round starts with its answer already locked
         case when e.val ->> 'answer_mode' = 'preset'
              then array(select jsonb_array_elements_text(e.val -> 'correct'))::int[] end,
         case when e.val ->> 'answer_mode' = 'preset' then now() end
    from jsonb_array_elements(p_rounds) with ordinality as e(val, ord);

  update public.games
     set state = 'INTRO', current_index = 0, state_changed_at = now(), version = version + 1
   where id = p_game_id;

  return 'ok';
end;
$$;

-- "The crowd decides": once voting has closed, the most picked answer(s)
-- become the right one(s) (all tied answers count). Only active guests'
-- answers count. Moves the game on from "waiting for the star".
create or replace function public.lock_popular(p_game_id uuid, p_round_id uuid)
returns text
language plpgsql
set search_path = public
as $$
declare
  g public.games%rowtype;
  r public.rounds%rowtype;
  top int[];
begin
  select * into g from public.games where id = p_game_id for update;
  if not found then return 'game_not_found'; end if;
  select * into r from public.rounds where id = p_round_id and game_id = p_game_id;
  if not found then return 'not_current_round'; end if;
  if r.answer_mode <> 'popular' then return 'invalid_transition'; end if;
  if r.revealed_at is not null then return 'already_revealed'; end if;
  if g.state = 'QUESTION_OPEN' then return 'voting_open'; end if;

  with counts as (
    select a.choice, count(*) as n
      from public.answers a
      join public.players p on p.id = a.player_id and p.kicked_at is null
     where a.round_id = r.id
     group by a.choice
  )
  select coalesce(array_agg(choice order by choice), '{}')
    into top
    from counts
   where n = (select max(n) from counts);

  update public.rounds set birthday_choices = top, birthday_locked_at = now() where id = r.id;

  if g.state = 'WAITING_FOR_BIRTHDAY' and g.current_index = r.round_index then
    update public.games
       set state = 'QUESTION_CLOSED', state_changed_at = now(), version = version + 1
     where id = g.id;
  else
    update public.games set version = version + 1 where id = g.id;
  end if;
  return 'ok';
end;
$$;

-- The star can only lock rounds in 'star' mode.
create or replace function public.birthday_lock(
  p_game_id uuid, p_round_id uuid, p_choices int[])
returns text
language plpgsql
set search_path = public
as $$
declare
  g public.games%rowtype;
  r public.rounds%rowtype;
  n int;
  clean int[];
begin
  select * into g from public.games where id = p_game_id for update;
  if not found then return 'game_not_found'; end if;
  if g.state not in ('QUESTION_OPEN', 'WAITING_FOR_BIRTHDAY') then return 'not_accepting'; end if;

  select * into r from public.rounds where id = p_round_id and game_id = p_game_id;
  if not found or r.round_index <> g.current_index then return 'not_current_round'; end if;
  if r.birthday_locked_at is not null then return 'already_locked'; end if;
  -- Only the star's own rounds take the star's answer.
  if r.answer_mode <> 'star' then return 'not_accepting'; end if;

  n := array_length(r.options, 1);
  select array_agg(distinct c order by c) into clean from unnest(p_choices) as c;
  if clean is null or array_length(clean, 1) = 0 then return 'invalid_choice'; end if;
  if exists (select 1 from unnest(clean) c where c is null or c < 0 or c >= n) then
    return 'invalid_choice';
  end if;

  update public.rounds
     set birthday_choices = clean, birthday_locked_at = now()
   where id = r.id;

  if g.state = 'WAITING_FOR_BIRTHDAY' then
    update public.games
       set state = 'QUESTION_CLOSED', state_changed_at = now(), version = version + 1
     where id = g.id;
  else
    update public.games set version = version + 1 where id = g.id;
  end if;

  return 'ok';
end;
$$;

revoke execute on function public.start_game(uuid, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.start_game(uuid, bigint, jsonb) to service_role;
revoke execute on function public.lock_popular(uuid, uuid) from public, anon, authenticated;
grant execute on function public.lock_popular(uuid, uuid) to service_role;
revoke execute on function public.birthday_lock(uuid, uuid, int[]) from public, anon, authenticated;
grant execute on function public.birthday_lock(uuid, uuid, int[]) to service_role;

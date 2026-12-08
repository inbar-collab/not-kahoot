-- Points for speed: a right answer earns a base amount plus a bonus that
-- shrinks the longer the guest took (computed from answers.created_at and
-- rounds.opened_at when scores are read). Off by default: +1 per right answer.
alter table public.games
  add column speed_points boolean not null default false;

-- Up to three warm-up (practice) questions per game (the app enforces the
-- limit), instead of exactly one.
drop index if exists public.questions_one_practice;

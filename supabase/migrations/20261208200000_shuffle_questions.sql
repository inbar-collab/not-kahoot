-- Shuffle: the scored questions come in a random order each time the game
-- starts (the app shuffles them before calling start_game; practice stays
-- first). Off by default: the editor's order.
alter table public.games
  add column shuffle_questions boolean not null default false;

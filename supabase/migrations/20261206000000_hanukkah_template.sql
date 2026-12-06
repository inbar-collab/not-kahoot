-- A ninth template: Hanukkah.
alter table public.games drop constraint if exists games_template_check;
alter table public.games add constraint games_template_check check (template in (
  'birthday', 'kids_birthday', 'kids', 'wedding', 'mitzvah', 'baby_shower', 'anniversary', 'hanukkah', 'party'));

-- Svaret om børn sendes først, når to har et sunsetmatch. Køres efter 02_full_design.sql.
create or replace function public.person(p uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'name', name, 'interest', interest, 'age', extract(year from now())::int - birth_year)
    || coalesce(answers - array['seek', 'from', 'to', 'gender', 'lang', 'kid'], '{}'::jsonb)
  from public.profiles where id = p;
$$;
-- Bruges til matches: billede og svaret om børn.
create or replace function public.person_photo(p uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.person(p) || jsonb_build_object('photo', photo, 'kid', answers->>'kid') from public.profiles where id = p;
$$;
-- Bruges under og lige efter en date: billede, men ikke børn.
create or replace function public.meet(p_other uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.person_photo(p_other) - 'kid' where exists (
    select 1 from public.dates where (a = auth.uid() and b = p_other) or (a = p_other and b = auth.uid()));
$$;

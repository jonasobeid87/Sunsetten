-- SunsetTen, anden del: hele designet. Køres efter setup.sql.
alter table public.profiles alter column interest set default 0,
  add column answers jsonb check (octet_length(answers::text) < 3000),
  add column photo text check (length(photo) < 60000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$');
alter table public.queue add column met uuid[] not null default '{}';
alter table public.messages add column kind text not null default 'text' check (kind in ('text', 'call'));
grant insert (kind) on public.messages to authenticated;

-- what er enten en aftenrunde (r:2026-12-17) eller et tema (t:ski)
create table public.signups (
  user_id uuid not null references public.profiles (id) on delete cascade,
  what text not null check (what ~ '^(r:\d{4}-\d\d-\d\d|t:[a-zæøå0-9]{2,12})$'),
  created_at timestamptz not null default now(),
  primary key (user_id, what)
);
create index on public.signups (what);
create table public.suggestions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 2 and 60),
  created_at timestamptz not null default now()
);
create index on public.suggestions (user_id);
alter table public.signups enable row level security;
alter table public.suggestions enable row level security;
revoke all on public.signups, public.suggestions from anon, authenticated;

-- Det andre må se. Hvem man søger, og hvilken alder, bliver på serveren.
create or replace function public.person(p uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'name', name, 'interest', interest, 'age', extract(year from now())::int - birth_year)
    || coalesce(answers - array['seek', 'from', 'to', 'gender', 'lang'], '{}'::jsonb)
  from public.profiles where id = p;
$$;
create function public.person_photo(p uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.person(p) || jsonb_build_object('photo', (select photo from public.profiles where id = p));
$$;
-- Billedet ses kun af dem, man har været på date med.
create function public.meet(p_other uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.person_photo(p_other) where exists (
    select 1 from public.dates where (a = auth.uid() and b = p_other) or (a = p_other and b = auth.uid()));
$$;

create function public.save_me(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); y int := (p->>'year')::int; ans jsonb;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if extract(year from now())::int - y < 19 then raise exception 'too_young'; end if;
  select jsonb_object_agg(key, value) into ans from jsonb_each(p)
    where key in ('land', 'region', 'city', 'lang', 'gender', 'seek', 'from', 'to', 'job', 'goal', 'kid', 'top', 'van', 'mil', 'zom', 'tal');
  insert into public.profiles (id, name, birth_year, answers, photo) values (me, trim(p->>'name'), y, ans, nullif(p->>'photo', ''))
  on conflict (id) do update set name = excluded.name, birth_year = excluded.birth_year, answers = excluded.answers, photo = excluded.photo;
end $$;
create function public.my_account() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(answers, '{}'::jsonb) || jsonb_build_object('id', id, 'name', name, 'year', birth_year, 'photo', photo, 'done', answers is not null)
  from public.profiles where id = auth.uid();
$$;

-- Passer to mennesker til hinanden? Skal gælde begge veje.
create function public.wants(x public.profiles, y public.profiles) returns boolean
language sql stable set search_path = '' as $$
  select case x.answers->>'seek' when 'Kvinder' then y.answers->>'gender' = 'Kvinde' when 'Mænd' then y.answers->>'gender' = 'Mand' else true end
    and extract(year from now())::int - y.birth_year between coalesce((x.answers->>'from')::int, 18) and coalesce((x.answers->>'to')::int, 120)
    and x.answers->>'lang' is not distinct from y.answers->>'lang';
$$;
-- Under test må alle møde alle, men dem der passer bedst kommer først. Sættes til true før lancering.
create function public.strict_matching() returns boolean language sql immutable set search_path = '' as 'select false';

create function public.join_round(p_met uuid[] default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles; d public.dates; other uuid;
begin
  select * into me from public.profiles where id = auth.uid();
  if not found then raise exception 'no_profile'; end if;
  perform pg_advisory_xact_lock(731010);
  select * into d from public.dates x
    where me.id in (x.a, x.b) and not x.cancelled
      and (case when me.id = x.a then x.vote_a else x.vote_b end) is null
      and case when x.starts_at is null then x.created_at > now() - interval '40 seconds'
          else now() < x.starts_at + make_interval(secs => public.date_seconds() + public.vote_seconds()) end
    order by x.created_at desc limit 1;
  if found then return jsonb_build_object('date', public.date_json(d, me.id)); end if;
  insert into public.queue (user_id, met) values (me.id, p_met) on conflict (user_id) do update set seen_at = now(), met = excluded.met;
  delete from public.queue where seen_at < now() - interval '10 seconds';
  select q.user_id into other from public.queue q join public.profiles o on o.id = q.user_id
    where q.user_id <> me.id and q.user_id <> all (p_met) and me.id <> all (q.met)
      and not exists (select 1 from public.blocks k where (k.blocker = me.id and k.blocked = q.user_id) or (k.blocker = q.user_id and k.blocked = me.id))
      and (not public.strict_matching() or (public.wants(me, o) and public.wants(o, me)))
    order by (public.wants(me, o) and public.wants(o, me)) desc nulls last,
      (me.answers->>'city' = o.answers->>'city') desc nulls last, (me.answers->>'region' = o.answers->>'region') desc nulls last,
      (me.answers->>'land' = o.answers->>'land') desc nulls last, q.joined_at
    limit 1;
  if other is null then return jsonb_build_object('waiting', (select count(*) from public.queue)); end if;
  delete from public.queue where user_id in (me.id, other);
  insert into public.dates (a, b) values (other, me.id) returning * into d;
  return jsonb_build_object('date', public.date_json(d, me.id));
end $$;

-- Rundens sunsetmatches. pending er dates, hvor den anden stadig kan nå at svare.
create function public.round_results(p_dates uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'pending', count(*) filter (where not d.cancelled and (d.vote_a is null or d.vote_b is null)
      and now() < d.starts_at + make_interval(secs => public.date_seconds() + public.vote_seconds() + 2)),
    'matches', coalesce(jsonb_agg(m.id order by d.created_at) filter (where d.vote_a and d.vote_b and m.id is not null), '[]'::jsonb))
  from public.dates d left join public.matches m on m.a = least(d.a, d.b) and m.b = greatest(d.a, d.b) and not m.closed
  where d.id = any (p_dates) and auth.uid() in (d.a, d.b);
$$;

create or replace function public.my_matches() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.j order by x.t desc), '[]'::jsonb) from (
    select coalesce(l.created_at, m.created_at) as t, jsonb_build_object(
      'id', m.id, 'other', public.person_photo(case when m.a = auth.uid() then m.b else m.a end), 'created_at', m.created_at,
      'seen', case when m.a = auth.uid() then m.read_b else m.read_a end,
      'last', l.body, 'kind', l.kind, 'at', l.created_at, 'mine', l.sender = auth.uid(),
      'unread', (select count(*) from public.messages u where u.match_id = m.id and u.sender <> auth.uid()
                 and u.created_at > case when m.a = auth.uid() then m.read_a else m.read_b end)) as j
    from public.matches m
    left join lateral (select body, kind, sender, created_at from public.messages where match_id = m.id order by id desc limit 1) l on true
    where auth.uid() in (m.a, m.b) and not m.closed) x;
$$;

-- Tilmeldinger. Tæller kun antal, aldrig navne.
create function public.signup(p_what text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_on then insert into public.signups (user_id, what) values (auth.uid(), p_what) on conflict do nothing;
  else delete from public.signups where user_id = auth.uid() and what = p_what; end if;
end $$;
create function public.overview(p_round text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (select answers from public.profiles where id = auth.uid()),
  r as (select p.answers as o, me.answers as m from public.signups s join public.profiles p on p.id = s.user_id cross join me where s.what = p_round)
  select jsonb_build_object(
    'levels', (select jsonb_build_array(
      count(*) filter (where o->>'land' = m->>'land'),
      count(*) filter (where o->>'land' = m->>'land' and o->>'region' = m->>'region'),
      count(*) filter (where o->>'land' = m->>'land' and o->>'city' = m->>'city')) from r),
    'themes', (select coalesce(jsonb_object_agg(substr(what, 3), n), '{}'::jsonb) from (select what, count(*) n from public.signups where what like 't:%' group by what) t),
    'mine', (select coalesce(jsonb_agg(what), '[]'::jsonb) from public.signups where user_id = auth.uid()));
$$;
create function public.suggest(p_body text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.suggestions where user_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then raise exception 'too_many'; end if;
  insert into public.suggestions (user_id, body) values (auth.uid(), trim(p_body));
end $$;

-- Samme lukkede kanal bruges til videoopkald mellem to, der har et sunsetmatch.
create or replace function public.can_signal(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.dates d
      where topic = 'date:' || d.id::text and auth.uid() in (d.a, d.b) and not d.cancelled and d.created_at > now() - interval '5 minutes')
    or exists (select 1 from public.matches m
      where topic = 'call:' || m.id::text and auth.uid() in (m.a, m.b) and not m.closed);
$$;

revoke execute on all functions in schema public from public, anon;
revoke execute on function public.person(uuid), public.person_photo(uuid), public.wants(public.profiles, public.profiles), public.strict_matching(), public.date_json(public.dates, uuid) from authenticated;
grant execute on function public.meet(uuid), public.save_me(jsonb), public.my_account(), public.join_round(uuid[]), public.round_results(uuid[]),
  public.signup(text, boolean), public.overview(text), public.suggest(text) to authenticated;

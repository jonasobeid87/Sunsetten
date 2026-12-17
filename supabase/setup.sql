-- SunsetTen, første version. Kør hele filen én gang i Supabase: SQL Editor, New query, Run.
-- Alt vigtigt afgøres her på serveren: hvem der mødes, hvornår solen går ned, og om det er et sunsetmatch.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 24),
  birth_year int not null check (birth_year between 1900 and 2100),
  interest int not null check (interest between 0 and 11),
  created_at timestamptz not null default now()
);
create table public.queue (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
create table public.dates (
  id uuid primary key default gen_random_uuid(),
  a uuid not null references public.profiles (id) on delete cascade,
  b uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  ready_a boolean not null default false,
  ready_b boolean not null default false,
  starts_at timestamptz,
  vote_a boolean,
  vote_b boolean,
  cancelled boolean not null default false,
  check (a <> b)
);
create index on public.dates (a, created_at desc);
create index on public.dates (b, created_at desc);
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  a uuid not null references public.profiles (id) on delete cascade,
  b uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  read_a timestamptz not null default now(),
  read_b timestamptz not null default now(),
  closed boolean not null default false,
  unique (a, b),
  check (a < b)
);
create index on public.matches (b);
create table public.messages (
  id bigint generated always as identity primary key,
  match_id uuid not null references public.matches (id) on delete cascade,
  sender uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index on public.messages (match_id, id);
create table public.blocks (
  blocker uuid not null references public.profiles (id) on delete cascade,
  blocked uuid not null references public.profiles (id) on delete cascade,
  reported boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);

-- Ingen kan læse eller skrive direkte i tabellerne, undtagen beskeder i egne sunsetmatches.
alter table public.profiles enable row level security;
alter table public.queue enable row level security;
alter table public.dates enable row level security;
alter table public.matches enable row level security;
alter table public.messages enable row level security;
alter table public.blocks enable row level security;
revoke all on public.profiles, public.queue, public.dates, public.matches, public.messages, public.blocks from anon, authenticated;
grant select on public.messages to authenticated;
grant insert (match_id, body) on public.messages to authenticated;

-- Hjælpefunktioner
create function public.date_seconds() returns int language sql immutable set search_path = '' as 'select 60';
create function public.vote_seconds() returns int language sql immutable set search_path = '' as 'select 6';

create function public.in_match(m uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.matches where id = m and not closed and auth.uid() in (a, b));
$$;
create function public.can_signal(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.dates d
    where topic = 'date:' || d.id::text and auth.uid() in (d.a, d.b)
      and not d.cancelled and d.created_at > now() - interval '5 minutes');
$$;

create policy "læs beskeder i egne matches" on public.messages for select to authenticated
  using (public.in_match(match_id));
create policy "skriv beskeder i egne matches" on public.messages for insert to authenticated
  with check (sender = (select auth.uid()) and public.in_match(match_id));

-- Kun de to på daten kan bruge kanalen, der forbinder videoen.
create policy "modtag i egen date" on realtime.messages for select to authenticated
  using (extension = 'broadcast' and public.can_signal((select realtime.topic())));
create policy "send i egen date" on realtime.messages for insert to authenticated
  with check (extension = 'broadcast' and public.can_signal((select realtime.topic())));

create function public.person(p uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'name', name, 'interest', interest,
    'age', extract(year from now())::int - birth_year) from public.profiles where id = p;
$$;

create function public.date_json(d public.dates, me uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  ends timestamptz := d.starts_at + make_interval(secs => public.date_seconds());
  until timestamptz := d.starts_at + make_interval(secs => public.date_seconds() + public.vote_seconds());
  both_in boolean := d.vote_a is not null and d.vote_b is not null;
  st text;
  other uuid := case when me = d.a then d.b else d.a end;
begin
  st := case
    when d.cancelled then 'cancelled'
    when d.starts_at is null then case when d.created_at < now() - interval '40 seconds' then 'cancelled' else 'connecting' end
    when now() < ends then 'live'
    when both_in or now() > until + interval '2 seconds' then 'done'
    else 'vote' end;
  return jsonb_build_object(
    'id', d.id, 'role', case when me = d.a then 'a' else 'b' end, 'status', st,
    'now', extract(epoch from clock_timestamp()) * 1000,
    'starts_at', extract(epoch from d.starts_at) * 1000,
    'ends_at', extract(epoch from ends) * 1000,
    'vote_until', extract(epoch from until) * 1000,
    'other', public.person(other),
    'match_id', case when st = 'done' and d.vote_a and d.vote_b then
      (select id from public.matches where a = least(d.a, d.b) and b = greatest(d.a, d.b) and not closed) end);
end $$;

-- Det appen kalder
create function public.save_profile(p_name text, p_birth_year int, p_interest int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  -- Kun årstal kendes, så man skal med sikkerhed være fyldt 18.
  if extract(year from now())::int - p_birth_year < 19 then raise exception 'too_young'; end if;
  insert into public.profiles (id, name, birth_year, interest) values (me, trim(p_name), p_birth_year, p_interest)
  on conflict (id) do update set name = excluded.name, birth_year = excluded.birth_year, interest = excluded.interest;
  return public.person(me);
end $$;

create function public.my_profile() returns jsonb
language sql stable security definer set search_path = '' as $$ select public.person(auth.uid()); $$;

-- Kaldes hvert andet sekund, mens man venter. Giver en date, når der er en anden klar.
create function public.join_queue() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); d public.dates; other uuid;
begin
  if not exists (select 1 from public.profiles where id = me) then raise exception 'no_profile'; end if;
  perform pg_advisory_xact_lock(731010);
  select * into d from public.dates x
    where me in (x.a, x.b) and not x.cancelled
      and (case when me = x.a then x.vote_a else x.vote_b end) is null
      and case when x.starts_at is null then x.created_at > now() - interval '40 seconds'
          else now() < x.starts_at + make_interval(secs => public.date_seconds() + public.vote_seconds()) end
    order by x.created_at desc limit 1;
  if found then return public.date_json(d, me); end if;
  insert into public.queue (user_id) values (me) on conflict (user_id) do update set seen_at = now();
  delete from public.queue where seen_at < now() - interval '10 seconds';
  select q.user_id into other from public.queue q
    where q.user_id <> me and not exists (
      select 1 from public.blocks k where (k.blocker = me and k.blocked = q.user_id) or (k.blocker = q.user_id and k.blocked = me))
    order by q.joined_at limit 1;
  if other is null then return null; end if;
  delete from public.queue where user_id in (me, other);
  insert into public.dates (a, b) values (other, me) returning * into d;
  return public.date_json(d, me);
end $$;

create function public.leave_queue() returns void
language sql security definer set search_path = '' as $$ delete from public.queue where user_id = auth.uid(); $$;

-- Solen starter først, når begge kan se hinanden.
create function public.date_ready(p_date uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); d public.dates;
begin
  select * into d from public.dates where id = p_date and me in (a, b) for update;
  if not found then raise exception 'not_your_date'; end if;
  if not d.cancelled and d.starts_at is null then
    update public.dates set ready_a = ready_a or me = a, ready_b = ready_b or me = b where id = d.id returning * into d;
    if d.ready_a and d.ready_b then
      update public.dates set starts_at = now() + interval '2 seconds' where id = d.id returning * into d;
    end if;
  end if;
  return public.date_json(d, me);
end $$;

create function public.date_state(p_date uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d public.dates;
begin
  select * into d from public.dates where id = p_date and auth.uid() in (a, b);
  if not found then raise exception 'not_your_date'; end if;
  return public.date_json(d, auth.uid());
end $$;

create function public.leave_date(p_date uuid) returns void
language sql security definer set search_path = '' as $$
  update public.dates set cancelled = true where id = p_date and auth.uid() in (a, b)
    and (starts_at is null or now() < starts_at + make_interval(secs => public.date_seconds() - 1));
$$;

create function public.vote(p_date uuid, p_yes boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); d public.dates; ends timestamptz;
begin
  select * into d from public.dates where id = p_date and me in (a, b) for update;
  if not found then raise exception 'not_your_date'; end if;
  ends := d.starts_at + make_interval(secs => public.date_seconds());
  if d.cancelled or d.starts_at is null or now() < ends - interval '1 second' then raise exception 'too_early'; end if;
  if now() <= ends + make_interval(secs => public.vote_seconds() + 2)
     and (case when me = d.a then d.vote_a else d.vote_b end) is null then
    update public.dates set vote_a = case when me = a then p_yes else vote_a end,
                            vote_b = case when me = b then p_yes else vote_b end where id = d.id returning * into d;
    if d.vote_a and d.vote_b then
      insert into public.matches (a, b) values (least(d.a, d.b), greatest(d.a, d.b)) on conflict (a, b) do nothing;
    end if;
  end if;
  return public.date_json(d, me);
end $$;

create function public.my_matches() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.j order by x.t desc), '[]'::jsonb) from (
    select coalesce(l.created_at, m.created_at) as t, jsonb_build_object(
      'id', m.id, 'other', public.person(case when m.a = auth.uid() then m.b else m.a end),
      'last', l.body, 'mine', l.sender = auth.uid(),
      'unread', (select count(*) from public.messages u where u.match_id = m.id and u.sender <> auth.uid()
                 and u.created_at > case when m.a = auth.uid() then m.read_a else m.read_b end)) as j
    from public.matches m
    left join lateral (select body, sender, created_at from public.messages where match_id = m.id order by id desc limit 1) l on true
    where auth.uid() in (m.a, m.b) and not m.closed) x;
$$;

create function public.mark_read(p_match uuid) returns void
language sql security definer set search_path = '' as $$
  update public.matches set read_a = case when a = auth.uid() then now() else read_a end,
                            read_b = case when b = auth.uid() then now() else read_b end
  where id = p_match and auth.uid() in (a, b);
$$;

-- Fjerner matchet og sikrer, at I aldrig mødes igen. Kan kun bruges mod en, man har mødt.
create function public.block_user(p_other uuid, p_report boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if not exists (select 1 from public.dates where (a = me and b = p_other) or (a = p_other and b = me)) then raise exception 'not_met'; end if;
  insert into public.blocks (blocker, blocked, reported) values (me, p_other, p_report)
    on conflict (blocker, blocked) do update set reported = public.blocks.reported or excluded.reported;
  update public.matches set closed = true where a = least(me, p_other) and b = greatest(me, p_other);
  update public.dates set cancelled = true where ((a = me and b = p_other) or (a = p_other and b = me)) and (vote_a is null or vote_b is null);
end $$;

-- Apple og Google kræver, at man kan slette sin konto i appen.
create function public.delete_me() returns void
language sql security definer set search_path = '' as $$ delete from auth.users where id = auth.uid(); $$;

-- Kun indloggede må kalde appens funktioner. Hjælpefunktionerne er lukkede.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.in_match(uuid), public.can_signal(text), public.save_profile(text, int, int), public.my_profile(),
  public.join_queue(), public.leave_queue(), public.date_ready(uuid), public.date_state(uuid), public.leave_date(uuid),
  public.vote(uuid, boolean), public.my_matches(), public.mark_read(uuid), public.block_user(uuid, boolean), public.delete_me() to authenticated;

-- Nye beskeder sendes direkte til telefonerne.
alter publication supabase_realtime add table public.messages;

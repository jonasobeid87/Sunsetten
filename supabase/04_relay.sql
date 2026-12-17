-- Kun den, der står i kø, er på en date eller har et sunsetmatch, får adgang til videoserveren.
create or replace function public.may_relay() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.queue where user_id = auth.uid())
    or exists (select 1 from public.dates where auth.uid() in (a, b) and not cancelled and created_at > now() - interval '5 minutes')
    or exists (select 1 from public.matches where auth.uid() in (a, b) and not closed);
$$;
revoke execute on function public.may_relay() from public, anon;
grant execute on function public.may_relay() to authenticated;

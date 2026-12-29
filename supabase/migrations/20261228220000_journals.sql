create table public.journals (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null default 1 check (revision > 0),
  book jsonb not null check (jsonb_typeof(book) = 'object')
);
alter table public.journals enable row level security;
revoke all on public.journals from anon, public;
grant select, insert, update on public.journals to authenticated;
create policy "Own journal" on public.journals for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- O‘qish bo‘limi uchun migratsiya. Supabase SQL Editor'da BIR MARTA ishga tushiring.
alter table public.xp_events drop constraint if exists xp_events_kind_check;
alter table public.xp_events add constraint xp_events_kind_check
  check (kind in ('lesson', 'review', 'grammar', 'listening', 'test', 'reading'));

create table if not exists public.reading_results (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  text_id text not null,
  score int not null,
  total int not null,
  created_at timestamptz not null default now()
);
create index if not exists reading_results_user_idx on public.reading_results (user_id, text_id);
alter table public.reading_results enable row level security;
drop policy if exists rr_select on public.reading_results;
drop policy if exists rr_insert on public.reading_results;
create policy rr_select on public.reading_results for select to authenticated using (user_id = auth.uid());
create policy rr_insert on public.reading_results for insert to authenticated with check (user_id = auth.uid());

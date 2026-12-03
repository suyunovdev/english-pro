-- English Pro — baza sxemasi.
-- Supabase → SQL Editor'da bir marta ishga tushiring, keyin seed.sql ni.

-- ============ Jadvallar ============

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '',
  role text not null default 'student' check (role in ('student', 'teacher', 'admin')),
  lang text not null default 'uz' check (lang in ('uz', 'ru')),
  daily_goal int not null default 20 check (daily_goal between 5 and 120),
  placement jsonb,
  created_at timestamptz not null default now()
);

create table public.words (
  id bigint generated always as identity primary key,
  word text not null unique,
  rank int not null,
  pos text not null default '',
  level text not null default 'A1',
  uz text not null,
  ru text not null,
  example text not null default '',
  example2 text not null default ''
);
alter table public.words add column if not exists example2 text not null default '';
create index words_rank_idx on public.words (rank);

create table public.user_words (
  user_id uuid not null references public.profiles on delete cascade,
  word_id bigint not null references public.words on delete cascade,
  stage int not null default 1 check (stage between 0 and 6),
  due timestamptz not null default now(),
  correct int not null default 0,
  wrong int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, word_id)
);
create index user_words_due_idx on public.user_words (user_id, due);

create table public.xp_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  amount numeric(6, 2) not null check (amount > 0 and amount <= 20),
  kind text not null check (kind in ('lesson', 'review', 'grammar', 'listening', 'test', 'reading')),
  created_at timestamptz not null default now()
);
create index xp_events_user_idx on public.xp_events (user_id, created_at);

create table public.reading_results (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  text_id text not null,
  score int not null,
  total int not null,
  created_at timestamptz not null default now()
);
create index reading_results_user_idx on public.reading_results (user_id, text_id);

create table public.grammar_topics (
  id bigint generated always as identity primary key,
  ord int not null,
  level text not null default 'A1',
  title_uz text not null,
  title_ru text not null,
  explain_uz text not null,
  explain_ru text not null
);

create table public.grammar_questions (
  id bigint generated always as identity primary key,
  topic_id bigint not null references public.grammar_topics on delete cascade,
  ord int not null default 0,
  prompt text not null,
  options jsonb not null,
  answer int not null,
  explain_uz text not null default '',
  explain_ru text not null default ''
);

create table public.grammar_results (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  topic_id bigint not null references public.grammar_topics on delete cascade,
  score int not null,
  total int not null,
  created_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique,
  teacher_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- ============ Yordamchi funksiyalar ============

-- Yangi foydalanuvchi ro‘yxatdan o‘tganda profil yaratadi.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('teacher', 'admin'));
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

create function public.is_group_teacher(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from groups where id = gid and teacher_id = auth.uid()) or public.is_admin();
$$;

create function public.is_group_member(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = gid and user_id = auth.uid());
$$;

-- O‘qituvchi o‘z guruhidagi o‘quvchini ko‘ra oladimi.
create function public.teaches(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from group_members m join groups g on g.id = m.group_id
    where m.user_id = uid and g.teacher_id = auth.uid()
  );
$$;

-- ============ RLS ============

alter table public.profiles enable row level security;
alter table public.words enable row level security;
alter table public.user_words enable row level security;
alter table public.xp_events enable row level security;
alter table public.grammar_topics enable row level security;
alter table public.grammar_questions enable row level security;
alter table public.grammar_results enable row level security;
alter table public.reading_results enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;

-- profiles: o‘zini ko‘radi va tahrirlaydi; rolni o‘zgartira olmaydi (ustun darajasidagi ruxsat).
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.teaches(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, lang, daily_goal, placement) on public.profiles to authenticated;

-- kontent: hamma o‘qiydi, faqat o‘qituvchi/admin yozadi.
create policy words_select on public.words for select to authenticated using (true);
create policy words_write on public.words for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy gt_select on public.grammar_topics for select to authenticated using (true);
create policy gt_write on public.grammar_topics for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy gq_select on public.grammar_questions for select to authenticated using (true);
create policy gq_write on public.grammar_questions for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- progress: faqat o‘ziniki.
create policy uw_own on public.user_words for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy xp_select on public.xp_events for select to authenticated using (user_id = auth.uid());
create policy xp_insert on public.xp_events for insert to authenticated with check (user_id = auth.uid());
create policy gr_select on public.grammar_results for select to authenticated using (user_id = auth.uid());
create policy gr_insert on public.grammar_results for insert to authenticated with check (user_id = auth.uid());
create policy rr_select on public.reading_results for select to authenticated using (user_id = auth.uid());
create policy rr_insert on public.reading_results for insert to authenticated with check (user_id = auth.uid());

-- guruhlar.
create policy groups_select on public.groups for select to authenticated
  using (teacher_id = auth.uid() or public.is_admin() or public.is_group_member(id));
create policy groups_insert on public.groups for insert to authenticated
  with check (public.is_staff() and teacher_id = auth.uid());
create policy groups_delete on public.groups for delete to authenticated
  using (teacher_id = auth.uid() or public.is_admin());
create policy gm_select on public.group_members for select to authenticated
  using (user_id = auth.uid() or public.is_group_teacher(group_id));
create policy gm_delete on public.group_members for delete to authenticated
  using (user_id = auth.uid() or public.is_group_teacher(group_id));
-- group_members'ga qo‘shish faqat join_group() orqali.

-- ============ RPC ============

-- O‘quvchi guruhga kod orqali qo‘shiladi.
create function public.join_group(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare g groups;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into g from groups where code = upper(trim(p_code));
  if not found then return null; end if;
  insert into group_members (group_id, user_id) values (g.id, auth.uid())
  on conflict do nothing;
  return g.name;
end $$;

-- Hafta reytingi: shu haftada eng ko‘p XP to‘plagan 20 kishi + o‘zi.
create function public.weekly_board()
returns table (user_id uuid, full_name text, xp_week numeric, words_learned bigint, is_me boolean)
language sql stable security definer set search_path = public as $$
  with wk as (
    select date_trunc('week', now() at time zone 'Asia/Tashkent') at time zone 'Asia/Tashkent' as start
  ), rows as (
    select p.id as user_id, p.full_name,
      coalesce((select sum(x.amount) from xp_events x, wk where x.user_id = p.id and x.created_at >= wk.start), 0) as xp_week,
      (select count(*) from user_words w where w.user_id = p.id and w.stage >= 1) as words_learned,
      p.id = auth.uid() as is_me
    from profiles p
    where p.role = 'student' or p.id = auth.uid()
  ), ranked as (
    select *, row_number() over (order by xp_week desc, words_learned desc) as rn from rows
  )
  select user_id, full_name, xp_week, words_learned, is_me from ranked
  where auth.uid() is not null and (rn <= 20 or is_me)
  order by rn;
$$;

-- O‘qituvchi paneli: guruh o‘quvchilarining progressi.
create function public.group_progress(p_group uuid)
returns table (user_id uuid, full_name text, level text, words_learned bigint, due_now bigint,
               xp_week numeric, xp_total numeric, last_active timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_group_teacher(p_group) then raise exception 'forbidden'; end if;
  return query
  select p.id, p.full_name, p.placement ->> 'level',
    (select count(*) from user_words w where w.user_id = p.id and w.stage >= 1),
    (select count(*) from user_words w where w.user_id = p.id and w.stage >= 1 and w.due <= now()),
    coalesce((select sum(x.amount) from xp_events x where x.user_id = p.id
              and x.created_at >= date_trunc('week', now() at time zone 'Asia/Tashkent') at time zone 'Asia/Tashkent'), 0),
    coalesce((select sum(x.amount) from xp_events x where x.user_id = p.id), 0),
    (select max(x.created_at) from xp_events x where x.user_id = p.id)
  from group_members m join profiles p on p.id = m.user_id
  where m.group_id = p_group
  order by 6 desc, 4 desc;
end $$;

revoke execute on function public.join_group(text), public.weekly_board(), public.group_progress(uuid) from public, anon;
grant execute on function public.join_group(text), public.weekly_board(), public.group_progress(uuid) to authenticated;

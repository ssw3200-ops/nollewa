-- 005: 관리자 숨김 목록(실시간 적용). 2026-12-08 Supabase에 적용 완료.
create table if not exists public.app_admins(uid uuid primary key references auth.users(id) on delete cascade, created_at timestamptz default now());
alter table public.app_admins enable row level security;
create policy "admins read self" on public.app_admins for select to authenticated using (uid = auth.uid());
-- 관리자 등록: insert into public.app_admins(uid) values ('<카카오 로그인 사용자 uid>');

create table if not exists public.hidden_items(k text primary key, created_at timestamptz default now());
alter table public.hidden_items enable row level security;
create policy "hidden read all" on public.hidden_items for select to anon, authenticated using (true);
create policy "hidden admin insert" on public.hidden_items for insert to authenticated with check (exists(select 1 from public.app_admins a where a.uid = auth.uid()));
create policy "hidden admin delete" on public.hidden_items for delete to authenticated using (exists(select 1 from public.app_admins a where a.uid = auth.uid()));
grant select on public.hidden_items to anon, authenticated;
grant insert, delete on public.hidden_items to authenticated;
grant select on public.app_admins to authenticated;

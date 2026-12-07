-- 놀러와 Supabase 스키마
-- Supabase 대시보드 > SQL Editor 에 전체를 붙여 넣고 Run 하면 됩니다. (여러 번 실행해도 안전)
-- 구조: 테이블은 외부에서 직접 못 건드리고(RLS), 아래 함수(RPC)로만 읽고 씁니다.

create extension if not exists pgcrypto with schema extensions;

-- 1) 테이블 ------------------------------------------------------------
create table if not exists public.parties (
  id          text primary key,
  edit_token  text not null,                       -- 만든 사람만 아는 수정 키
  data        jsonb not null,                      -- 초대장 디자인·정보 전체
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.rsvps (
  party_id    text not null references public.parties(id) on delete cascade,
  guest_token text not null,                       -- 손님 브라우저마다 하나
  name        text not null check (char_length(name) between 1 and 12),
  status      text not null check (status in ('yes','maybe','no')),
  updated_at  timestamptz not null default now(),
  primary key (party_id, guest_token)
);

create table if not exists public.comments (
  id          bigserial primary key,
  party_id    text not null references public.parties(id) on delete cascade,
  guest_token text not null,
  name        text not null check (char_length(name) between 1 and 12),
  body        text not null check (char_length(body) between 1 and 60),
  created_at  timestamptz not null default now()
);
create index if not exists comments_party_idx on public.comments(party_id, created_at);

alter table public.parties  enable row level security;
alter table public.rsvps    enable row level security;
alter table public.comments enable row level security;
revoke all on public.parties, public.rsvps, public.comments from anon, authenticated;

-- 2) 함수(RPC) ---------------------------------------------------------
create or replace function public.nw_new_id() returns text
language sql volatile set search_path = public, extensions as $$
  select string_agg(substr('abcdefghjkmnpqrstuvwxyz23456789', (get_byte(gen_random_bytes(1),0) % 31) + 1, 1), '')
  from generate_series(1, 8)
$$;

-- 초대장 만들기 → {id, token}
create or replace function public.create_party(p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_id text; v_tok text;
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 60000 then
    raise exception 'invalid data';
  end if;
  loop
    v_id := nw_new_id();
    exit when not exists (select 1 from parties where id = v_id);
  end loop;
  v_tok := encode(gen_random_bytes(18), 'hex');
  insert into parties(id, edit_token, data) values (v_id, v_tok, p_data);
  return jsonb_build_object('id', v_id, 'token', v_tok);
end $$;

-- 초대장 수정 (수정 키가 맞을 때만)
create or replace function public.update_party(p_id text, p_token text, p_data jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 60000 then
    raise exception 'invalid data';
  end if;
  update parties set data = p_data, updated_at = now() where id = p_id and edit_token = p_token;
  return found;
end $$;

-- 초대장 + 응답 + 댓글 읽기 (수정 키·손님 키는 절대 안 내보냄)
create or replace function public.get_party(p_id text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id,
    'data', p.data,
    'rsvps', coalesce((select jsonb_agg(jsonb_build_object('name', r.name, 'status', r.status) order by r.updated_at)
                       from rsvps r where r.party_id = p.id), '[]'::jsonb),
    'comments', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'body', c.body, 'at', c.created_at) order by c.created_at)
                          from (select * from comments where party_id = p.id order by created_at desc limit 200) c), '[]'::jsonb)
  )
  from parties p where p.id = p_id
$$;

-- 참석 응답 (같은 손님은 덮어쓰기, status null 이면 취소)
create or replace function public.set_rsvp(p_id text, p_guest text, p_name text, p_status text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from parties where id = p_id) then return false; end if;
  if char_length(coalesce(p_guest,'')) < 16 then raise exception 'invalid guest'; end if;
  if p_status is null then
    delete from rsvps where party_id = p_id and guest_token = p_guest;
  else
    insert into rsvps(party_id, guest_token, name, status) values (p_id, p_guest, trim(p_name), p_status)
    on conflict (party_id, guest_token) do update set name = excluded.name, status = excluded.status, updated_at = now();
  end if;
  return true;
end $$;

-- 댓글 (손님 1명당 초대장 하나에 20개까지)
create or replace function public.add_comment(p_id text, p_guest text, p_name text, p_body text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from parties where id = p_id) then return false; end if;
  if char_length(coalesce(p_guest,'')) < 16 then raise exception 'invalid guest'; end if;
  if (select count(*) from comments where party_id = p_id and guest_token = p_guest) >= 20 then
    raise exception 'too many comments';
  end if;
  insert into comments(party_id, guest_token, name, body) values (p_id, p_guest, trim(p_name), trim(p_body));
  return true;
end $$;

revoke all on function public.nw_new_id() from public, anon, authenticated;
grant execute on function public.create_party(jsonb)                  to anon, authenticated;
grant execute on function public.update_party(text, text, jsonb)      to anon, authenticated;
grant execute on function public.get_party(text)                      to anon, authenticated;
grant execute on function public.set_rsvp(text, text, text, text)     to anon, authenticated;
grant execute on function public.add_comment(text, text, text, text)  to anon, authenticated;

-- 3) 사진·영상 저장소 ---------------------------------------------------
-- (로컬 테스트용 Postgres 에는 storage 스키마가 없어서 건너뜁니다)
do $$ begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('media', 'media', true, 31457280,
            array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime','video/webm'])
    on conflict (id) do nothing;
    if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'nollewa media upload') then
      create policy "nollewa media upload" on storage.objects
        for insert to anon, authenticated with check (bucket_id = 'media');
    end if;
  end if;
end $$;

-- 4) 002: 모임 스티커 (002_rsvp_sticker.sql 과 같은 내용) --------------

alter table public.rsvps add column if not exists sticker text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'rsvps_sticker_check') then
    alter table public.rsvps add constraint rsvps_sticker_check
      check (sticker is null or sticker in ('photo','eat','stay'));
  end if;
end $$;

-- 참석 응답: '갈게'가 아닌 상태로 바뀌면 스티커 제거, '갈게' 유지 시에는 기존 스티커 유지
create or replace function public.set_rsvp(p_id text, p_guest text, p_name text, p_status text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from parties where id = p_id) then return false; end if;
  if char_length(coalesce(p_guest,'')) < 16 then raise exception 'invalid guest'; end if;
  if p_status is null then
    delete from rsvps where party_id = p_id and guest_token = p_guest;
  else
    insert into rsvps(party_id, guest_token, name, status) values (p_id, p_guest, trim(p_name), p_status)
    on conflict (party_id, guest_token) do update
      set name = excluded.name, status = excluded.status,
          sticker = case when excluded.status = 'yes' and rsvps.status = 'yes' then rsvps.sticker else null end,
          updated_at = now();
  end if;
  return true;
end $$;

-- 스티커 선택/교체/취소(null): 본인 응답이 '갈게'일 때만
create or replace function public.set_rsvp_sticker(p_id text, p_guest text, p_sticker text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_sticker is not null and p_sticker not in ('photo','eat','stay') then raise exception 'invalid sticker'; end if;
  if char_length(coalesce(p_guest,'')) < 16 then raise exception 'invalid guest'; end if;
  update rsvps set sticker = p_sticker
   where party_id = p_id and guest_token = p_guest and status = 'yes';
  return found;
end $$;

-- 내 응답만 확인 (다른 사람 키는 안 받음)
create or replace function public.my_rsvp(p_id text, p_guest text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('status', status, 'sticker', sticker)
  from rsvps where party_id = p_id and guest_token = p_guest
$$;

-- 초대장 읽기: 응답에 sticker 포함
create or replace function public.get_party(p_id text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id,
    'data', p.data,
    'rsvps', coalesce((select jsonb_agg(jsonb_build_object('name', r.name, 'status', r.status, 'sticker', r.sticker) order by r.updated_at)
                       from rsvps r where r.party_id = p.id), '[]'::jsonb),
    'comments', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'body', c.body, 'at', c.created_at) order by c.created_at)
                          from (select * from comments where party_id = p.id order by created_at desc limit 200) c), '[]'::jsonb)
  )
  from parties p where p.id = p_id
$$;

grant execute on function public.set_rsvp_sticker(text, text, text) to anon, authenticated;
grant execute on function public.my_rsvp(text, text)                to anon, authenticated;

-- 5) 003: 카카오 로그인 (003_kakao_login.sql 과 같은 내용) --------------
alter table public.parties add column if not exists owner uuid references auth.users(id) on delete set null;
create index if not exists parties_owner_idx on public.parties(owner, updated_at desc);

create or replace function public.create_party(p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_id text; v_tok text;
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 60000 then
    raise exception 'invalid data';
  end if;
  loop
    v_id := nw_new_id();
    exit when not exists (select 1 from parties where id = v_id);
  end loop;
  v_tok := encode(gen_random_bytes(18), 'hex');
  insert into parties(id, edit_token, data, owner) values (v_id, v_tok, p_data, auth.uid());
  return jsonb_build_object('id', v_id, 'token', v_tok);
end $$;

create or replace function public.update_party(p_id text, p_token text, p_data jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 60000 then
    raise exception 'invalid data';
  end if;
  update parties set data = p_data, updated_at = now()
   where id = p_id
     and ((owner is not null and owner = auth.uid()) or (p_token is not null and edit_token = p_token));
  return found;
end $$;

create or replace function public.my_parties() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', data, 'updated_at', updated_at) order by updated_at desc), '[]'::jsonb)
  from (select * from parties where auth.uid() is not null and owner = auth.uid() order by updated_at desc limit 50) p
$$;

create or replace function public.claim_party(p_id text, p_token text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return false; end if;
  update parties set owner = auth.uid() where id = p_id and edit_token = p_token and owner is null;
  return found;
end $$;

revoke all on function public.my_parties() from public, anon;
revoke all on function public.claim_party(text, text) from public, anon;
grant execute on function public.my_parties()              to authenticated;
grant execute on function public.claim_party(text, text)   to authenticated;
grant execute on function public.create_party(jsonb)       to anon, authenticated;
grant execute on function public.update_party(text, text, jsonb) to anon, authenticated;

-- 004: 게스트 모드 — create_party 는 로그인 없이도 허용 (위 정의에 반영됨)

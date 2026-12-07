-- 놀러와 002: 참석 응답에 '모임 스티커' 추가
-- Supabase SQL Editor 에 붙여 넣고 Run. 여러 번 실행해도 안전합니다.
-- 바뀌는 것: rsvps.sticker 열(선택, 3가지 값만 허용) + 함수 2개 추가 + 기존 함수 2개 갱신
-- 권한: 새로 여는 테이블 권한 없음. 손님은 자기 응답(guest_token)이 '갈게'일 때 스티커만 바꿀 수 있음.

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

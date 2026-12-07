-- 놀러와 003: 카카오 로그인 (Supabase Auth) 연결
-- SQL Editor 에 붙여 넣고 Run. 여러 번 실행해도 안전합니다.
-- 바뀌는 것
--  · parties.owner : 초대장을 만든 로그인 사용자
--  · 새 초대장은 로그인해야 만들 수 있음 (받는 사람 응답·댓글은 지금처럼 로그인 없이)
--  · 수정은 "만든 사람 계정" 또는 "기존 수정 키" 중 하나가 맞으면 허용
--  · my_parties() : 내 계정의 초대장 목록 (다른 폰에서도 보임)
--  · claim_party() : 로그인 전에 이 폰에서 만든 초대장을 내 계정으로 옮기기

alter table public.parties add column if not exists owner uuid references auth.users(id) on delete set null;
create index if not exists parties_owner_idx on public.parties(owner, updated_at desc);

create or replace function public.create_party(p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_id text; v_tok text;
begin
  if auth.uid() is null then raise exception 'login required'; end if;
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

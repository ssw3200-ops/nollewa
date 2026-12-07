-- 놀러와 004: 게스트 모드 (로그인 없이도 초대장 만들기)
-- SQL Editor 에 붙여 넣고 Run. 여러 번 실행해도 안전합니다.
--  · 로그인 안 한 사람도 초대장을 만들 수 있음 (owner 비어 있음, 수정 키로만 수정)
--  · 로그인한 사람이 만들면 owner = 내 계정 (다른 폰에서도 수정·목록)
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
grant execute on function public.create_party(jsonb) to anon, authenticated;

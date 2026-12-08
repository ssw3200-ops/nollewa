begin;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
select set_config('ggomo.audit.party',public.create_party('{"title":"guest"}')::text,true);
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$ declare p jsonb:=current_setting('ggomo.audit.party')::jsonb; begin
 if not public.claim_party(p->>'id',p->>'token') then raise exception 'claim failed';end if;
 if not public.update_party(p->>'id',null,'{"title":"owner"}') then raise exception 'owner edit failed';end if;
end $$;
reset role;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$ declare p jsonb:=current_setting('ggomo.audit.party')::jsonb; begin
 if public.update_party(p->>'id',p->>'token','{"title":"stale"}') then raise exception 'stale token allowed';end if;
 if not (public.get_party(p->>'id')->>'account_owned')::boolean then raise exception 'missing ownership marker';end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
do $$ declare p jsonb:=current_setting('ggomo.audit.party')::jsonb;begin
 if public.update_party(p->>'id',p->>'token','{"title":"other"}') then raise exception 'cross-account edit';end if;
end $$;
reset role;
update public.parties set moderated_at=now() where id=current_setting('ggomo.audit.party')::jsonb->>'id';
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$ declare p jsonb:=current_setting('ggomo.audit.party')::jsonb;begin
 if not exists(select 1 from jsonb_array_elements(public.my_parties()) x where x->>'id'=p->>'id' and (x->>'moderated')::boolean) then raise exception 'missing moderation marker';end if;
 if public.report_content(p->>'id',null,'dddddddddddddddddddddddddddddddd','other') then raise exception 'hidden reported again';end if;
end $$;
reset role;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$ begin
 for i in 1..11 loop perform public.create_party('{"title":"rate test"}');end loop;
 begin perform public.create_party('{"title":"limit test"}');raise exception 'rate guard failed';
 exception when others then if sqlerrm<>'invitation limit reached' then raise;end if;end;
end $$;
reset role;
rollback;

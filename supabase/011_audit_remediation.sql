-- 011: account-bound edits, moderation state and bounded public beta writes.
begin;
create index if not exists parties_created_at_idx on public.parties(created_at);
create index if not exists reports_party_created_idx on public.content_reports(party_id,created_at);
-- Account owners alone can edit account-owned invitations, even if an old guest token is known.
create or replace function public.update_party(p_id text,p_token text,p_data jsonb) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>60000 then raise exception 'invalid data'; end if;
 update public.parties set data=p_data,updated_at=now() where id=p_id and moderated_at is null
 and ((owner is not null and owner=auth.uid()) or (owner is null and p_token is not null and edit_token=p_token));
 return found;
end $$;
create or replace function public.claim_party(p_id text,p_token text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then return false; end if;
 update public.parties set owner=auth.uid(),edit_token=encode(extensions.gen_random_bytes(18),'hex') where id=p_id and edit_token=p_token and owner is null and moderated_at is null;
 return found;
end $$;
create or replace function public.my_parties() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'data',data,'updated_at',updated_at,'moderated',moderated_at is not null) order by updated_at desc),'[]'::jsonb)
 from (select * from public.parties where auth.uid() is not null and owner=auth.uid() order by updated_at desc limit 50)p
$$;
create or replace function public.get_party(p_id text) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',p.id,'data',p.data,'account_owned',p.owner is not null,
 'host_author',case when p.owner is not null then encode(extensions.digest('owner:'||p.owner::text,'sha256'),'hex') else encode(extensions.digest('legacy-host:'||p.edit_token,'sha256'),'hex') end,
 'rsvps',coalesce((select jsonb_agg(jsonb_build_object('name',r.name,'status',r.status,'sticker',r.sticker,'author',encode(extensions.digest('guest:'||r.guest_token,'sha256'),'hex')) order by r.updated_at) from public.rsvps r where r.party_id=p.id),'[]'::jsonb),
 'comments',coalesce((select jsonb_agg(jsonb_build_object('id',c.id::text,'author',encode(extensions.digest('guest:'||c.guest_token,'sha256'),'hex'),'name',c.name,'body',c.body,'at',c.created_at) order by c.created_at) from (select * from public.comments where party_id=p.id and moderated_at is null order by created_at desc limit 200)c),'[]'::jsonb))
 from public.parties p where p.id=p_id and p.moderated_at is null
$$;
-- Coarse beta limits are not bot prevention or a billing guarantee. No IP collection.
create or replace function public.create_party(p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_id text; v_tok text; u uuid:=auth.uid();
begin
 if p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>60000 then raise exception 'invalid data'; end if;
 perform pg_catalog.pg_advisory_xact_lock(7311926811);
 if (select count(*) from public.parties where created_at>=now()-interval '1 day')>=200
 or (select count(*) from public.parties where created_at>=now()-interval '1 minute')>=12
 or (u is not null and (select count(*) from public.parties where owner=u and created_at>=now()-interval '1 day')>=30)
 then raise exception 'invitation limit reached'; end if;
 loop
  v_id:=public.nw_new_id();exit when not exists(select 1 from public.parties where id=v_id);
 end loop;
 v_tok:=encode(extensions.gen_random_bytes(18),'hex');
 insert into public.parties(id,edit_token,data,owner) values(v_id,v_tok,p_data,u);
 return jsonb_build_object('id',v_id,'token',v_tok);
end $$;
-- Limit unique responses and comment volume even if guest identifiers are rotated.
create or replace function ggomo_private.guard_guest_write() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('guest-write:'||new.party_id,0));
 if tg_table_name='rsvps' then
  if not exists(select 1 from public.rsvps where party_id=new.party_id and guest_token=new.guest_token)
  and (select count(*) from public.rsvps where party_id=new.party_id)>=500 then raise exception 'response limit reached'; end if;
 elsif tg_table_name='comments' then
  if (select count(*) from public.comments where party_id=new.party_id and created_at>=now()-interval '1 day')>=200
  or (select count(*) from public.comments where party_id=new.party_id)>=1000 then raise exception 'comment limit reached'; end if;
 end if;
 return new;
end $$;
revoke all on function ggomo_private.guard_guest_write() from public,anon,authenticated;
drop trigger if exists guard_guest_rsvp on public.rsvps;
create trigger guard_guest_rsvp before insert on public.rsvps for each row execute function ggomo_private.guard_guest_write();
drop trigger if exists guard_guest_comment on public.comments;
create trigger guard_guest_comment before insert on public.comments for each row execute function ggomo_private.guard_guest_write();
create or replace function public.report_content(p_id text,p_comment bigint,p_guest text,p_reason text) returns boolean
language plpgsql security definer set search_path='' as $$
declare h text;
begin
 if char_length(coalesce(p_guest,'')) not between 16 and 128 or p_reason is null or p_reason not in ('abuse','sexual','spam','privacy','other') then raise exception 'invalid report'; end if;
 if not exists(select 1 from public.parties where id=p_id and moderated_at is null) then return false; end if;
 if p_comment is not null and not exists(select 1 from public.comments where id=p_comment and party_id=p_id and moderated_at is null) then return false; end if;
 h:=encode(extensions.digest(p_id||':'||p_guest,'sha256'),'hex');
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('report:'||p_id,0));
 if exists(select 1 from public.content_reports where party_id=p_id and comment_id is not distinct from p_comment and reporter_hash=h) then return true; end if;
 if (select count(*) from public.content_reports where party_id=p_id and created_at>=now()-interval '1 day')>=100
 or (select count(*) from public.content_reports where party_id=p_id and reporter_hash=h and created_at>=now()-interval '1 day')>=20 then raise exception 'report limit reached'; end if;
 insert into public.content_reports(party_id,comment_id,reporter_hash,reason) values(p_id,p_comment,h,p_reason) on conflict do nothing;
 return true;
end $$;
revoke all on function public.create_party(jsonb),public.update_party(text,text,jsonb),public.get_party(text),public.report_content(text,bigint,text,text) from public;
grant execute on function public.create_party(jsonb),public.update_party(text,text,jsonb),public.get_party(text),public.report_content(text,bigint,text,text) to anon,authenticated;
grant execute on function public.get_party(text),public.update_party(text,text,jsonb) to service_role;
revoke all on function public.claim_party(text,text),public.my_parties() from public,anon;
grant execute on function public.claim_party(text,text),public.my_parties() to authenticated;
commit;

-- GGomo release database upgrade (006–008). Existing schema 001–005 required.
-- Verify backup, project and staging first. All changes in one transaction.
begin;

-- Source: supabase/006_play_readiness.sql
-- 006 Play readiness: request queues, report references; apply only after staging tests.

create table if not exists public.account_deletion_requests (
 user_id uuid primary key references auth.users(id) on delete cascade,
 requested_at timestamptz not null default now()
);
alter table public.account_deletion_requests enable row level security;
revoke all on public.account_deletion_requests from public, anon, authenticated;
create or replace function public.request_account_deletion() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then raise exception 'authentication required'; end if;
 insert into public.account_deletion_requests(user_id) values(auth.uid()) on conflict do nothing;
 return true;
end $$;
revoke all on function public.request_account_deletion() from public, anon;
grant execute on function public.request_account_deletion() to authenticated;

create table if not exists public.content_reports (
 id bigint generated always as identity primary key,
 party_id text not null,
 comment_id bigint,
 reporter_hash text not null,
 reason text not null check(reason in ('abuse','sexual','spam','privacy','other')),
 created_at timestamptz not null default now(),
 resolved_at timestamptz,
 resolution text,
 unique nulls not distinct (party_id,comment_id,reporter_hash)
);
alter table public.content_reports enable row level security;
revoke all on public.content_reports from public, anon, authenticated;
create or replace function public.report_content(p_id text,p_comment bigint,p_guest text,p_reason text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare h text;
begin
 if char_length(coalesce(p_guest,'')) not between 16 and 128 or p_reason not in ('abuse','sexual','spam','privacy','other') then raise exception 'invalid report'; end if;
 if not exists(select 1 from public.parties where id=p_id) then return false; end if;
 if p_comment is not null and not exists(select 1 from public.comments where id=p_comment and party_id=p_id) then return false; end if;
 h := encode(extensions.digest(p_id||':'||p_guest,'sha256'),'hex');
 if (select count(*) from public.content_reports where party_id=p_id and reporter_hash=h and created_at>now()-interval '1 day') >= 20 then raise exception 'too many reports'; end if;
 insert into public.content_reports(party_id,comment_id,reporter_hash,reason)
 values(p_id,p_comment,h,p_reason) on conflict do nothing;
 return true;
end $$;
revoke all on function public.report_content(text,bigint,text,text) from public;
grant execute on function public.report_content(text,bigint,text,text) to anon, authenticated;

create or replace function public.get_party(p_id text) returns jsonb
language sql stable security definer set search_path = '' as $$
 select jsonb_build_object(
 'id',p.id,'data',p.data,
 'rsvps',coalesce((select jsonb_agg(jsonb_build_object('name',r.name,'status',r.status,'sticker',r.sticker) order by r.updated_at) from public.rsvps r where r.party_id=p.id),'[]'::jsonb),
 'comments',coalesce((select jsonb_agg(jsonb_build_object('id',c.id::text,'author',encode(extensions.digest(p.id||':'||c.guest_token,'sha256'),'hex'),'name',c.name,'body',c.body,'at',c.created_at) order by c.created_at) from (select * from public.comments where party_id=p.id order by created_at desc limit 200)c),'[]'::jsonb))
 from public.parties p where p.id=p_id
$$;
grant execute on function public.get_party(text) to anon, authenticated;


-- Source: supabase/007_moderation.sql
-- 007: moderation, account deletion freeze and guest data removal.
-- Requires 006. Run first on staging; no production data is modified by migration.

alter table public.parties add column if not exists moderated_at timestamptz;
alter table public.comments add column if not exists moderated_at timestamptz;
alter table public.account_deletion_requests add column if not exists processing_at timestamptz;
alter table public.account_deletion_requests add column if not exists guest_hash text;

-- Private operator review actions; only actual report targets can be moderated.
create or replace function public.moderate_report(p_report bigint,p_action text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare r public.content_reports%rowtype;
begin
 if not exists(select 1 from public.app_admins where uid=auth.uid()) then raise exception 'administrator required'; end if;
 if p_action is null or p_action not in ('hide','dismiss') then raise exception 'invalid action'; end if;
 select * into r from public.content_reports where id=p_report and resolved_at is null for update;
 if not found then return false; end if;
 if p_action='hide' then
   if r.comment_id is null then
     update public.parties set moderated_at=now() where id=r.party_id;
   else
     update public.comments set moderated_at=now() where party_id=r.party_id and id=r.comment_id;
   end if;
 end if;
 update public.content_reports set resolved_at=now(),resolution=p_action where id=p_report;
 return true;
end $$;
revoke all on function public.moderate_report(bigint,text) from public,anon;
grant execute on function public.moderate_report(bigint,text) to authenticated;

create or replace function public.pending_reports() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
 if not exists(select 1 from public.app_admins where uid=auth.uid()) then raise exception 'administrator required'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id::text,'party_id',r.party_id,'comment_id',r.comment_id::text,
 'reason',r.reason,'created_at',r.created_at,'title',p.data->>'title','comment',c.body)
 order by r.created_at),'[]'::jsonb) into result
 from (select * from public.content_reports where resolved_at is null order by created_at limit 100) r
 left join public.parties p on p.id=r.party_id
 left join public.comments c on c.id=r.comment_id and c.party_id=r.party_id;
 return result;
end $$;
revoke all on function public.pending_reports() from public,anon;
grant execute on function public.pending_reports() to authenticated;

-- Globally opaque author identifiers; never disclose raw guest/edit tokens.
create or replace function public.get_party(p_id text) returns jsonb
language sql stable security definer set search_path = '' as $$
 select jsonb_build_object('id',p.id,'data',p.data,
 'host_author',case when p.owner is not null then encode(extensions.digest('owner:'||p.owner::text,'sha256'),'hex') else encode(extensions.digest('legacy-host:'||p.edit_token,'sha256'),'hex') end,
 'rsvps',coalesce((select jsonb_agg(jsonb_build_object('name',r.name,'status',r.status,'sticker',r.sticker,'author',encode(extensions.digest('guest:'||r.guest_token,'sha256'),'hex')) order by r.updated_at) from public.rsvps r where r.party_id=p.id),'[]'::jsonb),
 'comments',coalesce((select jsonb_agg(jsonb_build_object('id',c.id::text,'author',encode(extensions.digest('guest:'||c.guest_token,'sha256'),'hex'),'name',c.name,'body',c.body,'at',c.created_at) order by c.created_at) from (select * from public.comments where party_id=p.id and moderated_at is null order by created_at desc limit 200)c),'[]'::jsonb))
 from public.parties p where p.id=p_id and p.moderated_at is null
$$;
grant execute on function public.get_party(text) to anon,authenticated;

-- Prevent editing/reposting the same moderated party; reject writes to hidden parties.
create or replace function public.update_party(p_id text,p_token text,p_data jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
 if p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>60000 then raise exception 'invalid data'; end if;
 update public.parties set data=p_data,updated_at=now() where id=p_id and moderated_at is null
 and ((owner is not null and owner=auth.uid()) or (p_token is not null and edit_token=p_token));
 return found;
end $$;
create or replace function public.reject_hidden_party_write() returns trigger
language plpgsql set search_path = '' as $$
begin
 if exists(select 1 from public.parties where id=new.party_id and moderated_at is not null) then raise exception 'party unavailable'; end if;
 return new;
end $$;
drop trigger if exists reject_hidden_rsvp on public.rsvps;
create trigger reject_hidden_rsvp before insert or update on public.rsvps for each row execute function public.reject_hidden_party_write();
drop trigger if exists reject_hidden_comment on public.comments;
create trigger reject_hidden_comment before insert or update on public.comments for each row execute function public.reject_hidden_party_write();

-- Account request records the current browser's guest identity, if supplied.
-- Only hash is stored; the authenticated caller may request deletion of their own account only.
create or replace function public.request_account_deletion_v2(p_guest text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then raise exception 'authentication required'; end if;
 if p_guest is not null and p_guest !~ '^[a-f0-9]{32}$' then raise exception 'invalid guest'; end if;
 insert into public.account_deletion_requests(user_id,guest_hash)
 values(auth.uid(),case when p_guest is not null then encode(extensions.digest('guest:'||p_guest,'sha256'),'hex') end)
 on conflict(user_id) do update set guest_hash=coalesce(public.account_deletion_requests.guest_hash,excluded.guest_hash)
 where public.account_deletion_requests.processing_at is null;
 return true;
end $$;
revoke all on function public.request_account_deletion_v2(text) from public,anon;
grant execute on function public.request_account_deletion_v2(text) to authenticated;

-- Service-role-only preparation: freeze associated invitations and inventory current media.
-- Never delete storage metadata directly; the operator must remove files via Storage API.
create or replace function public.prepare_account_deletion(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
 if not exists(select 1 from public.account_deletion_requests where user_id=p_user) then raise exception 'no deletion request'; end if;
 update public.account_deletion_requests set processing_at=coalesce(processing_at,now()) where user_id=p_user;
 update public.parties set moderated_at=coalesce(moderated_at,now()) where owner=p_user;
 select jsonb_build_object('parties',coalesce(jsonb_agg(jsonb_build_object('id',id,'media',data#>>'{media,u}','og',data->>'og')),'[]'::jsonb)) into result
 from public.parties where owner=p_user;
 return result;
end $$;
revoke all on function public.prepare_account_deletion(uuid) from public,anon,authenticated;
grant execute on function public.prepare_account_deletion(uuid) to service_role;

-- Delete only after verified media cleanup; Auth user deletion is a separate Admin API operation.
create or replace function public.finalize_account_data_deletion(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare h text;
begin
 select guest_hash into h from public.account_deletion_requests where user_id=p_user and processing_at is not null for update;
 if not found then raise exception 'no prepared deletion'; end if;
 if h is not null then
   delete from public.comments where encode(extensions.digest('guest:'||guest_token,'sha256'),'hex')=h;
   delete from public.rsvps where encode(extensions.digest('guest:'||guest_token,'sha256'),'hex')=h;
 end if;
 delete from public.parties where owner=p_user;
 return true;
end $$;
revoke all on function public.finalize_account_data_deletion(uuid) from public,anon,authenticated;
grant execute on function public.finalize_account_data_deletion(uuid) to service_role;


-- Source: supabase/008_deletion_media.sql
-- 008: inventory referenced and replaced media, freeze account writes during deletion.
-- Apply after 007. Storage object bytes must be removed using the Storage API.

grant select on public.account_deletion_requests, public.app_admins to service_role;
create table if not exists public.party_media_history(
 party_id text not null references public.parties(id) on delete cascade,
 url text not null check(char_length(url)<=2048),
 primary key(party_id,url)
);
alter table public.party_media_history enable row level security;
revoke all on public.party_media_history from public,anon,authenticated;
insert into public.party_media_history(party_id,url)
select p.id,u from public.parties p cross join lateral (values(p.data#>>'{media,u}'),(p.data->>'og')) v(u)
where u is not null and char_length(u)<=2048 on conflict do nothing;
create or replace function public.track_party_media() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.party_media_history(party_id,url)
 select new.id,u from (values(new.data#>>'{media,u}'),(new.data->>'og')) v(u)
 where u is not null and char_length(u)<=2048 on conflict do nothing;
 return new;
end $$;
revoke all on function public.track_party_media() from public,anon,authenticated;
drop trigger if exists track_party_media on public.parties;
create trigger track_party_media after insert or update of data on public.parties for each row execute function public.track_party_media();

create or replace function public.freeze_deleting_owner() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.owner is not null and exists(select 1 from public.account_deletion_requests where user_id=new.owner and processing_at is not null) then
  if tg_op='INSERT' then raise exception 'account deletion in progress'; end if;
  if new.owner is distinct from old.owner or new.data is distinct from old.data then raise exception 'account deletion in progress'; end if;
 end if;
 return new;
end $$;
revoke all on function public.freeze_deleting_owner() from public,anon,authenticated;
drop trigger if exists freeze_deleting_owner on public.parties;
create trigger freeze_deleting_owner before insert or update of owner,data on public.parties for each row execute function public.freeze_deleting_owner();

-- Called exclusively by a trusted server. Inventory includes replaced media, and objects
-- owned by the user even if never linked to a party. Never delete foreign or shared files.
create or replace function public.account_media_inventory(p_user uuid,p_origin text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb; prefix text:=rtrim(p_origin,'/')||'/storage/v1/object/public/media/';
begin
 if not exists(select 1 from public.account_deletion_requests where user_id=p_user) then raise exception 'no deletion request'; end if;
 if p_origin !~ '^https://[A-Za-z0-9.-]+$' then raise exception 'invalid origin'; end if;
 if to_regclass('storage.objects') is null then
  return jsonb_build_object('owned',jsonb_build_array(),'legacy',jsonb_build_array(),'shared',jsonb_build_array(),'foreign',jsonb_build_array(),'other_buckets',0);
 end if;
 execute $q$
 with refs as (
  select h.url,p.owner from public.party_media_history h join public.parties p on p.id=h.party_id
  where left(h.url,length($2))=$2
 ), candidates as (
  select o.name,o.owner_id,
    exists(select 1 from refs r where r.url=$2||o.name and r.owner is distinct from $1) as shared
  from storage.objects o where o.bucket_id='media'
    and (o.owner_id=$1::text or exists(select 1 from refs r where r.owner=$1 and r.url=$2||o.name))
 )
 select jsonb_build_object(
 'owned',coalesce(jsonb_agg(name) filter(where owner_id=$1::text and not shared),'[]'::jsonb),
 'legacy',coalesce(jsonb_agg(name) filter(where owner_id is null and not shared),'[]'::jsonb),
 'shared',coalesce(jsonb_agg(name) filter(where shared),'[]'::jsonb),
 'foreign',coalesce(jsonb_agg(name) filter(where owner_id is not null and owner_id<>$1::text and not shared),'[]'::jsonb),
 'other_buckets',(select count(*) from storage.objects where owner_id=$1::text and bucket_id<>'media')
 ) from candidates
 $q$ into result using p_user,prefix;
 return result;
end $$;
revoke all on function public.account_media_inventory(uuid,text) from public,anon,authenticated;
grant execute on function public.account_media_inventory(uuid,text) to service_role;


commit;

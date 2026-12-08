-- 007: moderation, account deletion freeze and guest data removal.
-- Requires 006. Run first on staging; no production data is modified by migration.
begin;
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
commit;

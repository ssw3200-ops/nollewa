-- 008: inventory referenced and replaced media, freeze account writes during deletion.
-- Apply after 007. Storage object bytes must be removed using the Storage API.
begin;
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

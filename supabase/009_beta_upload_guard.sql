-- 009: limit public beta upload abuse without removing guest creation.
begin;
create schema if not exists ggomo_private;
revoke all on schema ggomo_private from public;
grant usage on schema ggomo_private to anon,authenticated;
create or replace function ggomo_private.allow_media_upload(p_name text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare total_bytes bigint; recent_count bigint; account_count bigint; u uuid:=auth.uid();
begin
 if p_name is null or p_name !~ '^(og/)?[0-9]{4}-(0[1-9]|1[0-2])/[a-f0-9]{32}\.(jpg|mp4|mov|webm)$' then return false; end if;
 if p_name like 'og/%' and p_name not like '%.jpg' then return false; end if;
 if u is not null and exists(select 1 from public.account_deletion_requests where user_id=u and processing_at is not null) then return false; end if;
 -- Serialize concurrent policy checks in the transaction; provider-side limits still apply.
 perform pg_catalog.pg_advisory_xact_lock(7311926801);
 select coalesce(sum(case when metadata->>'size' ~ '^[0-9]{1,12}$' then (metadata->>'size')::bigint else 0 end),0),
 count(*) filter(where created_at >= now()-interval '1 day'),
 count(*) filter(where owner_id=u::text and created_at >= now()-interval '1 day')
 into total_bytes,recent_count,account_count
 from storage.objects where bucket_id='media';
 -- Conservative beta limits: leave room for one maximum-size (30 MiB) upload.
 return total_bytes < 570*1024*1024 and recent_count < 150 and (u is null or account_count < 40);
end $$;
revoke all on function ggomo_private.allow_media_upload(text) from public;
grant execute on function ggomo_private.allow_media_upload(text) to anon,authenticated;
alter policy "nollewa media upload" on storage.objects
 to anon,authenticated with check (bucket_id='media' and ggomo_private.allow_media_upload(name));
commit;

-- 010: allow operators to review and remove media from reported, hidden invitations.
begin;
create or replace function public.hidden_reported_parties() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare j jsonb;
begin
 if not exists(select 1 from public.app_admins where uid=auth.uid()) then raise exception 'administrator required'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'title',p.data->>'title','moderated_at',p.moderated_at) order by p.moderated_at desc),'[]'::jsonb) into j
 from (select * from public.parties p where p.moderated_at is not null and exists(select 1 from public.content_reports r where r.party_id=p.id and r.comment_id is null and r.resolution='hide' and r.resolved_at is not null) order by p.moderated_at desc limit 100) p;
 return j;
end $$;
revoke all on function public.hidden_reported_parties() from public,anon;
grant execute on function public.hidden_reported_parties() to authenticated;

create or replace function public.report_media_inventory(p_id text,p_origin text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare j jsonb; host uuid; prefix text:=rtrim(p_origin,'/')||'/storage/v1/object/public/media/';
begin
 if p_origin is null or p_origin !~ '^https://[A-Za-z0-9.-]+$' then raise exception 'invalid origin'; end if;
 select p.owner into host from public.parties p where p.id=p_id and p.moderated_at is not null and exists(select 1 from public.content_reports r where r.party_id=p.id and r.comment_id is null and r.resolution='hide' and r.resolved_at is not null);
 if not found then raise exception 'no moderated invitation'; end if;
 select jsonb_build_object(
 'owned',coalesce(jsonb_agg(o.name) filter(where host is not null and o.owner_id=host::text and not x.shared),'[]'::jsonb),
 'legacy',coalesce(jsonb_agg(o.name) filter(where o.owner_id is null and not x.shared),'[]'::jsonb),
 'shared',coalesce(jsonb_agg(o.name) filter(where x.shared),'[]'::jsonb),
 'foreign',coalesce(jsonb_agg(o.name) filter(where o.owner_id is not null and o.owner_id is distinct from host::text and not x.shared),'[]'::jsonb))
 into j from public.party_media_history h
 join storage.objects o on o.bucket_id='media' and h.url=prefix||o.name
 cross join lateral (select exists(select 1 from public.party_media_history other where other.url=h.url and other.party_id<>p_id) as shared) x
 where h.party_id=p_id;
 return j;
end $$;
revoke all on function public.report_media_inventory(text,text) from public,anon,authenticated;
grant execute on function public.report_media_inventory(text,text) to service_role;
commit;

-- 006 Play readiness: request queues, report references; apply only after staging tests.
begin;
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
commit;

-- Integration tests on a disposable database, not production.
begin;
insert into public.app_admins(uid) values('33333333-3333-4333-8333-333333333333');
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select set_config('ggomo.test.party',public.create_party('{"title":"test"}'::jsonb)::text,true);
do $$ begin
 if not public.request_account_deletion_v2('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa') then raise exception 'request failed'; end if;
 if not public.request_account_deletion_v2('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa') then raise exception 'duplicate failed'; end if;
 begin
  perform public.pending_reports();
  raise exception 'non-admin read allowed';
 exception when others then if sqlerrm<>'administrator required' then raise; end if; end;
 begin
  perform count(*) from public.account_deletion_requests;
  raise exception 'private deletion requests readable';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$
declare p text:=(current_setting('ggomo.test.party')::jsonb)->>'id'; c bigint; j jsonb;
begin
 if not ggomo_private.allow_media_upload('2026-12/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg') or ggomo_private.allow_media_upload('bad/path.html') then raise exception 'upload guard failed'; end if;
 if not public.set_rsvp(p,'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','친구','yes') then raise exception 'RSVP failed'; end if;
 if not public.set_rsvp_sticker(p,'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','photo') then raise exception 'sticker failed'; end if;
 if not public.add_comment(p,'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','친구','test comment') then raise exception 'comment failed'; end if;
 j:=public.get_party(p);
 if j->>'host_author' is null or j#>>'{comments,0,author}' is null or j#>>'{rsvps,0,sticker}'<>'photo' then raise exception 'response shape failed'; end if;
 if j::text like '%bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb%' then raise exception 'guest secret leaked'; end if;
 c:=(j#>>'{comments,0,id}')::bigint;
 if public.report_content(p,c+100000,'cccccccccccccccccccccccccccccccc','abuse') then raise exception 'invalid comment accepted'; end if;
 if not public.report_content(p,c,'cccccccccccccccccccccccccccccccc','abuse') then raise exception 'report failed'; end if;
 if not public.report_content(p,c,'cccccccccccccccccccccccccccccccc','abuse') then raise exception 'duplicate report failed'; end if;
 if not public.report_content(p,null,'cccccccccccccccccccccccccccccccc','abuse') then raise exception 'party report failed'; end if;
 begin
   perform public.request_account_deletion_v2(null);
   raise exception 'anon deletion allowed';
 exception when insufficient_privilege then null; end;
 begin
   perform public.prepare_account_deletion('11111111-1111-4111-8111-111111111111');
   raise exception 'anon preparation allowed';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
do $$
declare a jsonb:=public.pending_reports(); p text:=(current_setting('ggomo.test.party')::jsonb)->>'id'; c jsonb; r jsonb;
begin
 if jsonb_array_length(a)<>2 then raise exception 'report not deduplicated'; end if;
 select x into c from jsonb_array_elements(a) x where x->>'comment_id' is not null;
 select x into r from jsonb_array_elements(a) x where x->>'comment_id' is null;
 if not public.moderate_report((c->>'id')::bigint,'hide') then raise exception 'moderation failed'; end if;
 if jsonb_array_length(public.get_party(p)->'comments')<>0 then raise exception 'moderated comment leaked'; end if;
 if not public.moderate_report((r->>'id')::bigint,'hide') then raise exception 'party moderation failed'; end if;
 if not exists(select 1 from jsonb_array_elements(public.hidden_reported_parties()) x where x->>'id'=p) then raise exception 'hidden listing failed'; end if;
 if public.get_party(p) is not null then raise exception 'hidden party leaked'; end if;
end $$;
reset role;
insert into storage.objects(name,owner_id,bucket_id) values('2026-12/own.jpg','11111111-1111-4111-8111-111111111111','media'),('2026-12/legacy.jpg',null,'media'),('2026-12/foreign.jpg','22222222-2222-4222-8222-222222222222','media');
insert into public.party_media_history(party_id,url) select id,'https://test.supabase.co/storage/v1/object/public/media/2026-12/legacy.jpg' from public.parties;
insert into public.party_media_history(party_id,url) select id,'https://test.supabase.co/storage/v1/object/public/media/2026-12/foreign.jpg' from public.parties;
set local role service_role;
do $$
declare u uuid:='11111111-1111-4111-8111-111111111111'; p text:=(current_setting('ggomo.test.party')::jsonb)->>'id';
begin
 if jsonb_array_length(public.account_media_inventory(u,'https://test.supabase.co')->'owned')<>1 or jsonb_array_length(public.account_media_inventory(u,'https://test.supabase.co')->'legacy')<>1 or jsonb_array_length(public.account_media_inventory(u,'https://test.supabase.co')->'foreign')<>1 then raise exception 'media classification failed'; end if;
 if jsonb_array_length(public.report_media_inventory(p,'https://test.supabase.co')->'legacy')<>1 or jsonb_array_length(public.report_media_inventory(p,'https://test.supabase.co')->'foreign')<>1 then raise exception 'report media classification failed'; end if;
 if jsonb_array_length(public.prepare_account_deletion(u)->'parties')<>1 then raise exception 'inventory failed'; end if;
 if public.get_party(p) is not null then raise exception 'party not hidden'; end if;
 if public.update_party(p,(current_setting('ggomo.test.party')::jsonb)->>'token','{"title":"repost"}') then raise exception 'moderated party editable'; end if;
 if not public.finalize_account_data_deletion(u) then raise exception 'data deletion failed'; end if;
end $$;
reset role;
do $$ begin
 if exists(select 1 from public.parties where owner='11111111-1111-4111-8111-111111111111') then raise exception 'party not deleted'; end if;
 if exists(select 1 from public.comments) or exists(select 1 from public.rsvps) then raise exception 'cascade failed'; end if;
end $$;
rollback;

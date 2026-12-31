-- Each incoming message has one durable job, independent from the scan cursor.
create table edb_private.support_queue(
 inbound_id uuid primary key, discovered timestamptz not null default now(),
 next_try timestamptz not null default now(), attempts int not null default 0,
 state text not null default 'pending' check(state in ('pending','checking','delivered','review','ignored')),
 first_post timestamptz
);
alter table edb_private.support_queue enable row level security;
revoke all on edb_private.support_queue from public,anon,authenticated,service_role;
alter table edb_private.support_poll add column dispatched timestamptz,
 add column scanned timestamptz,add column scan_after uuid,add column page_time timestamptz,
 add column alerted timestamptz, add column scan_start timestamptz;
update edb_private.support_poll set page_time=now();
insert into edb_private.support_queue(inbound_id,discovered,state)
 select inbound_id,processed_at,case when outbound_id=inbound_id then 'ignored' else 'checking' end from edb_private.support_sent;

create function public.edb_support_health() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('stale',coalesce(p.page_time,p.dispatched,now())<now()-interval '10 minutes',
 'late',(select count(*) from edb_private.support_queue where state='review' or (state in ('checking','pending') and discovered<now()-interval '10 minutes')),
 'alert_due',p.alerted is null or p.alerted<now()-interval '1 hour')
 from edb_private.support_poll p
$$;

create function public.edb_support_jobs(op text, ids uuid[] default '{}', cursor_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; item uuid:=ids[1];
begin
 if op='cursor' then
  select jsonb_build_object('after',scan_after,'since',greatest(started,coalesce(scanned-interval '1 hour',started))) into result from edb_private.support_poll;
  return result;
 elsif op='restart' then
  update edb_private.support_poll set scan_after=null,scan_start=null;
 elsif op='page' then
  insert into edb_private.support_queue(inbound_id) select distinct unnest(ids) on conflict do nothing;
  update edb_private.support_poll set page_time=now(),scan_after=cursor_id,
    scan_start=case when cursor_id is null then null else coalesce(scan_start,now()) end,
    scanned=case when cursor_id is null then coalesce(scan_start,now()) else scanned end;
 elsif op='work' then
  with due as (
   select q.inbound_id from edb_private.support_queue q
    where q.state in ('pending','checking') and q.next_try<=now()
    order by q.next_try,q.discovered limit 6 for update skip locked
  ), jobs as (
   update edb_private.support_queue q set attempts=attempts+1,next_try=now()+interval '80 seconds'
   from due where q.inbound_id=due.inbound_id returning q.inbound_id,q.first_post
  ) select coalesce(jsonb_agg(jsonb_build_object('id',j.inbound_id,'out',s.outbound_id,'uncertain',coalesce(j.first_post<now()-interval '23 hours',false))),'[]') into result
  from jobs j left join edb_private.support_sent s using(inbound_id);
  return result;
 elsif op='posting' then
  update edb_private.support_queue set first_post=coalesce(first_post,now()) where inbound_id=item;
 elsif op='sent' then
  insert into edb_private.support_sent(inbound_id,outbound_id) values(item,ids[2]) on conflict do nothing;
  update edb_private.support_queue set state='checking',attempts=0,next_try=now() where inbound_id=item;
 elsif op='retry' then
  update edb_private.support_queue set next_try=now()+least(900,20*power(2,least(attempts-1,6))) * interval '1 second' where inbound_id=item;
 elsif op in ('delivered','ignored','review') then
  update edb_private.support_queue set state=op where inbound_id=item;
 elsif op='alerted' then
  update edb_private.support_poll set alerted=now();
 else raise exception 'unknown operation';
 end if;
 return '{}'::jsonb;
end $$;
revoke all on function public.edb_support_jobs(text,uuid[],uuid),public.edb_support_health() from public,anon,authenticated;
grant execute on function public.edb_support_jobs(text,uuid[],uuid),public.edb_support_health() to service_role;

create function edb_private.support_tick() returns void language plpgsql set search_path='' as $$
declare last_run timestamptz; code int; finished boolean;
begin
 select p.dispatched,r.status_code,r.id is not null into last_run,code,finished
 from edb_private.support_poll p left join net._http_response r on r.id=p.request_id for update of p skip locked;
 if not found then return; end if;
 if last_run is not null and (
   last_run>now()-interval '17 seconds' or
   (not finished and last_run>now()-interval '55 seconds') or
   (code=200 and last_run>now()-interval '55 seconds' and not exists(
    select 1 from edb_private.support_queue where state in ('pending','checking') and next_try<=now()))
 ) then return; end if;
 perform edb_private.poll_support();
 update edb_private.support_poll set dispatched=now();
 delete from edb_private.support_queue where state in ('delivered','ignored') and discovered<now()-interval '35 days';
end $$;
revoke all on function edb_private.support_tick() from public,anon,authenticated,service_role;
notify pgrst,'reload schema';

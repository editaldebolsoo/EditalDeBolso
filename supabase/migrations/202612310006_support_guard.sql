create or replace function public.edb_support_jobs(op text, ids uuid[] default '{}', cursor_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; item uuid:=ids[1];
begin
 if op='cursor' then
  select jsonb_build_object('after',scan_after,'since',greatest(started,coalesce(scanned-interval '1 hour',started))) into result from edb_private.support_poll;
  return result;
 elsif op='restart' then
  update edb_private.support_poll set scan_after=null,scan_start=null where singleton;
 elsif op='page' then
  insert into edb_private.support_queue(inbound_id) select distinct unnest(ids) on conflict do nothing;
  update edb_private.support_poll set page_time=now(),scan_after=cursor_id,
    scan_start=case when cursor_id is null then null else coalesce(scan_start,now()) end,
    scanned=case when cursor_id is null then coalesce(scan_start,now()) else scanned end where singleton;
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
  update edb_private.support_poll set alerted=now() where singleton;
 else raise exception 'unknown operation';
 end if;
 return '{}'::jsonb;
end $$;

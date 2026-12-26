begin;
create or replace function public.edb_overview_days(p_start date,p_end date) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if p_end<p_start or p_end-p_start>30 then raise exception 'Invalid range'; end if;
 with days as (select g::date as day from generate_series(p_start::timestamp,p_end::timestamp,interval '1 day') g),
 paid as (select (o.approved_at at time zone 'America/Maceio')::date as day,sum(o.total_cents) as approved_cents,count(*) as approved_orders from public.orders o where o.payment_mode='live' and o.payment_status='approved' and o.approved_at>=(p_start::timestamp at time zone 'America/Maceio') and o.approved_at<((p_end+1)::timestamp at time zone 'America/Maceio') and exists(select 1 from public.payments p where p.order_id=o.id and p.status='approved' and p.amount_cents=o.total_cents) group by 1)
 select coalesce(jsonb_agg(jsonb_build_object('day',d.day,'approved_cents',coalesce(p.approved_cents,0),'approved_orders',coalesce(p.approved_orders,0)) order by d.day),'[]'::jsonb) into result from days d left join paid p on p.day=d.day;
 return result;
end $$;
revoke all on function public.edb_overview_days(date,date) from public,anon,authenticated;
grant execute on function public.edb_overview_days(date,date) to service_role;
commit;
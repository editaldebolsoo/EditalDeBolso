-- Run against a seeded project with an admin and an active customer.
begin;
set local role service_role;
do $test$
declare
 actor_id uuid := (select user_id from public.admins limit 1);
 cid uuid;
 h jsonb;
begin
 select c.id into cid from public.customers c
 left join edb_private.customer_access a on a.customer_id=c.id
 where not coalesce(a.closed,false) and not coalesce(a.deleting,false)
 and not exists(select 1 from public.admins where user_id=c.id)
 order by exists(select 1 from public.orders o where o.customer_id=c.id and o.payment_status='approved') desc limit 1;
 if actor_id is null or cid is null then raise exception 'Missing test fixtures'; end if;
 h := public.edb_client_admin(actor_id,'history','live',jsonb_build_object('id',cid));
 if (h ?& array['orders','downloads','grants','paid_downloads']) is not true
 or (h#>>'{paid_downloads,started}')::int > (h#>>'{paid_downloads,total}')::int then
   raise exception 'Invalid admin history';
 end if;
end
$test$;
select true as passed;
rollback;

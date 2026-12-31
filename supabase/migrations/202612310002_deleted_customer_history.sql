-- The archive never participates in authentication, ownership, or email delivery.
create table edb_private.deleted_customer_history (
 customer_id uuid primary key references public.customers(id) on delete restrict,
 original_email text not null,
 deleted_at timestamptz not null
);
alter table edb_private.deleted_customer_history enable row level security;
revoke all on edb_private.deleted_customer_history from public,anon,authenticated,service_role;

create function edb_private.capture_closed_customer() returns trigger
language plpgsql security definer set search_path='' as $$
declare address text;
begin
 select email into strict address from public.customers where id=new.customer_id;
 insert into edb_private.deleted_customer_history(customer_id,original_email,deleted_at)
 values(new.customer_id,address,clock_timestamp());
 return new;
end $$;
revoke all on function edb_private.capture_closed_customer() from public,anon,authenticated,service_role;
create trigger edb_archive_on_close before update of closed on edb_private.customer_access
 for each row when (new.closed and not old.closed) execute function edb_private.capture_closed_customer();

-- Backfill only unambiguous receipts belonging to a closed identity.
insert into edb_private.deleted_customer_history(customer_id,original_email,deleted_at)
select c.customer_id,min(lower(o.guest_email)),u.deleted_at
from edb_private.customer_access c
join auth.users u on u.id=c.customer_id and u.deleted_at is not null
join public.orders o on o.customer_id=c.customer_id and o.guest_email is not null
where c.closed group by c.customer_id,u.deleted_at having count(distinct lower(o.guest_email))=1;

create function edb_private.admin_history_names(p_actor uuid,p_customers uuid[],p_orders uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.admins where user_id=p_actor)
   or cardinality(p_customers)>1000 or cardinality(p_orders)>500 then
   raise exception 'Forbidden' using errcode='42501';
 end if;
 return jsonb_build_object(
 'customers',(select coalesce(jsonb_object_agg(h.customer_id,jsonb_build_object('email',h.original_email,'deleted_at',h.deleted_at)),'{}')
 from edb_private.deleted_customer_history h where h.customer_id=any(p_customers)),
 'orders',(select coalesce(jsonb_object_agg(o.id,jsonb_build_object('email',coalesce(o.guest_email,h.original_email),'deleted_at',h.deleted_at)),'{}')
 from public.orders o join edb_private.deleted_customer_history h on h.customer_id=o.customer_id where o.id=any(p_orders)));
end $$;
create function public.edb_admin_history_names(p_actor uuid,p_customers uuid[],p_orders uuid[])
returns jsonb language sql stable set search_path='' as $$
 select edb_private.admin_history_names(p_actor,p_customers,p_orders)
$$;
revoke all on function edb_private.admin_history_names(uuid,uuid[],uuid[]),public.edb_admin_history_names(uuid,uuid[],uuid[]) from public,anon,authenticated;
grant execute on function edb_private.admin_history_names(uuid,uuid[],uuid[]),public.edb_admin_history_names(uuid,uuid[],uuid[]) to service_role;
notify pgrst,'reload schema';

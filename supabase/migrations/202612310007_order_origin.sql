-- No IP on orders, customer profiles, downloads, dashboard snapshots or CSV.
create table edb_private.order_origin (
 order_id uuid primary key references public.orders(id) on delete cascade,
 ip inet not null check(masklen(ip)=case family(ip) when 4 then 32 else 128 end),
 recorded_at timestamptz not null default now()
);
alter table edb_private.order_origin enable row level security;
revoke all on edb_private.order_origin from public,anon,authenticated,service_role;

-- Keep the existing price, ownership, payment environment and idempotency checks.
create function public.edb_checkout_origin(p_ip text,p_key uuid,p_products uuid[],p_mode text,
 p_customer uuid default null,p_email text default null,p_primary uuid default null,
 p_offers uuid[] default null,p_expected_cents integer default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare oid_created uuid;
begin
 if p_email is not null and p_customer is null then
  oid_created:=public.edb_create_guest_checkout(p_email,p_key,p_products,p_mode,p_primary,p_offers,p_expected_cents);
 elsif p_customer is not null and p_email is null and p_primary is not null then
  oid_created:=public.edb_create_offer_checkout(p_customer,p_key,p_products,p_mode,p_primary,p_offers,p_expected_cents);
 elsif p_customer is not null and p_email is null then
  oid_created:=public.create_checkout(p_customer,p_key,p_products,p_mode);
 else raise exception 'Invalid checkout'; end if;
 -- A resumed checkout must never replace or backfill the original network address.
 if oid_created is not null and p_ip is not null then
  begin
   insert into edb_private.order_origin(order_id,ip)
    select id,p_ip::inet from public.orders where id=oid_created and created_at=transaction_timestamp()
    on conflict do nothing;
  exception when others then
   raise warning 'Order origin unavailable: %',sqlstate;
  end;
 end if;
 return oid_created;
end $$;

create function public.edb_admin_order_origin(p_actor uuid,p_order uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare found_origin jsonb;
begin
 if not exists(select 1 from public.admins where user_id=p_actor) then
  raise exception 'Forbidden' using errcode='42501';
 end if;
 select jsonb_build_object('ip',host(ip),'recorded_at',recorded_at) into found_origin
 from edb_private.order_origin where order_id=p_order and recorded_at>now()-interval '6 months';
 if found_origin is not null then
  insert into public.audit_log(actor,action,order_id,reason)
   values(p_actor,'order_origin_view',p_order,'Consulta do IP de criação do pedido');
 end if;
 return found_origin;
end $$;
revoke all on function public.edb_checkout_origin(text,uuid,uuid[],text,uuid,text,uuid,uuid[],integer),public.edb_admin_order_origin(uuid,uuid) from public,anon,authenticated;
grant execute on function public.edb_checkout_origin(text,uuid,uuid[],text,uuid,text,uuid,uuid[],integer),public.edb_admin_order_origin(uuid,uuid) to service_role;
select cron.schedule('edb-origin-retention','13 3 * * *',$job$delete from edb_private.order_origin where recorded_at<=now()-interval '6 months'$job$);
notify pgrst,'reload schema';

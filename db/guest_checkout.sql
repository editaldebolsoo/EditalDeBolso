begin;

alter table public.orders
 add column if not exists guest_email text,
 add column if not exists guest_checkout_key uuid,
 add column if not exists guest_email_attempted_at timestamptz,
 add column if not exists guest_email_sent_at timestamptz,
 alter column customer_id drop not null;

do $$
begin
 if not exists (
  select 1 from pg_catalog.pg_constraint
  where conrelid='public.orders'::regclass and conname='orders_customer_or_guest'
 ) then
  alter table public.orders add constraint orders_customer_or_guest
   check (customer_id is not null or (guest_email is not null and guest_checkout_key is not null));
 end if;
end $$;

create unique index if not exists orders_guest_checkout_idx
 on public.orders(guest_email,guest_checkout_key,payment_mode) where guest_email is not null;
create index if not exists orders_guest_claim_idx
 on public.orders(guest_email,payment_mode) where customer_id is null and payment_status='approved';

create or replace function public.edb_create_guest_checkout(
 p_email text,p_key uuid,p_products uuid[],p_mode text,p_primary uuid,p_offers uuid[],p_expected_cents integer
) returns uuid language plpgsql security invoker set search_path='' as $$
declare
 buyer text:=lower(trim(p_email));
 checkout_id uuid;
 total_cents integer;
 found_count integer;
begin
 if buyer is null or length(buyer)>254 or strpos(buyer,'@')<2 or p_key is null
  or p_mode is null or p_mode not in ('test','live') or p_primary is null
  or p_products is null or p_products[1] is distinct from p_primary
  or cardinality(p_products) not between 1 and 4 or array_position(p_products,null) is not null
  or cardinality(p_products)<>(select count(distinct item) from unnest(p_products) item)
  or p_offers is null or cardinality(p_offers)>3 or array_position(p_offers,null) is not null
  or cardinality(p_offers)<>(select count(distinct item) from unnest(p_offers) item)
  or p_primary=any(p_offers) or not p_products[2:]<@p_offers
  or p_expected_cents is null or p_expected_cents<=0 then
  return null;
 end if;

 perform pg_advisory_xact_lock(hashtextextended('guest:'||buyer||':'||p_key::text||':'||p_mode,0));
 select o.id into checkout_id from public.orders o
  where o.guest_email=buyer and o.guest_checkout_key=p_key and o.payment_mode=p_mode;
 if found then
  if exists(select 1 from public.edb_order_offer f join public.orders o on o.id=f.order_id
   where f.order_id=checkout_id and f.primary_product_id=p_primary and f.offered_product_ids=p_offers
    and o.total_cents=p_expected_cents)
   and cardinality(p_products)=(select count(*) from public.order_items i
    where i.order_id=checkout_id and i.product_id=any(p_products)) then
   return checkout_id;
  end if;
  return null;
 end if;

 perform 1 from public.products p where p.id=any(p_products) order by p.id for share;
 select count(*),sum(p.price_cents) into found_count,total_cents
  from public.products p where p.id=any(p_products) and p.active
   and p.archived_at is null and p.deleted_at is null
   and exists(select 1 from public.materials m where m.product_id=p.id and m.retired_at is null);
 if found_count<>cardinality(p_products) or total_cents is distinct from p_expected_cents then return null; end if;
 insert into public.orders(checkout_key,guest_email,guest_checkout_key,payment_mode,total_cents)
  values(gen_random_uuid(),buyer,p_key,p_mode,total_cents) returning id into checkout_id;
 insert into public.order_items(order_id,product_id,title,price_cents)
  select checkout_id,p.id,p.name,p.price_cents from public.products p where p.id=any(p_products);
 insert into public.edb_order_offer(order_id,primary_product_id,offered_product_ids)
  values(checkout_id,p_primary,p_offers);
 return checkout_id;
end $$;

create or replace function public.edb_claim_guest_orders(p_customer uuid,p_mode text)
returns integer language plpgsql security definer set search_path='' as $$
declare
 buyer text;
 claimed integer;
begin
 if p_mode is null or p_mode not in ('test','live') then return 0; end if;
 select lower(email) into buyer from auth.users
  where id=p_customer and email_confirmed_at is not null;
 if buyer is null then return 0; end if;

 if not exists(select 1 from public.orders where guest_email=buyer and customer_id is null
  and payment_mode=p_mode and payment_status='approved' and access_override='default') then return 0; end if;
 insert into public.customers(id,email) values(p_customer,buyer)
  on conflict(id) do update set email=excluded.email;
 update public.orders set customer_id=p_customer
  where guest_email=buyer and customer_id is null and payment_mode=p_mode
   and payment_status='approved' and access_override='default';
 get diagnostics claimed=row_count;
 return claimed;
end $$;

revoke all on function public.edb_create_guest_checkout(text,uuid,uuid[],text,uuid,uuid[],integer),
 public.edb_claim_guest_orders(uuid,text) from public,anon,authenticated;
grant execute on function public.edb_create_guest_checkout(text,uuid,uuid[],text,uuid,uuid[],integer),
 public.edb_claim_guest_orders(uuid,text) to service_role;

commit;

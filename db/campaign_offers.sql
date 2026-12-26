begin;

alter table public.products drop constraint if exists products_kind_check,
 add constraint products_kind_check check(kind in ('resumo','simulado','apostila','kit'));

create table if not exists public.edb_order_offer (
 order_id uuid primary key references public.orders(id) on delete cascade,
 primary_product_id uuid not null references public.products(id) on delete restrict,
 offered_product_ids uuid[] not null,
 check(cardinality(offered_product_ids)<=3 and array_position(offered_product_ids,null) is null
   and not primary_product_id=any(offered_product_ids))
);
alter table public.edb_order_offer enable row level security;
revoke all on public.edb_order_offer from public,anon,authenticated;
grant select,insert on public.edb_order_offer to service_role;

create or replace function public.edb_create_offer_checkout(
 p_customer uuid,p_key uuid,p_products uuid[],p_mode text,p_primary uuid,p_offers uuid[],p_expected_cents integer
) returns uuid language plpgsql security invoker set search_path='' as $$
declare checkout_id uuid;
begin
 if p_primary is null or p_products is null or p_products[1] is distinct from p_primary
  or cardinality(p_products) not between 1 and 4 or array_position(p_products,null) is not null
  or cardinality(p_products)<>(select count(distinct item) from unnest(p_products) item)
  or p_offers is null or cardinality(p_offers)>3 or array_position(p_offers,null) is not null
  or cardinality(p_offers)<>(select count(distinct item) from unnest(p_offers) item)
  or p_primary=any(p_offers) or not p_products[2:]<@p_offers
  or p_expected_cents is null or p_expected_cents<=0 then
  return null;
 end if;

 -- Use the same lock as create_checkout so both routes agree on the idempotency key.
 perform pg_advisory_xact_lock(hashtextextended(p_customer::text||':'||p_key::text,0));
 select id into checkout_id from public.orders
 where customer_id=p_customer and checkout_key=p_key and payment_mode=p_mode;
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

 begin
  checkout_id:=public.create_checkout(p_customer,p_key,p_products,p_mode);
  if not exists(select 1 from public.orders where id=checkout_id and total_cents=p_expected_cents) then
   raise sqlstate 'P0409';
  end if;
  insert into public.edb_order_offer(order_id,primary_product_id,offered_product_ids)
  values(checkout_id,p_primary,p_offers);
 exception when sqlstate 'P0409' then
  return null;
 end;
 return checkout_id;
end $$;

create or replace function public.edb_campaign_offer_report(p_start timestamptz,p_end timestamptz,p_product uuid,p_org text)
returns jsonb language plpgsql security invoker stable set search_path='' as $$
begin
 if p_start is null or p_end is null or p_end<=p_start or p_end-p_start>interval '93 days' then
  raise exception 'Invalid range';
 end if;

 return (
  with paid as (
   select o.id,o.total_cents,o.approved_at,f.primary_product_id,f.offered_product_ids
   from public.orders o
   join public.edb_order_offer f on f.order_id=o.id
   join public.products p on p.id=f.primary_product_id
   where o.payment_mode='live' and o.payment_status='approved' and o.approved_at>=p_start and o.approved_at<p_end
    and (p_product is null or p.id=p_product) and (p_org is null or p.org=p_org)
    and exists(select 1 from public.payments x where x.order_id=o.id and x.status='approved' and x.amount_cents=o.total_cents)
  ),
  principal as (
   select paid.primary_product_id as product_id,p.name,p.kind,count(*) as approved_orders,
    sum(i.price_cents) as principal_cents,sum(paid.total_cents) as order_cents
   from paid join public.products p on p.id=paid.primary_product_id
   join public.order_items i on i.order_id=paid.id and i.product_id=paid.primary_product_id
   group by 1,2,3
  ),
  bumps as (
   select paid.primary_product_id,p.name as primary_name,offered.product_id,b.name as bump_name,
    count(*) as offered_orders,count(i.product_id) as accepted_orders,coalesce(sum(i.price_cents),0) as approved_cents
   from paid cross join lateral unnest(paid.offered_product_ids) as offered(product_id)
   join public.products p on p.id=paid.primary_product_id
   join public.products b on b.id=offered.product_id
   left join public.order_items i on i.order_id=paid.id and i.product_id=offered.product_id
   group by 1,2,3,4
  ),
  views as (
   select e.consent_id,e.session_id,e.product_id,p.name,e.attribution,min(e.created_at) as viewed_at
   from public.edb_analytics_events e join public.products p on p.id=e.product_id
   where e.event_name='ViewContent' and e.created_at>=p_start and e.created_at<p_end
    and (p_product is null or p.id=p_product) and (p_org is null or p.org=p_org)
   group by 1,2,3,4,5
  ),
  session_orders as (
   select v.consent_id,v.session_id,v.product_id,v.attribution,count(*) as approved_orders,sum(paid.total_cents) as approved_cents
   from views v
   join public.edb_analytics_order a on a.consent_id=v.consent_id and a.session_id=v.session_id
    and a.attribution=v.attribution and a.created_at>=v.viewed_at
   join paid on paid.id=a.order_id and paid.primary_product_id=v.product_id and paid.approved_at>=a.created_at
   group by 1,2,3,4
  ),
  campaigns as (
   select v.product_id,v.name,coalesce(v.attribution->>'utm_source','(sem UTM)') as source,
    coalesce(v.attribution->>'utm_medium','') as medium,coalesce(v.attribution->>'utm_campaign','') as campaign,
    coalesce(v.attribution->>'utm_content','') as creative,coalesce(v.attribution->>'utm_term','') as term,
    count(*) as view_sessions,count(s.session_id) as converted_sessions,
    coalesce(sum(s.approved_orders),0) as approved_orders,coalesce(sum(s.approved_cents),0) as approved_cents
   from views v left join session_orders s using(consent_id,session_id,product_id,attribution)
   group by 1,2,3,4,5,6,7
  )
  select jsonb_build_object(
   'principal',coalesce((select jsonb_agg(to_jsonb(p) order by p.approved_orders desc,p.name) from principal p),'[]'::jsonb),
   'bumps',coalesce((select jsonb_agg(to_jsonb(b) order by b.accepted_orders desc,b.offered_orders desc,b.primary_name,b.bump_name) from bumps b),'[]'::jsonb),
   'campaigns',coalesce((select jsonb_agg(to_jsonb(c) order by c.view_sessions desc,c.name,c.campaign,c.creative)
    from (select * from campaigns order by view_sessions desc,name,campaign,creative limit 500) c),'[]'::jsonb)
  )
 );
end $$;

revoke all on function public.edb_create_offer_checkout(uuid,uuid,uuid[],text,uuid,uuid[],integer),
 public.edb_campaign_offer_report(timestamptz,timestamptz,uuid,text) from public,anon,authenticated;
grant execute on function public.edb_create_offer_checkout(uuid,uuid,uuid[],text,uuid,uuid[],integer),
 public.edb_campaign_offer_report(timestamptz,timestamptz,uuid,text) to service_role;

commit;

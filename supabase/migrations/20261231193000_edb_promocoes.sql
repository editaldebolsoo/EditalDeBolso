create table edb_private.coupons (
 code text primary key check(code ~ '^EDB[A-Z0-9]{10}$'),
 mode text not null check(mode in ('live','test')), kind text not null check(kind in ('percent','fixed')),
 amount int not null check(amount between 1 and 1000000 and (kind!='percent' or amount<=99)),
 max_uses int not null check(max_uses between 1 and 100000), active boolean not null default true,
 product_id uuid references public.products(id), created_at timestamptz default now() not null,
 created_by uuid not null
);
create table edb_private.coupon_orders(
 order_id uuid primary key references public.orders(id),code text references edb_private.coupons(code) not null,
 subtotal int not null, discount int not null check(discount>0 and discount<subtotal),created_at timestamptz not null default now()
);
create index edb_coupon_code on edb_private.coupon_orders(code);
create table edb_private.internal_orders(order_id uuid primary key references public.orders(id),actor uuid not null,created_at timestamptz default now());
alter table edb_private.coupons enable row level security;
alter table edb_private.coupon_orders enable row level security;
alter table edb_private.internal_orders enable row level security;
revoke all on edb_private.coupons,edb_private.coupon_orders,edb_private.internal_orders from public,anon,authenticated;

create function public.edb_coupon(p_mode text,p_code text,p_products uuid[],p_args jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c edb_private.coupons; subtotal int; eligible int; discount int; net int; oid1 uuid;
 buyer text:=p_args->>'p_email'; uid uuid:=(p_args->>'p_customer')::uuid; k uuid:=(p_args->>'p_key')::uuid;
 recorded edb_private.coupon_orders; invalid constant jsonb:='{"ok":false}'; n int; pid uuid:=(p_args->>'p_primary')::uuid;
 offers uuid[]:=array(select jsonb_array_elements_text(p_args->'p_offers')::uuid);
begin
 if p_products is null or cardinality(p_products) not between 1 and 12 then return invalid; end if;
 select * into c from edb_private.coupons where code=p_code and mode=p_mode for update;
 if not found then return invalid; end if;
 if p_args is not null then
  if k is null or (buyer is null)=(uid is null) then return invalid; end if;
  perform pg_advisory_xact_lock(hashtextextended(case when buyer is not null then 'guest:'||buyer||':'||k::text||':'||p_mode else uid::text||':'||k::text end,0));
  select id into oid1 from public.orders where payment_mode=p_mode and
    ((buyer is not null and guest_email=buyer and guest_checkout_key=k) or (uid is not null and customer_id=uid and checkout_key=k));
  if found then
   select * into recorded from edb_private.coupon_orders where order_id=oid1 and code=c.code;
   if not found or recorded.subtotal is distinct from (p_args->>'p_expected_cents')::int
    or (recorded.subtotal-recorded.discount) is distinct from (p_args->>'net')::int
    or not exists(select 1 from public.orders where id=oid1 and payment_status='pending')
    or cardinality(p_products)<>(select count(*) from public.order_items where order_id=oid1 and product_id=any(p_products))
    or cardinality(p_products)<>(select count(*) from public.order_items where order_id=oid1)
   then return invalid;end if;
   return jsonb_build_object('ok',true,'id',oid1);
  end if;
 end if;
 if not c.active or (select count(*) from edb_private.coupon_orders r join public.orders o on o.id=r.order_id where r.code=c.code and (o.payment_status not in ('cancelled','rejected') or o.approved_at is not null))>=c.max_uses then return invalid; end if;
 perform 1 from public.products where id=any(p_products) order by id for share;
 select count(*),sum(price_cents),sum(price_cents) filter(where c.product_id is null or id=c.product_id)
 into n,subtotal,eligible from public.products where id=any(p_products) and active and deleted_at is null and archived_at is null;
 if n<>cardinality(p_products) or eligible is null then return invalid;end if;
 discount:=case when c.kind='percent' then round(eligible::numeric*c.amount/100)::int else c.amount end;
 net:=subtotal-discount;
 if net<100 or discount<1 or eligible-discount < (case when c.product_id is null then n else 1 end) then return invalid;end if;
 if p_args is null then return jsonb_build_object('ok',true,'subtotal',subtotal,'discount',discount,'net',net);end if;
 if subtotal is distinct from (p_args->>'p_expected_cents')::int or net is distinct from (p_args->>'net')::int then return invalid;end if;
 oid1:=public.edb_checkout_origin(p_args->>'p_ip',k,p_products,p_mode,uid,buyer,pid,offers,subtotal);
 if oid1 is null then return invalid;end if;
 if not exists(select 1 from public.orders where id=oid1 and total_cents=subtotal and preference_id is null and payment_status='pending' and created_at=transaction_timestamp()) then raise exception 'Checkout alterado';end if;
 -- Distribuir em centavos, com ao menos um centavo por item.
 with weights as (
 select product_id,price_cents,sum(price_cents-1) over(order by product_id) as running,
 sum(price_cents-1) over() as capacity from public.order_items where order_id=oid1 and (c.product_id is null or product_id=c.product_id)
 ) update public.order_items i set price_cents=i.price_cents-
 (floor(w.running*discount::numeric/w.capacity)-floor((w.running-w.price_cents+1)*discount::numeric/w.capacity))::int
 from weights w where i.order_id=oid1 and i.product_id=w.product_id;
 if (select sum(price_cents) from public.order_items where order_id=oid1) is distinct from net::bigint then raise exception 'Total divergente';end if;
 update public.orders set total_cents=net where id=oid1;
 insert into edb_private.coupon_orders(order_id,code,subtotal,discount) values(oid1,c.code,subtotal,discount);
 return jsonb_build_object('ok',true,'id',oid1);
end $$;
revoke all on function public.edb_coupon(text,text,uuid[],jsonb) from public,anon,authenticated;
grant execute on function public.edb_coupon(text,text,uuid[],jsonb) to service_role;
create function public.edb_commercial(p_actor uuid,p_mode text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare op text:=p_data->>'op'; vcode text:=p_data->>'code'; oid1 uuid:=(p_data->>'order')::uuid; since_date timestamptz:=(date_trunc('day',now() at time zone 'America/Maceio') at time zone 'America/Maceio') - interval '29 days';
begin
 if not exists(select 1 from public.admins where user_id=p_actor) or p_mode not in ('live','test') then raise exception 'Acesso negado';end if;
 if op='create' then
 insert into edb_private.coupons(code,mode,kind,amount,max_uses,product_id,created_by)
 values(vcode,p_mode,p_data->>'kind',(p_data->>'amount')::int,(p_data->>'limit')::int,(p_data->>'product')::uuid,p_actor);
 elsif op in ('pause','activate') then
 update edb_private.coupons set active=op='activate' where code=vcode and mode=p_mode;
 if not found then raise exception 'Cupom ausente';end if;
 elsif op in ('internal','external') then
 if not exists(select 1 from public.orders where id=oid1 and payment_mode=p_mode) then raise exception 'Pedido ausente';end if;
 if op='internal' then insert into edb_private.internal_orders values(oid1,p_actor,now()) on conflict do nothing;
 else delete from edb_private.internal_orders where order_id=oid1; end if;
 elsif op is distinct from 'list' then raise exception 'Operação inválida';end if;
 if op<>'list' then
 insert into public.audit_log(actor,action,reason,order_id) values(p_actor,'commercial_'||op,coalesce(vcode,'Classificação no relatório comercial'),oid1);
 return jsonb_build_object('ok',true,'code',vcode);
 end if;
 return (with recent as (
 select o.id,o.payment_status as status,o.total_cents,o.created_at,o.customer_id,o.guest_email_sent_at,o.guest_email is not null as guest, o.approved_at,o.access_override
 from public.orders o where o.created_at>=since_date and o.payment_mode=p_mode and not exists(select 1 from edb_private.internal_orders x where x.order_id=o.id)
 ), stats as (
 select count(*) as orders,count(*) filter(where status='approved') paid,
 (select count(distinct coalesce(o.customer_id::text,lower(o.guest_email))) from recent a join public.orders o on o.id=a.id where a.status='approved') buyers,
 count(*) filter(where status='refunded') refunded,count(*) filter(where status='pending') pending,
 coalesce(sum(total_cents) filter(where status='approved'),0) as revenue,
 count(*) filter(where status='approved' and guest and guest_email_sent_at is null and approved_at<now()-interval '10 minutes') missing_mail,
 count(*) filter(where status in ('refunded','charged_back') and access_override='grant') access_review,
 count(*) filter(where status='pending' and created_at<now()-interval '1 hour') overdue from recent
 ), costs as (select coalesce(sum(amount_cents),0) expenses,coalesce(sum(amount_cents) filter(where category='ads'),0) ads,
 coalesce(sum(amount_cents) filter(where category='gateway'),0) fees from public.edb_expenses where voided_at is null and occurred_on between (since_date at time zone 'America/Maceio')::date and (now() at time zone 'America/Maceio')::date and p_mode='live')
 select jsonb_build_object(
 'alerts',jsonb_build_object(
 'downloads',(select count(*) from (select customer_id from public.edb_download_log where created_at>now()-interval '1 hour' and payment_mode=p_mode group by customer_id having count(*)>=30)t),
 'security',(select count(*) from public.edb_security_log where created_at>now()-interval '1 hour' and outcome in ('deny','failed','error','denied')),
 'webhooks',(select count(*) from public.webhook_log where created_at>now()-interval '1 day' and outcome like 'error:%'),
 'queue',(select count(*) from public.edb_marketing_outbox where state in ('failed','dead'))),
 'funnel',(select coalesce(jsonb_agg(t),'[]') from (select event_name,count(distinct session_id) sessions from public.edb_analytics_events where created_at>=since_date and p_mode='live' group by event_name)t),
 'stats',(select to_jsonb(stats)||to_jsonb(costs) from stats,costs),
 'internal',(select coalesce(jsonb_agg(x.order_id),'[]') from edb_private.internal_orders x join public.orders o on o.id=x.order_id where o.payment_mode=p_mode),
 'coupons',(select coalesce(jsonb_agg(to_jsonb(a)),'[]') from (
 select c.code,c.kind,c.amount,c.max_uses,c.active,c.product_id,c.created_at,
 count(o.id) filter(where o.payment_status in ('approved','refunded','charged_back','in_mediation') or o.approved_at is not null) used,
 count(o.id) filter(where o.payment_status='pending' and o.approved_at is null) reserved
 from edb_private.coupons c left join edb_private.coupon_orders r on r.code=c.code left join public.orders o on o.id=r.order_id
 where c.mode=p_mode group by c.code order by c.created_at desc limit 500) a),
 'ranking',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (
 select i.product_id, count(*) orders,count(*) filter(where o.status='approved') paid,coalesce(sum(i.price_cents) filter(where o.status='approved'),0) revenue,
 coalesce((select sum(e.amount_cents) from public.edb_expenses e where e.product_id=i.product_id and e.voided_at is null and e.occurred_on between (since_date at time zone 'America/Maceio')::date and (now() at time zone 'America/Maceio')::date and p_mode='live'),0) costs
 from recent o join public.order_items i on i.order_id=o.id group by i.product_id order by revenue desc,orders desc limit 100)t),
 'days',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (select (created_at at time zone 'America/Maceio')::date as day,count(*) orders,count(*) filter(where status='approved') paid,coalesce(sum(total_cents) filter(where status='approved'),0) revenue from recent group by 1 order by 1 desc)t),
 'campaigns',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (
 select coalesce(nullif(a.attribution->>'utm_campaign',''),'Sem atribuição') campaign,coalesce(a.attribution->>'utm_content','') variant,count(*) orders,count(*) filter(where status='approved') paid,coalesce(sum(total_cents) filter(where status='approved'),0) revenue from recent r left join public.edb_analytics_order a on a.order_id=r.id group by 1,2 order by 3 desc limit 100)t)
 ));
end $$;
revoke all on function public.edb_commercial(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.edb_commercial(uuid,text,jsonb) to service_role;

create table edb_private.study (
 owner_id uuid references public.customers(id) on delete cascade,
 product_id uuid references public.products(id) on delete cascade,
 mode text check(mode in ('live','test')),favorite boolean not null default false,
 completed uuid[] not null default '{}',rating int check(rating between 1 and 5),
 primary key(owner_id,product_id,mode)
);
alter table edb_private.study enable row level security;
revoke all on edb_private.study from public,anon,authenticated;
create function public.edb_study(p_customer uuid,p_mode text,p_product uuid,p_action text,p_value int,p_material uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare paid boolean;
begin
 if p_action='summary' then
  return (select jsonb_build_object('count',count(*),'average',round(avg(rating),1)) from edb_private.study s
   where s.mode='live' and s.product_id=p_product and rating is not null and exists(
   select 1 from public.orders o join public.order_items i on i.order_id=o.id where o.customer_id=s.owner_id and o.payment_mode='live' and o.payment_status='approved' and o.access_override<>'block' and i.product_id=s.product_id and not exists(select from edb_private.internal_orders z where z.order_id=o.id)));
 end if;
 if p_action='list' then
 return (select coalesce(jsonb_agg(jsonb_build_object('id',s.product_id,'favorite',s.favorite,'completed',s.completed,'rating',s.rating)),'[]')
 from edb_private.study s join public.accessible_products(p_customer,p_mode) a on a.product_id=s.product_id
 where owner_id=p_customer and mode=p_mode);
 end if;
 if p_action not in ('star','done','rate') or p_value is null or not exists(select from public.accessible_products(p_customer,p_mode) a where a.product_id=p_product) then return null;end if;
 if p_action='done' and not exists(select from public.materials where id=p_material and product_id=p_product and retired_at is null) then return null;end if;
 if p_action='rate' and not exists(select from public.orders o join public.order_items i on i.order_id=o.id where o.customer_id=p_customer and o.payment_mode=p_mode and o.payment_status='approved' and i.product_id=p_product and o.access_override<>'block' and not exists(select from edb_private.internal_orders z where z.order_id=o.id)) then return null;end if;
 insert into edb_private.study(owner_id,product_id,mode) values(p_customer,p_product,p_mode) on conflict do nothing;
 update edb_private.study set favorite=case when p_action='star' then p_value=1 else favorite end,
 rating=case when p_action='rate' then nullif(p_value,0) else rating end,
 completed=case when p_action='done' then array_remove(completed,p_material)||case when p_value=1 then array[p_material] else '{}'::uuid[] end else completed end
 where owner_id=p_customer and product_id=p_product and mode=p_mode;
 return '{"ok":true}'::jsonb;
end $$;
revoke all on function public.edb_study(uuid,text,uuid,text,int,uuid) from public,anon,authenticated;
grant execute on function public.edb_study(uuid,text,uuid,text,int,uuid) to service_role;
create function edb_private.remove_study() returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from edb_private.study where owner_id=new.id;
 return new;
end $$;
revoke all on function edb_private.remove_study() from public,anon,authenticated;
create trigger edb_study_cleanup after update of email on public.customers for each row when (new.email like '%@deleted.invalid') execute function edb_private.remove_study();

create table edb_private.opportunities(
 id uuid primary key default gen_random_uuid(), mode text not null, title text not null,
 exam_date date not null, data jsonb not null, actor uuid not null, created_at timestamptz default now()
);
alter table edb_private.opportunities enable row level security;
revoke all on edb_private.opportunities from public,anon,authenticated;
create function public.edb_opportunities(p_actor uuid,p_mode text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare op text:=p_data->>'op';
begin
 if not exists(select 1 from public.admins where user_id=p_actor) or p_mode not in ('live','test') then raise exception 'Acesso negado';end if;
 if op='add' then
 insert into edb_private.opportunities(mode,title,exam_date,data,actor) values(p_mode,p_data->>'title',(p_data->>'date')::date,p_data,p_actor);
 insert into public.audit_log(actor,action,reason) values(p_actor,'radar_add',p_data->>'title');
 elsif op='archive' then
 update edb_private.opportunities set data=data||'{"archived":true}' where mode=p_mode and id=(p_data->>'id')::uuid;
 insert into public.audit_log(actor,action,reason) values(p_actor,'radar_archive',p_data->>'id');
 elsif op is distinct from 'list' then raise exception 'Dados inválidos';end if;
 return (select coalesce(jsonb_agg(t),'[]') from (select id,data from edb_private.opportunities where mode=p_mode and not(data?'archived') order by exam_date limit 200)t);
end $$;
revoke all on function public.edb_opportunities(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.edb_opportunities(uuid,text,jsonb) to service_role;

create table edb_private.reminder (
 order_id uuid primary key references public.orders(id) on delete cascade,
 opted_at timestamptz not null default now(), claimed_at timestamptz
);
alter table edb_private.reminder enable row level security;
revoke all on edb_private.reminder from public,anon,authenticated;
create function public.edb_reminder(p_id uuid,p_op text) returns jsonb language plpgsql security definer set search_path='' as $$
declare recipient jsonb;
begin
 if p_op='opt' then
  insert into edb_private.reminder(order_id) select id from public.orders
   where id=p_id and payment_mode='live' and payment_status='pending' and created_at>now()-interval '15 min' and customer_id is not null
  on conflict do nothing;
 elsif p_op='due' then
  delete from edb_private.reminder where opted_at<now()-interval '48 hours';
  return (select coalesce(jsonb_agg(t.id),'[]') from (select o.id from public.orders o join edb_private.reminder r on r.order_id=o.id
    where r.claimed_at is null and r.opted_at between now()-interval '24 hours' and now()-interval '1 hour' and o.payment_status='pending' and o.checkout_url is not null order by r.opted_at limit 3)t);
 elsif p_op='claim' then
  with one as (
   update edb_private.reminder r set claimed_at=now() from public.orders o join public.customers c on c.id=o.customer_id
   where r.order_id=p_id and o.id=p_id and o.payment_mode='live' and o.payment_status='pending' and c.email not like '%@deleted.invalid'
   and r.claimed_at is null and r.opted_at between now()-interval '24 hours' and now()-interval '1 hour'
   and not exists(select 1 from public.orders newer where newer.customer_id=o.customer_id and newer.id<>o.id and newer.created_at>=o.created_at and newer.payment_status='approved')
   returning c.email)
   select to_jsonb(one) into recipient from one;return recipient;
 end if;
 return '{}'::jsonb;
end $$;
revoke all on function public.edb_reminder(uuid,text) from public,anon,authenticated;
grant execute on function public.edb_reminder(uuid,text) to service_role;

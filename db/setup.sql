-- Execute somente em um projeto NOVO, dedicado ao Edital de Bolso.
begin;
create table public.customers (id uuid primary key references auth.users(id) on delete restrict, email text not null, created_at timestamptz not null default now());
create unique index customers_email_idx on public.customers(lower(email));
create table public.admins (user_id uuid primary key references auth.users(id) on delete cascade, created_at timestamptz not null default now());
create table public.products (id uuid primary key default gen_random_uuid(), org text not null check(length(org) between 1 and 80), name text not null check(length(name) between 1 and 160), description text not null check(length(description) between 1 and 5000), kind text not null check(kind in ('resumo','simulado','kit')), exam_role text not null default '' check(length(exam_role)<=120), exam_board text not null default '' check(length(exam_board)<=100), question_count integer check(question_count between 1 and 10000), includes_text text not null default '' check(length(includes_text)<=2000), price_cents integer not null check(price_cents between 100 and 1000000), active boolean not null default false, created_at timestamptz not null default now());
create table public.materials (id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete restrict, name text not null check(length(name) between 1 and 160), storage_path text not null unique, created_at timestamptz not null default now());
create index materials_product_idx on public.materials(product_id);
create table public.orders (id uuid primary key default gen_random_uuid(), customer_id uuid not null references public.customers(id) on delete restrict, checkout_key uuid not null, payment_mode text not null check(payment_mode in ('test','live')), total_cents integer not null check(total_cents>0), payment_status text not null default 'pending' check(payment_status in ('pending','approved','rejected','refunded','charged_back','in_mediation','cancelled')), access_override text not null default 'default' check(access_override in ('default','grant','block')), preference_id text, checkout_url text, last_reconciled_at timestamptz, created_at timestamptz not null default now(), unique(customer_id,checkout_key,payment_mode));
create index orders_customer_idx on public.orders(customer_id,created_at desc);
create index orders_reconcile_idx on public.orders(payment_mode,last_reconciled_at);
create index orders_status_idx on public.orders(payment_status,created_at desc);
create table public.order_items (order_id uuid not null references public.orders(id) on delete restrict, product_id uuid not null references public.products(id) on delete restrict, title text not null, price_cents integer not null check(price_cents>0), primary key(order_id,product_id));
create index order_items_product_idx on public.order_items(product_id);
create table public.payments (id text primary key, order_id uuid not null references public.orders(id) on delete restrict, status text not null, amount_cents integer not null, updated_at timestamptz not null, recorded_at timestamptz not null default now());
create index payments_order_idx on public.payments(order_id);
create table public.manual_grants (customer_id uuid not null references public.customers(id) on delete restrict, product_id uuid not null references public.products(id) on delete restrict, payment_mode text not null check(payment_mode in ('test','live')), active boolean not null default true, updated_at timestamptz not null default now(), primary key(customer_id,product_id,payment_mode));
create table public.audit_log (id bigint generated always as identity primary key, actor uuid references auth.users(id) on delete set null, action text not null, order_id uuid references public.orders(id), customer_id uuid references public.customers(id), product_id uuid references public.products(id), reason text not null, created_at timestamptz not null default now());
create table public.webhook_log (id bigint generated always as identity primary key, payment_id text, outcome text not null, created_at timestamptz not null default now());
-- As tabelas não são acessíveis pelo navegador. O backend valida a identidade em cada operação.
do $$ declare t text; begin foreach t in array array['customers','admins','products','materials','orders','order_items','payments','manual_grants','audit_log','webhook_log'] loop execute format('alter table public.%I enable row level security',t); execute format('revoke all on public.%I from public, anon, authenticated',t); execute format('grant select, insert, update, delete on public.%I to service_role',t); end loop; end $$;
grant usage, select on all sequences in schema public to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('materials','materials',false,52428800,array['application/pdf']);
-- Não criar políticas de leitura pública ou autenticada para o bucket. Downloads são assinados no servidor.
create function public.create_checkout(p_customer uuid,p_key uuid,p_products uuid[],p_mode text) returns uuid language plpgsql security invoker set search_path='' as $$
declare oid uuid; total integer; found_count integer; begin
  perform pg_advisory_xact_lock(hashtextextended(p_customer::text||':'||p_key::text,0));
  select id into oid from public.orders where customer_id=p_customer and checkout_key=p_key and payment_mode=p_mode;
  if oid is not null then return oid; end if;
  if cardinality(p_products)<1 or cardinality(p_products)>12 then raise exception 'Invalid cart'; end if;
  -- Lock catalog rows while calculating price and copying order lines.
  perform 1 from public.products where id=any(p_products) order by id for share;
  select count(*),sum(price_cents) into found_count,total from public.products p where p.id=any(p_products) and p.active and exists(select 1 from public.materials m where m.product_id=p.id);
  if found_count<>cardinality(p_products) or total is null then raise exception 'Unavailable product'; end if;
  insert into public.orders(customer_id,checkout_key,payment_mode,total_cents) values(p_customer,p_key,p_mode,total) returning id into oid;
  insert into public.order_items(order_id,product_id,title,price_cents) select oid,id,name,price_cents from public.products where id=any(p_products);
  return oid;
end $$;
create function public.record_payment(p_order uuid,p_payment text,p_status text,p_amount integer,p_updated timestamptz) returns text language plpgsql security invoker set search_path='' as $$
declare o public.orders%rowtype; result text; begin
 select * into o from public.orders where id=p_order for update;
 if not found or o.total_cents<>p_amount then raise exception 'Payment mismatch'; end if;
 if p_status not in ('pending','approved','rejected','refunded','charged_back','in_mediation','cancelled') then raise exception 'Invalid status'; end if;
 insert into public.payments(id,order_id,status,amount_cents,updated_at) values(p_payment,p_order,p_status,p_amount,p_updated)
 on conflict(id) do update set status=excluded.status,updated_at=excluded.updated_at,recorded_at=now()
 where public.payments.order_id=excluded.order_id and (public.payments.updated_at<excluded.updated_at or (public.payments.updated_at=excluded.updated_at and public.payments.status not in ('refunded','charged_back','in_mediation') and excluded.status in ('refunded','charged_back','in_mediation')));
 if not exists(select 1 from public.payments where id=p_payment and order_id=p_order) then raise exception 'Payment attached to another order'; end if;
 -- A payment rejected on a second attempt must not undo a valid first payment.
 -- An independently approved payment retains access; disputes of every valid payment remove it.
 select case when bool_or(status='approved') then 'approved' when bool_or(status='charged_back') then 'charged_back' when bool_or(status='in_mediation') then 'in_mediation' when bool_or(status='refunded') then 'refunded' when bool_or(status='pending') then 'pending' when bool_or(status='rejected') then 'rejected' else 'cancelled' end into result from public.payments where order_id=p_order;
 update public.orders set payment_status=result,access_override=case when result in ('charged_back','refunded','in_mediation') and access_override='grant' then 'default' else access_override end where id=p_order;
 return result;
end $$;
create function public.set_order_access(p_actor uuid,p_order uuid,p_override text,p_reason text) returns void language plpgsql security invoker set search_path='' as $$
declare cid uuid; begin
 if not exists(select 1 from public.admins where user_id=p_actor) then raise exception 'Forbidden'; end if;
 if p_override not in ('default','grant','block') or length(trim(p_reason))<8 or length(p_reason)>1000 then raise exception 'Invalid action or reason'; end if;
 update public.orders set access_override=p_override where id=p_order returning customer_id into cid;
 if not found then raise exception 'Order not found'; end if;
 insert into public.audit_log(actor,action,order_id,customer_id,reason) values(p_actor,'order_access_'||p_override,p_order,cid,p_reason);
end $$;
create function public.set_direct_grant(p_actor uuid,p_customer uuid,p_product uuid,p_active boolean,p_reason text,p_mode text) returns void language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.admins where user_id=p_actor) then raise exception 'Forbidden'; end if;
 if length(trim(p_reason))<8 or length(p_reason)>1000 then raise exception 'Invalid reason'; end if;
 if p_active and not exists(select 1 from public.materials where product_id=p_product) then raise exception 'No file'; end if;
 insert into public.manual_grants(customer_id,product_id,active,payment_mode) values(p_customer,p_product,p_active,p_mode) on conflict(customer_id,product_id,payment_mode) do update set active=excluded.active,updated_at=now();
 insert into public.audit_log(actor,action,customer_id,product_id,reason) values(p_actor,case when p_active then 'direct_grant_'||p_mode else 'direct_revoke_'||p_mode end,p_customer,p_product,p_reason);
end $$;
create function public.accessible_products(p_customer uuid,p_mode text) returns table(product_id uuid) language sql stable security invoker set search_path='' as $$
 select i.product_id from public.order_items i join public.orders o on o.id=i.order_id where o.customer_id=p_customer and o.payment_mode=p_mode and (o.access_override='grant' or (o.access_override='default' and o.payment_status='approved'))
 union select g.product_id from public.manual_grants g where g.customer_id=p_customer and g.payment_mode=p_mode and g.active;
$$;
revoke execute on function public.create_checkout(uuid,uuid,uuid[],text),public.record_payment(uuid,text,text,integer,timestamptz),public.set_order_access(uuid,uuid,text,text),public.set_direct_grant(uuid,uuid,uuid,boolean,text,text),public.accessible_products(uuid,text) from public,anon,authenticated;
grant execute on function public.create_checkout(uuid,uuid,uuid[],text),public.record_payment(uuid,text,text,integer,timestamptz),public.set_order_access(uuid,uuid,text,text),public.set_direct_grant(uuid,uuid,uuid,boolean,text,text),public.accessible_products(uuid,text) to service_role;
commit;
-- Depois de criar/confirmar a conta de cada sócio no Supabase Auth:
-- insert into public.admins(user_id) select id from auth.users where lower(email)=lower('EMAIL_REAL_DO_SOCIO');

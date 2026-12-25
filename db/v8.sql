-- V8 incremental: only the existing dedicated Edital de Bolso database.
begin;
alter table public.products add column if not exists landing jsonb not null default '{}'::jsonb check(jsonb_typeof(landing)='object' and octet_length(landing::text)<=40000);
alter table public.orders add column if not exists approved_at timestamptz;
create index if not exists edb_orders_approved_idx on public.orders(approved_at) where payment_mode='live';
create table if not exists public.edb_preview_assets(
 id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete restrict,
 kind text not null check(kind in ('cover','gallery','sample')), name text not null check(length(name) between 1 and 160),
 mime text not null check(mime in ('image/jpeg','image/png','image/webp','application/pdf')),
 storage_path text not null unique, created_at timestamptz not null default now(),
 check(kind='sample' or mime<>'application/pdf')
);
create unique index if not exists edb_preview_cover_idx on public.edb_preview_assets(product_id) where kind='cover';
create index if not exists edb_preview_product_idx on public.edb_preview_assets(product_id);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('edb-previews','edb-previews',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict(id) do nothing;
create table if not exists public.edb_marketing_consent(
 id uuid primary key, marketing boolean not null default false, analytics boolean not null default false,
 version text not null, updated_at timestamptz not null default now(), expires_at timestamptz not null
);
create index if not exists edb_consent_expiry_idx on public.edb_marketing_consent(expires_at);
create table if not exists public.edb_marketing_pixel(
 product_id uuid primary key references public.products(id) on delete restrict,
 mode text not null default 'default' check(mode in ('default','disabled','custom')),
 pixel_id text check(pixel_id ~ '^[0-9]{5,24}$'),
 check((mode='custom' and pixel_id is not null) or (mode<>'custom' and pixel_id is null))
);
create table if not exists public.edb_marketing_order(
 order_id uuid primary key references public.orders(id) on delete restrict,
 consent_id uuid not null references public.edb_marketing_consent(id), attribution jsonb not null default '{}',
 pixel_snapshot jsonb not null default '{}', client_user_agent text not null default '' check(length(client_user_agent)<=512),
 created_at timestamptz not null default now()
);
create index if not exists edb_marketing_order_consent_idx on public.edb_marketing_order(consent_id);
create table if not exists public.edb_marketing_outbox(
 event_id text primary key, order_id uuid not null references public.orders(id) on delete restrict,
 pixel_id text not null check(pixel_id ~ '^[0-9]{5,24}$'), consent_id uuid not null references public.edb_marketing_consent(id),
 event_time bigint not null, custom_data jsonb not null,
 state text not null default 'queued' check(state in ('queued','sending','sent','cancelled','failed')),
 attempts int not null default 0, lease_id uuid, next_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create index if not exists edb_marketing_queue_idx on public.edb_marketing_outbox(state,next_at);
create index if not exists edb_marketing_outbox_consent_idx on public.edb_marketing_outbox(consent_id);
create table if not exists public.edb_analytics_events(
 id uuid primary key default gen_random_uuid(), consent_id uuid not null references public.edb_marketing_consent(id) on delete cascade,
 session_id uuid not null, product_id uuid not null references public.products(id) on delete restrict,
 event_name text not null check(event_name in ('ViewContent','ViewSample','AddToCart','InitiateCheckout','Purchase')),
 event_key text not null, attribution jsonb not null default '{}', created_at timestamptz not null default now(),
 unique(consent_id,session_id,product_id,event_name,event_key)
);
create index if not exists edb_analytics_time_idx on public.edb_analytics_events(created_at,product_id);
create index if not exists edb_analytics_consent_idx on public.edb_analytics_events(consent_id,created_at);
create table if not exists public.edb_analytics_order(
 order_id uuid primary key references public.orders(id) on delete restrict, consent_id uuid not null references public.edb_marketing_consent(id) on delete cascade,
 session_id uuid not null, attribution jsonb not null default '{}', created_at timestamptz not null default now()
);
create index if not exists edb_analytics_order_consent_idx on public.edb_analytics_order(consent_id);
do $$ declare t text; begin foreach t in array array['edb_preview_assets','edb_marketing_consent','edb_marketing_pixel','edb_marketing_order','edb_marketing_outbox','edb_analytics_events','edb_analytics_order'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select,insert,update,delete on public.%I to service_role',t);
end loop; end $$;
-- Both categories are withdrawn atomically. Never revive a consent ID.
create or replace function public.edb_marketing_revoke(p_id uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
 update public.edb_marketing_consent set marketing=false,analytics=false,updated_at=now() where id=p_id;
 update public.edb_marketing_outbox set state='cancelled',lease_id=null where consent_id=p_id and state in ('queued','sending');
 update public.edb_marketing_order set attribution='{}'::jsonb,client_user_agent='' where consent_id=p_id;
 delete from public.edb_analytics_events where consent_id=p_id;
 delete from public.edb_analytics_order where consent_id=p_id;
end $$;
create or replace function public.edb_marketing_choose(p_old uuid,p_new uuid,p_analytics boolean,p_marketing boolean) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_old is not null then perform public.edb_marketing_revoke(p_old); end if;
 -- Bound anonymous preference writes; revocation above is never blocked by this cap.
 perform pg_advisory_xact_lock(82489176);
 if (select count(*) from public.edb_marketing_consent where updated_at>now()-interval '1 minute')>=300 then return false; end if;
 insert into public.edb_marketing_consent(id,marketing,analytics,version,expires_at) values(p_new,p_marketing,p_analytics,'edb-marketing-2',now()+interval '180 days');
 return true;
end $$;
create or replace function public.edb_marketing_claim(p_limit integer default 3) returns setof public.edb_marketing_outbox language plpgsql security invoker set search_path='' as $$
begin
 update public.edb_marketing_outbox o set state='cancelled',lease_id=null where o.state in ('queued','sending') and not exists(select 1 from public.edb_marketing_consent c where c.id=o.consent_id and c.marketing and c.version='edb-marketing-2' and c.expires_at>now());
 update public.edb_marketing_outbox set state='failed',lease_id=null where state in ('queued','sending') and (attempts>=8 or event_time<extract(epoch from now()-interval '24 hours'));
 return query with candidates as (select event_id from public.edb_marketing_outbox where state in ('queued','sending') and next_at<=now() order by next_at limit least(greatest(p_limit,1),10) for update skip locked)
 update public.edb_marketing_outbox o set state='sending',attempts=o.attempts+1,lease_id=gen_random_uuid(),next_at=now()+interval '2 minutes' from candidates c where o.event_id=c.event_id returning o.*;
end $$;
-- Preserve V7's payment function; only a trusted post-verification caller records approval date.
create or replace function public.edb_verified_approval(p_order uuid,p_payment text,p_approved_at timestamptz) returns timestamptz language plpgsql security invoker set search_path='' as $$
declare result timestamptz;
begin
 if p_approved_at is null or p_approved_at>now()+interval '1 minute' then return null; end if;
 update public.orders o set approved_at=coalesce(o.approved_at,p_approved_at)
 where o.id=p_order and o.payment_mode='live' and o.payment_status='approved' and p_approved_at>=o.created_at-interval '5 minutes'
 and exists(select 1 from public.payments p where p.id=p_payment and p.order_id=o.id and p.status='approved' and p.amount_cents=o.total_cents)
 returning approved_at into result;
 return result;
end $$;
create or replace function public.edb_analytics_ingest(p_consent uuid,p_session uuid,p_product uuid,p_event text,p_key text,p_utm jsonb) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from public.edb_marketing_consent where id=p_consent and analytics and version='edb-marketing-2' and expires_at>now() for update;
 if not found then return false; end if;
 if p_event not in ('ViewContent','ViewSample','AddToCart','InitiateCheckout','Purchase') or length(p_key)>100 or octet_length(p_utm::text)>1024 then return false; end if;
 if p_event in ('ViewContent','ViewSample','AddToCart') then
  if not exists(select 1 from public.products where id=p_product and active) then return false; end if;
  if (select count(*) from public.edb_analytics_events where consent_id=p_consent and created_at>now()-interval '1 hour')>=100 then return false; end if;
 elsif not exists(select 1 from public.orders o join public.order_items i on i.order_id=o.id where o.id::text=p_key and i.product_id=p_product and o.payment_mode='live' and (p_event<>'Purchase' or (o.payment_status='approved' and o.approved_at is not null))) then return false;
 end if;
 insert into public.edb_analytics_events(consent_id,session_id,product_id,event_name,event_key,attribution)
 values(p_consent,p_session,p_product,p_event,p_key,p_utm) on conflict do nothing;
 return found;
end $$;
create or replace function public.edb_analytics_report(p_start timestamptz,p_end timestamptz,p_product uuid default null,p_org text default null) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if p_end<=p_start or p_end-p_start>interval '93 days' then raise exception 'Invalid range'; end if;
 with e as (select e.* from public.edb_analytics_events e join public.products p on p.id=e.product_id where e.created_at>=p_start and e.created_at<p_end and (p_product is null or p.id=p_product) and (p_org is null or p.org=p_org)),
 products as (select product_id,count(*) filter(where event_name='ViewContent') views,count(distinct session_id) filter(where event_name='ViewContent') view_sessions,count(distinct session_id) filter(where event_name='ViewSample') sample_sessions,count(distinct session_id) filter(where event_name='AddToCart') cart_sessions,count(distinct session_id) filter(where event_name='InitiateCheckout') checkout_sessions,count(distinct session_id) filter(where event_name='Purchase') purchase_sessions,count(*) filter(where event_name='Purchase') attributed_orders from e group by product_id),
 campaigns as (select product_id,coalesce(attribution->>'utm_source','(sem UTM)') source,coalesce(attribution->>'utm_medium','') medium,coalesce(attribution->>'utm_campaign','') campaign,coalesce(attribution->>'utm_content','') creative,coalesce(attribution->>'utm_term','') term,count(distinct session_id) filter(where event_name='ViewContent') view_sessions,count(distinct session_id) filter(where event_name='AddToCart') cart_sessions,count(distinct session_id) filter(where event_name='InitiateCheckout') checkout_sessions,count(*) filter(where event_name='Purchase') attributed_orders from e group by 1,2,3,4,5,6),
 days as (select (created_at at time zone 'America/Maceio')::date as "day",count(*) filter(where event_name='ViewContent') views,count(distinct session_id) filter(where event_name='ViewContent') view_sessions,count(*) filter(where event_name='Purchase') purchase_product_events from e group by 1),
 totals as (select count(*) filter(where event_name='ViewContent') views,count(distinct session_id) filter(where event_name='ViewContent') view_sessions,count(distinct session_id) filter(where event_name='ViewSample') sample_sessions,count(distinct session_id) filter(where event_name='AddToCart') cart_sessions,count(distinct session_id) filter(where event_name='InitiateCheckout') checkout_sessions,count(distinct session_id) filter(where event_name='Purchase') purchase_sessions,count(distinct event_key) filter(where event_name='Purchase') attributed_orders from e)
 select jsonb_build_object('totals',(select to_jsonb(t) from totals t),'products',coalesce((select jsonb_agg(to_jsonb(p) order by p.views desc) from products p),'[]'::jsonb),'campaigns',coalesce((select jsonb_agg(to_jsonb(c) order by c.view_sessions desc) from (select * from campaigns order by view_sessions desc limit 500)c),'[]'::jsonb),'days',coalesce((select jsonb_agg(to_jsonb(d) order by d.day) from days d),'[]'::jsonb)) into result;
 return result;
end $$;
-- Financial numbers are from confirmed live provider records, NOT tracking.
-- Filtered revenue is the line subtotal, and each order is counted once.
create or replace function public.edb_financial_report(p_start timestamptz,p_end timestamptz,p_product uuid default null,p_org text default null) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if p_end<=p_start or p_end-p_start>interval '93 days' then raise exception 'Invalid range'; end if;
 with eligible as (select o.id,o.payment_status,o.approved_at,o.created_at,i.product_id,i.price_cents from public.orders o join public.order_items i on i.order_id=o.id join public.products p on p.id=i.product_id where o.payment_mode='live' and (p_product is null or i.product_id=p_product) and (p_org is null or p.org=p_org)
 and (o.payment_status='pending' or exists(select 1 from public.payments x where x.order_id=o.id and x.amount_cents=o.total_cents and x.status=o.payment_status))),
 paid as (select * from eligible where payment_status='approved' and approved_at>=p_start and approved_at<p_end),
 products as (select product_id,count(distinct id) approved_orders,sum(price_cents) approved_cents from paid group by product_id),
 totals as (select count(distinct id) approved_orders,coalesce(sum(price_cents),0) approved_cents from paid)
 select jsonb_build_object('totals',(select to_jsonb(t) from totals t) || jsonb_build_object(
 'pending_orders',(select count(distinct id) from eligible where payment_status='pending' and created_at>=p_start and created_at<p_end),
 'approved_without_date',(select count(distinct id) from eligible where payment_status='approved' and approved_at is null),
 'refunded_orders',(select count(distinct id) from eligible where payment_status in ('refunded','charged_back') and approved_at>=p_start and approved_at<p_end)),
 'products',coalesce((select jsonb_agg(to_jsonb(p) order by p.approved_cents desc) from products p),'[]'::jsonb),'basis','approval_date_current_status','currency','BRL') into result;
 return result;
end $$;
create or replace function public.edb_marketing_purge() returns void language plpgsql security invoker set search_path='' as $$
begin
 delete from public.edb_analytics_events where created_at<now()-interval '90 days';
 delete from public.edb_analytics_order where created_at<now()-interval '90 days';
 update public.edb_marketing_outbox set state='failed',lease_id=null where state in ('queued','sending') and event_time<extract(epoch from now()-interval '24 hours');
 delete from public.edb_marketing_outbox where created_at<now()-interval '90 days';
 delete from public.edb_marketing_order where created_at<now()-interval '90 days';
 delete from public.edb_marketing_consent c where expires_at<now() and not exists(select 1 from public.edb_marketing_order o where o.consent_id=c.id) and not exists(select 1 from public.edb_marketing_outbox o where o.consent_id=c.id);
end $$;
revoke all on function public.edb_marketing_revoke(uuid),public.edb_marketing_choose(uuid,uuid,boolean,boolean),public.edb_marketing_claim(integer),public.edb_verified_approval(uuid,text,timestamptz),public.edb_analytics_ingest(uuid,uuid,uuid,text,text,jsonb),public.edb_analytics_report(timestamptz,timestamptz,uuid,text),public.edb_financial_report(timestamptz,timestamptz,uuid,text),public.edb_marketing_purge() from public,anon,authenticated;
grant execute on function public.edb_marketing_revoke(uuid),public.edb_marketing_choose(uuid,uuid,boolean,boolean),public.edb_marketing_claim(integer),public.edb_verified_approval(uuid,text,timestamptz),public.edb_analytics_ingest(uuid,uuid,uuid,text,text,jsonb),public.edb_analytics_report(timestamptz,timestamptz,uuid,text),public.edb_financial_report(timestamptz,timestamptz,uuid,text),public.edb_marketing_purge() to service_role;
commit;

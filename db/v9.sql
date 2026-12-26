-- V9 additive security and administration. Apply only after V8.
begin;
create schema if not exists edb_private;
revoke all on schema edb_private from public,anon,authenticated;
grant usage on schema edb_private to service_role;
alter table public.products add column if not exists exam_stage text not null default 'unspecified' check(exam_stage in ('unspecified','pre','post'));
alter table public.products add column if not exists archived_at timestamptz;
alter table public.products add column if not exists updated_at timestamptz not null default now();
alter table public.materials add column if not exists version_no integer not null default 1 check(version_no>0);
alter table public.materials add column if not exists retired_at timestamptz;
alter table public.materials add column if not exists replaces_id uuid references public.materials(id) on delete restrict;
create unique index if not exists edb_material_replacement_idx on public.materials(replaces_id) where replaces_id is not null;
create table if not exists public.edb_rate_limits(
 scope text not null check(length(scope)<=50), subject_hash text not null check(subject_hash ~ '^[0-9a-f]{64}$'),
 window_start timestamptz not null, hits integer not null check(hits>0),
 primary key(scope,subject_hash,window_start)
);
create index if not exists edb_rate_expiry_idx on public.edb_rate_limits(window_start);
create table if not exists public.edb_admin_sessions(
 session_id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 first_seen timestamptz not null default now(), last_seen timestamptz not null default now(), revoked_at timestamptz,
 check(last_seen>=first_seen)
);
create index if not exists edb_admin_sessions_user_idx on public.edb_admin_sessions(user_id,last_seen desc);
create table if not exists public.edb_security_log(
 id uuid primary key default gen_random_uuid(), actor uuid references auth.users(id) on delete set null,
 event text not null check(length(event) between 1 and 80), outcome text not null check(outcome in ('ok','denied','error')),
 subject_hash text check(subject_hash is null or subject_hash ~ '^[0-9a-f]{64}$'),
 detail jsonb not null default '{}' check(octet_length(detail::text)<=4000), created_at timestamptz not null default now()
);
create index if not exists edb_security_log_time_idx on public.edb_security_log(created_at desc);
create table if not exists public.edb_download_log(
 id uuid primary key default gen_random_uuid(), customer_id uuid not null references public.customers(id) on delete restrict,
 material_id uuid not null references public.materials(id) on delete restrict,
 product_id uuid not null references public.products(id) on delete restrict,
 payment_mode text not null check(payment_mode in ('test','live')), created_at timestamptz not null default now()
);
create index if not exists edb_download_user_idx on public.edb_download_log(customer_id,created_at desc);
create index if not exists edb_download_product_idx on public.edb_download_log(product_id,created_at desc);
create table if not exists public.edb_product_history(
 id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete restrict,
 action text not null check(action in ('insert','update')), old_data jsonb, new_data jsonb not null, created_at timestamptz not null default now()
);
create index if not exists edb_product_history_idx on public.edb_product_history(product_id,created_at desc);
create table if not exists public.edb_expenses(
 id uuid primary key default gen_random_uuid(), product_id uuid references public.products(id) on delete restrict,
 occurred_on date not null, category text not null check(category in ('ads','gateway','editorial','tax','other')),
 amount_cents integer not null check(amount_cents between 1 and 100000000), note text not null default '' check(length(note)<=300),
 created_at timestamptz not null default now(), voided_at timestamptz
);
create index if not exists edb_expense_date_idx on public.edb_expenses(occurred_on,product_id) where voided_at is null;
do $$ declare t text; begin foreach t in array array['edb_rate_limits','edb_admin_sessions','edb_security_log','edb_download_log','edb_product_history','edb_expenses'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select,insert,update,delete on public.%I to service_role',t);
end loop; end $$;
-- Audit history and downloads: runtime can append, not rewrite or delete.
revoke update,delete,truncate on public.edb_security_log,public.edb_download_log,public.edb_product_history,public.audit_log from service_role;
create or replace function public.edb_rate_take(p_scope text,p_subject text,p_limit int,p_seconds int) returns boolean
language plpgsql security invoker set search_path='' as $$
declare bucket timestamptz; n integer;
begin
 if p_scope !~ '^[a-z0-9_]{1,50}$' or p_subject !~ '^[0-9a-f]{64}$' or p_limit not between 1 and 10000 or p_seconds not between 60 and 86400 then raise exception 'Invalid rate limit'; end if;
 bucket:=to_timestamp(floor(extract(epoch from clock_timestamp())/p_seconds)*p_seconds);
 insert into public.edb_rate_limits(scope,subject_hash,window_start,hits) values(p_scope,p_subject,bucket,1)
 on conflict(scope,subject_hash,window_start) do update set hits=least(public.edb_rate_limits.hits+1,10001) returning hits into n;
 return n<=p_limit;
end $$;
-- Narrow privileged lookup: auth schema is not exposed. No token, IP, secret or raw factor returned.
create or replace function edb_private.session_status(p_user uuid,p_session uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s auth.sessions%rowtype; a boolean; factors jsonb; g public.edb_admin_sessions%rowtype; live boolean;
begin
 select * into s from auth.sessions where id=p_session and user_id=p_user and (not_after is null or not_after>now());
 if not found then return jsonb_build_object('active',false); end if;
 select exists(select 1 from public.admins where user_id=p_user) into a;
 if not a then return jsonb_build_object('active',true,'admin',false,'aal',coalesce(s.aal::text,'aal1')); end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',friendly_name,'type',factor_type,'status',status) order by created_at),'[]'::jsonb) into factors
 from auth.mfa_factors where user_id=p_user and status='verified';
 insert into public.edb_admin_sessions(session_id,user_id,first_seen,last_seen) values(p_session,p_user,now(),now()) on conflict(session_id) do nothing;
 select * into g from public.edb_admin_sessions where session_id=p_session and user_id=p_user for update;
 live:=found and g.revoked_at is null and s.created_at>now()-interval '12 hours' and g.last_seen>now()-interval '30 minutes';
 if live then update public.edb_admin_sessions set last_seen=now() where session_id=p_session and last_seen<now()-interval '1 minute';
 else update public.edb_admin_sessions set revoked_at=coalesce(revoked_at,now()) where session_id=p_session; end if;
 return jsonb_build_object('active',live,'admin',true,'aal',coalesce(s.aal::text,'aal1'),'factors',factors);
end $$;
revoke all on function edb_private.session_status(uuid,uuid) from public,anon,authenticated;
grant execute on function edb_private.session_status(uuid,uuid) to service_role;
create or replace function public.edb_session_status(p_user uuid,p_session uuid) returns jsonb language sql security invoker set search_path='' as $$
 select edb_private.session_status(p_user,p_session);
$$;
create or replace function edb_private.admin_sessions(p_user uuid) returns jsonb language sql security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'created_at',s.created_at,'last_seen',coalesce(g.last_seen,s.updated_at),'aal',coalesce(s.aal::text,'aal1'),'revoked',g.revoked_at is not null,'device',left(coalesce(s.user_agent,''),180)) order by s.created_at desc),'[]'::jsonb)
 from (select * from auth.sessions where user_id=p_user and created_at>now()-interval '12 hours' order by created_at desc limit 30) s left join public.edb_admin_sessions g on g.session_id=s.id
 where exists(select 1 from public.admins where user_id=p_user);
$$;
revoke all on function edb_private.admin_sessions(uuid) from public,anon,authenticated;
grant execute on function edb_private.admin_sessions(uuid) to service_role;
create or replace function public.edb_admin_sessions_list(p_user uuid) returns jsonb language sql security invoker set search_path='' as $$ select edb_private.admin_sessions(p_user); $$;
-- Revoke app privileges for one/all other existing sessions. Retain denial until token expiry.
create or replace function edb_private.revoke_admin_sessions(p_user uuid,p_current uuid,p_target uuid) returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if not exists(select 1 from public.admins where user_id=p_user) then raise exception 'Forbidden'; end if;
 insert into public.edb_admin_sessions(session_id,user_id,revoked_at)
 select id,user_id,now() from auth.sessions where user_id=p_user and id<>p_current and (p_target is null or id=p_target)
 on conflict(session_id) do update set revoked_at=now();
 get diagnostics n=row_count; return n;
end $$;
revoke all on function edb_private.revoke_admin_sessions(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function edb_private.revoke_admin_sessions(uuid,uuid,uuid) to service_role;
create or replace function public.edb_admin_sessions_revoke(p_user uuid,p_current uuid,p_target uuid) returns integer language sql security invoker set search_path='' as $$ select edb_private.revoke_admin_sessions(p_user,p_current,p_target); $$;
create or replace function public.edb_product_touch() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.archived_at is not null then new.active:=false; end if;
 new.updated_at:=now();return new;
end $$;
create or replace function public.edb_product_history_write() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then insert into public.edb_product_history(product_id,action,new_data) values(new.id,'insert',to_jsonb(new));
 elsif (to_jsonb(old)-'updated_at') is distinct from (to_jsonb(new)-'updated_at') then insert into public.edb_product_history(product_id,action,old_data,new_data) values(new.id,'update',to_jsonb(old),to_jsonb(new));end if;return new;
end $$;
drop trigger if exists edb_product_touch_trigger on public.products;
create trigger edb_product_touch_trigger before update or insert on public.products for each row execute function public.edb_product_touch();
drop trigger if exists edb_product_history_trigger on public.products;
create trigger edb_product_history_trigger after update or insert on public.products for each row execute function public.edb_product_history_write();
-- Atomic replacement; do not delete old files, orders or access rights.
create or replace function public.edb_replace_material(p_actor uuid,p_old uuid,p_new uuid,p_name text,p_path text) returns uuid language plpgsql security invoker set search_path='' as $$
declare m public.materials%rowtype;
begin
 if not exists(select 1 from public.admins where user_id=p_actor) then raise exception 'Forbidden'; end if;
 select * into m from public.materials where id=p_old and retired_at is null for update;
 if not found or p_path not like m.product_id::text||'/%' then raise exception 'Invalid version'; end if;
 insert into public.materials(id,product_id,name,storage_path,version_no,replaces_id) values(p_new,m.product_id,p_name,p_path,m.version_no+1,m.id);
 update public.materials set retired_at=now() where id=m.id;
 insert into public.audit_log(actor,action,product_id,reason) values(p_actor,'material_version_replaced',m.product_id,'Nova versão do arquivo');
 return p_new;
end $$;
create or replace function public.edb_v9_purge() returns void language plpgsql security invoker set search_path='' as $$
begin
 delete from public.edb_rate_limits where window_start<now()-interval '2 days';
 delete from public.edb_admin_sessions where last_seen<now()-interval '31 days';
 -- Security and download logs are retained for 180 days by the database owner only.
 delete from public.edb_security_log where created_at<now()-interval '180 days';
 delete from public.edb_download_log where created_at<now()-interval '180 days';
end $$;
revoke all on function public.edb_rate_take(text,text,int,int),public.edb_session_status(uuid,uuid),public.edb_admin_sessions_list(uuid),public.edb_admin_sessions_revoke(uuid,uuid,uuid),public.edb_replace_material(uuid,uuid,uuid,text,text),public.edb_v9_purge(),public.edb_product_touch(),public.edb_product_history_write() from public,anon,authenticated;
grant execute on function public.edb_rate_take(text,text,int,int),public.edb_session_status(uuid,uuid),public.edb_admin_sessions_list(uuid),public.edb_admin_sessions_revoke(uuid,uuid,uuid),public.edb_replace_material(uuid,uuid,uuid,text,text) to service_role;
select cron.schedule('edb-v9-security-retention','31 5 * * *','select public.edb_v9_purge()');
commit;

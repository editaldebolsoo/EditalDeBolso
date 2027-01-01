-- Operação privada. A ativação do agendamento ocorre só após a publicação.
create table edb_private.ops_job (
 token uuid primary key default gen_random_uuid(), issued timestamptz not null default now(),
 started timestamptz, finished timestamptz, checked int, failures int, request_id bigint
);
create table edb_private.ops_retry (
 oid uuid primary key references public.orders on delete cascade, retry_at timestamptz not null, errors int not null default 0
);
create table edb_private.ops_snapshot (
 stamp timestamptz primary key default clock_timestamp(), catalog jsonb not null, files jsonb not null,
 fingerprint bytea not null, tested timestamptz
);
create table edb_private.ops_manifest (
 mid uuid primary key, fingerprint bytea not null, checked timestamptz, problem text
);
create table edb_private.ops_event (
 id bigint generated always as identity primary key, stamp timestamptz not null default now(),
 kind text not null, actor uuid, ref uuid
);
create index ops_event_time on edb_private.ops_event(stamp desc);
alter table edb_private.ops_job enable row level security;
alter table edb_private.ops_retry enable row level security;
alter table edb_private.ops_snapshot enable row level security;
alter table edb_private.ops_manifest enable row level security;
alter table edb_private.ops_event enable row level security;
revoke all on edb_private.ops_job,edb_private.ops_retry,edb_private.ops_snapshot,edb_private.ops_manifest,edb_private.ops_event from public,anon,authenticated;

create function edb_private.ops_watch() returns trigger language plpgsql security definer set search_path='' as $$
declare label text;
begin
 if tg_table_name='audit_log' then
  if new.action='order_origin_view' then return null; end if;
  insert into edb_private.ops_event(kind,actor) values(left(new.action,90),new.actor);
 elsif tg_table_name='edb_security_log' then
  if new.event in ('store_settings_updated','mfa_factor_removed','mfa_enrollment_started','admin_session_revoked') then
   insert into edb_private.ops_event(kind,actor) values(new.event,new.actor);
  end if;
 else
  label:=tg_table_name||'_'||lower(tg_op);
  if tg_table_name='products' and tg_op='UPDATE' then
   if old.price_cents is distinct from new.price_cents then label:='product_price';
   elsif old.active is distinct from new.active then label:='product_visibility';
   else return null; end if;
  end if;
  insert into edb_private.ops_event(kind) values(label);
 end if;
 return null;
exception when others then raise warning 'EDB ops event unavailable'; return null;
end $$;
revoke all on function edb_private.ops_watch() from public,anon,authenticated;
create trigger ops_audit after insert on public.audit_log for each row execute function edb_private.ops_watch();
create trigger ops_security after insert on public.edb_security_log for each row execute function edb_private.ops_watch();
create trigger ops_price after update of price_cents,active on public.products for each row execute function edb_private.ops_watch();
create trigger ops_admin after insert or delete or update on public.admins for each row execute function edb_private.ops_watch();
create trigger ops_files after insert or delete or update on public.materials for each row execute function edb_private.ops_watch();
create trigger ops_coupons after insert or update of active or delete on edb_private.coupons for each row execute function edb_private.ops_watch();

create function edb_private.ops_due() returns table(oid uuid) language sql stable security definer set search_path='' as $$
 select o.id from public.orders o left join edb_private.ops_retry r on r.oid=o.id
 where o.payment_mode='live' and o.preference_id is not null and o.created_at<now()-interval '2 minutes'
 and (r.retry_at is null or r.retry_at<=now())
 and (o.payment_status='pending' or (o.payment_status='approved' and o.created_at>now()-interval '180 days'))
 and (o.last_reconciled_at is null or o.last_reconciled_at<now()-case
  when o.payment_status='pending' and o.created_at>now()-interval '1 day' then interval '5 minutes'
  when o.payment_status='approved' and o.guest_email is not null and o.guest_email_sent_at is null and o.access_override='default' then interval '15 minutes'
  when o.created_at>now()-interval '7 days' then interval '1 hour' else interval '1 day' end)
 order by o.last_reconciled_at asc nulls first,o.created_at desc limit 4
$$;
create function edb_private.ops_tick() returns bigint language plpgsql security definer set search_path='' as $$
declare k uuid; rid bigint;
begin
 if not pg_try_advisory_xact_lock(336052719) then return null; end if;
 delete from edb_private.ops_job where issued<now()-interval '14 days';
 if exists(select from edb_private.ops_job where issued>now()-interval '3 minutes' and finished is null)
 or not exists(select from edb_private.ops_due()) then return null; end if;
 insert into edb_private.ops_job default values returning token into k;
 select net.http_get(url:='https://editaldebolso.lbthub.com/api/cron/reconcile',
 headers:=jsonb_build_object('Authorization','Bearer '||k),timeout_milliseconds:=58000) into rid;
 update edb_private.ops_job set request_id=rid where token=k;
 return rid;
end $$;
create function public.edb_ops_batch(p_token uuid,p_op text,p_order uuid default null,p_ok boolean default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare ids jsonb;
begin
 if p_op='begin' then
  update edb_private.ops_job set started=now(),checked=0,failures=0 where token=p_token and started is null and issued>now()-interval '2 minutes';
  if not found then return null; end if;
  with leased as (insert into edb_private.ops_retry(oid,retry_at)
    select oid,now()+interval '4 minutes' from edb_private.ops_due()
    on conflict(oid) do update set retry_at=excluded.retry_at where ops_retry.retry_at<=now() returning oid)
   select coalesce(jsonb_agg(oid),'[]') into ids from leased;
  return ids;
 end if;
 if not exists(select from edb_private.ops_job where token=p_token and started>now()-interval '2 minutes' and finished is null) then return null; end if;
 if p_op='done' then update edb_private.ops_job set finished=now() where token=p_token;
 elsif p_op='result' and p_ok is not null then
  if p_ok then
   update public.orders set last_reconciled_at=clock_timestamp() where id=p_order and payment_mode='live';
   delete from edb_private.ops_retry where oid=p_order;
   update edb_private.ops_job set checked=checked+1 where token=p_token;
  else
   update edb_private.ops_retry set errors=errors+1,retry_at=now()+least(60,5*(errors+1))*interval '1 minute' where oid=p_order;
   update edb_private.ops_job set failures=failures+1 where token=p_token;
  end if;
 end if;
 return 'true'::jsonb;
end $$;
revoke all on function edb_private.ops_due(),edb_private.ops_tick(),public.edb_ops_batch(uuid,text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.edb_ops_batch(uuid,text,uuid,boolean) to service_role;

create function edb_private.ops_backup() returns jsonb language plpgsql security invoker set search_path='' set timezone='UTC' as $$
declare s edb_private.ops_snapshot; a jsonb; b jsonb;
begin
 if not pg_try_advisory_xact_lock(336052720) then return null; end if;
 select (select coalesce(jsonb_agg(p order by id),'[]') from public.products p),
        (select coalesce(jsonb_agg(m order by id),'[]') from public.materials m) into a,b;
 insert into edb_private.ops_snapshot(catalog,files,fingerprint)
 values(a,b,sha256(convert_to(jsonb_build_array(a,b)::text,'UTF8'))) returning * into s;
 select * into s from edb_private.ops_snapshot order by stamp desc limit 1;
 create temporary table edb_restore_products(like public.products including constraints including indexes) on commit drop;
 create temporary table edb_restore_materials(like public.materials including constraints including indexes) on commit drop;
 insert into pg_temp.edb_restore_products select * from jsonb_populate_recordset(null::public.products,s.catalog);
 insert into pg_temp.edb_restore_materials select * from jsonb_populate_recordset(null::public.materials,s.files);
 select coalesce(jsonb_agg(p order by id),'[]') into a from pg_temp.edb_restore_products p;
 select coalesce(jsonb_agg(m order by id),'[]') into b from pg_temp.edb_restore_materials m;
 if sha256(convert_to(jsonb_build_array(a,b)::text,'UTF8'))<>s.fingerprint or
 exists(select from pg_temp.edb_restore_materials m left join pg_temp.edb_restore_products p on p.id=m.product_id where p.id is null)
 then raise exception 'EDB restore verification failed'; end if;
 update edb_private.ops_snapshot set tested=clock_timestamp() where stamp=s.stamp;
 delete from edb_private.ops_snapshot where stamp<now()-interval '7 days';
 delete from edb_private.ops_event where stamp<now()-interval '90 days';
 return jsonb_build_object('catalog',jsonb_array_length(a),'files',jsonb_array_length(b),'verified',true);
end $$;

create function edb_private.ops_files_check() returns integer language plpgsql security invoker set search_path='' as $$
declare issues int;
begin
 with actual as (
 select m.id, o.id as object_id, (o.metadata->>'size')::bigint bytes,
 sha256(convert_to(jsonb_build_array(m.storage_path,m.product_id,o.id,o.version,o.metadata->>'eTag',o.metadata->>'size')::text,'UTF8')) fp
 from public.materials m left join storage.objects o on o.bucket_id='materials' and o.name=m.storage_path where m.retired_at is null)
 insert into edb_private.ops_manifest(mid,fingerprint,checked,problem)
 select id,fp,clock_timestamp(),case when object_id is null then 'missing' when coalesce(bytes,0)<1 then 'empty' end from actual
 on conflict(mid) do update set checked=excluded.checked,
 problem=coalesce(excluded.problem,case when ops_manifest.fingerprint<>excluded.fingerprint then 'changed' end);
 select count(*) into issues from edb_private.ops_manifest f join public.materials m on m.id=f.mid where m.retired_at is null and f.problem is not null;
 return issues;
end $$;
revoke all on function edb_private.ops_files_check(),edb_private.ops_backup() from public,anon,authenticated;

create function public.edb_ops_status(p_actor uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.admins where user_id=p_actor) then raise exception 'forbidden'; end if;
 return jsonb_build_object(
 'last_check',(select max(last_reconciled_at) from public.orders where payment_mode='live'),
 'payment_errors',(select count(*) from edb_private.ops_retry r join public.orders o on o.id=r.oid where r.errors>0 and o.payment_status in ('pending','approved')),
 'stalled',(select count(*) from edb_private.ops_job where finished is null and issued between now()-interval '1 hour' and now()-interval '3 minutes'),
 'backup',(select max(tested) from edb_private.ops_snapshot),
 'files',(select jsonb_build_object('total',count(*),'issues',count(*) filter(where problem is not null or f.mid is null),'checked',max(f.checked)) from public.materials m left join edb_private.ops_manifest f on m.id=f.mid where m.retired_at is null),
 'issues',(select coalesce(jsonb_agg(t),'[]') from (select m.name,coalesce(f.problem,'pending') as problem from public.materials m left join edb_private.ops_manifest f on f.mid=m.id where m.retired_at is null and (f.problem is not null or f.mid is null) limit 30)t),
 'events',(select coalesce(jsonb_agg(t),'[]') from (select stamp,kind from edb_private.ops_event order by stamp desc limit 25)t)
 );
end $$;

create function public.edb_revert_product(p_actor uuid,p_product uuid,p_history uuid,p_expected uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare saved public.products; current_id uuid; raw jsonb;
begin
 if not exists(select from public.admins where user_id=p_actor) then raise exception 'forbidden'; end if;
 perform 1 from public.products where id=p_product and deleted_at is null and archived_at is null for update;
 if not found then return false; end if;
 select id into current_id from public.edb_product_history where product_id=p_product order by created_at desc,id desc limit 1;
 if p_expected is null or current_id is distinct from p_expected or p_history=current_id then return false; end if;
 select new_data into raw from public.edb_product_history where id=p_history and product_id=p_product;
 if raw is null or not (raw ?& array['org','name','description','price_cents','kind','exam_role','exam_board','exam_stage','question_count','includes_text']) then return false; end if;
 saved:=jsonb_populate_record(null::public.products,raw);
 if saved.price_cents is null or saved.price_cents not between 100 and 1000000 or coalesce(trim(saved.name),'')='' then return false; end if;
 update public.products set org=saved.org,name=saved.name,description=saved.description,price_cents=saved.price_cents,kind=saved.kind,
 exam_role=saved.exam_role,exam_board=saved.exam_board,exam_stage=saved.exam_stage,question_count=saved.question_count,includes_text=saved.includes_text where id=p_product;
 insert into edb_private.ops_event(kind,actor,ref) values('product_revert',p_actor,p_history);
 return true;
end $$;
revoke all on function public.edb_ops_status(uuid),public.edb_revert_product(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.edb_ops_status(uuid),public.edb_revert_product(uuid,uuid,uuid,uuid) to service_role;
notify pgrst,'reload schema';

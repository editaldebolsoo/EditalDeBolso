-- Só pedidos novos com escolha explícita. Não importar eventos de anúncios.
alter table edb_private.reminder add column recipient_hash bytea,
 add column attempts integer not null default 0, add column sent_at timestamptz,
 add column skipped boolean not null default false, add column next_try timestamptz;
create index reminder_recipient_idx on edb_private.reminder(recipient_hash, opted_at);
create table edb_private.reminder_tick(token uuid primary key, issued timestamptz default now());
alter table edb_private.reminder_tick enable row level security;
revoke all on edb_private.reminder_tick from public,anon,authenticated;
create or replace function public.edb_reminder(p_id uuid,p_op text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare addr text; h bytea; oid uuid; created timestamptz; ids jsonb;
begin
 if p_op='tick' then
  delete from edb_private.reminder_tick where token=p_id and issued>now()-interval '2 minutes';
  return to_jsonb(found);
 elsif p_op='stats' then
  return (select jsonb_build_object('opted',count(*),'sent',count(sent_at),'paid',count(*) filter(where sent_at is not null and o.payment_status='approved' and o.approved_at>=sent_at),'failures',count(*) filter(where sent_at is null and not skipped and attempts>=4 and o.payment_status='pending')) from edb_private.reminder r join public.orders o on o.id=r.order_id where opted_at>now()-interval '48 hours');
 elsif p_op='opt' then
  insert into edb_private.reminder(order_id,recipient_hash)
   select o.id,sha256(convert_to(lower(coalesce(o.guest_email,c.email)),'UTF8'))
   from public.orders o left join public.customers c on c.id=o.customer_id
   where o.id=p_id and o.payment_mode='live' and o.payment_status='pending' and o.checkout_url is not null
   and o.created_at>now()-interval '15 min' and o.access_override='default'
   and lower(coalesce(o.guest_email,c.email)) not like '%@deleted.invalid'
   on conflict do nothing;
 elsif p_op='due' then
  with todo as (select r.order_id from edb_private.reminder r join public.orders o on r.order_id=o.id
    where o.payment_mode='live' and o.payment_status='pending' and not r.skipped and r.sent_at is null
    and r.attempts<4 and r.opted_at between now()-interval '26 hours' and now()-interval '24 hours'
    and (r.next_try is null or r.next_try<=now()) order by r.opted_at limit 3 for update of r skip locked),
  leased as (update edb_private.reminder r set next_try=now()+interval '9 minutes', attempts=attempts+1
    from todo where r.order_id=todo.order_id returning r.order_id)
  select coalesce(jsonb_agg(order_id),'[]') into ids from leased;
  return ids;
 elsif p_op='claim' then
  select lower(coalesce(o.guest_email,c.email)),r.recipient_hash,o.created_at into addr,h,created
   from edb_private.reminder r join public.orders o on o.id=r.order_id left join public.customers c on c.id=o.customer_id
   where r.order_id=p_id and r.sent_at is null and not r.skipped and r.next_try>now()
   and r.opted_at between now()-interval '26 hours' and now()-interval '24 hours'
   and o.payment_mode='live' and o.payment_status='pending' and o.access_override='default' and o.checkout_url is not null
   for update of r,o;
  if addr is null or addr like '%@deleted.invalid' or h is distinct from sha256(convert_to(addr,'UTF8')) then return '{}'::jsonb; end if;
  perform pg_advisory_xact_lock(hashtextextended(addr,0));
  if exists(select from edb_private.reminder where recipient_hash=h and order_id<>p_id and claimed_at>now()-interval '30 days')
    or exists(select from public.orders x left join public.customers c on c.id=x.customer_id
      where x.payment_mode='live' and x.id<>p_id and lower(coalesce(x.guest_email,c.email))=addr
      and (x.created_at>=created or x.approved_at>=created))
    or exists(select from edb_private.internal_orders where order_id=p_id) then
    update edb_private.reminder set skipped=true where order_id=p_id;
    return '{}'::jsonb;
  end if;
  update edb_private.reminder set claimed_at=now() where order_id=p_id returning order_id into oid;
  return jsonb_build_object('email',addr);
 elsif p_op='sent' then
  update edb_private.reminder set sent_at=now() where order_id=p_id and claimed_at is not null and sent_at is null;
 elsif p_op='skip' then
  update edb_private.reminder set skipped=true where order_id=p_id and sent_at is null;
 end if;
 return '{}'::jsonb;
end $$;
revoke all on function public.edb_reminder(uuid,text) from public,anon,authenticated;
grant execute on function public.edb_reminder(uuid,text) to service_role;
create function edb_private.run_reminders(probe boolean default false) returns bigint language plpgsql security definer set search_path='' as $$
declare k uuid:=gen_random_uuid();
begin
 delete from edb_private.reminder_tick where issued<now()-interval '2 minutes';
 delete from edb_private.reminder where opted_at<now()-interval '48 hours' and (claimed_at is null or claimed_at<now()-interval '30 days');
 if not probe and not exists(select from edb_private.reminder r join public.orders o on o.id=r.order_id
  where o.payment_status='pending' and not r.skipped and r.sent_at is null and r.attempts<4
   and r.opted_at between now()-interval '26 hours' and now()-interval '24 hours' and (r.next_try is null or r.next_try<=now())) then return null; end if;
 insert into edb_private.reminder_tick(token) values(k);
 return net.http_get(url:='https://editaldebolso.lbthub.com/api/cron/reminders',headers:=jsonb_build_object('Authorization','Bearer '||k),timeout_milliseconds:=55000);
end $$;
revoke all on function edb_private.run_reminders(boolean) from public,anon,authenticated;
select cron.schedule('edb-checkout-reminders','*/5 * * * *','select edb_private.run_reminders()');

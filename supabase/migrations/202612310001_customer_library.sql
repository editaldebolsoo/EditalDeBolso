-- Clients remain linked to their financial history after an Auth soft deletion.
alter table public.manual_grants add column if not exists expires_at timestamptz;
create table if not exists edb_private.customer_access (
 customer_id uuid primary key references public.customers(id),
 blocked boolean not null default false,
 invalid_before timestamptz,
 deleting boolean not null default false,
 closed boolean not null default false
);
alter table edb_private.customer_access enable row level security;
revoke all on edb_private.customer_access from public,anon,authenticated;
grant select,insert,update on edb_private.customer_access to service_role;

create or replace function edb_private.customer_session(uid uuid,sid uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from edb_private.customer_access c where c.customer_id=uid and
  (c.blocked or c.closed or c.deleting or exists(select 1 from auth.sessions s where s.user_id=uid and s.id=sid and s.created_at<=c.invalid_before))) then
  return '{"active":false}'::jsonb;
 end if;
 return edb_private.session_status(uid,sid);
end $$;
revoke all on function edb_private.customer_session(uuid,uuid) from public,anon,authenticated;
grant execute on function edb_private.customer_session(uuid,uuid) to service_role;
create or replace function public.edb_session_status(p_user uuid,p_session uuid) returns jsonb language sql set search_path='' as $$
 select edb_private.customer_session(p_user,p_session)
$$;
create or replace function public.accessible_products(p_customer uuid,p_mode text)
returns table(product_id uuid) language sql stable set search_path='' as $$
 select x.product_id from (
 select i.product_id from public.order_items i join public.orders o on o.id=i.order_id
 where o.customer_id=p_customer and o.payment_mode=p_mode and (o.access_override='grant' or (o.access_override='default' and o.payment_status='approved'))
 union select g.product_id from public.manual_grants g where g.customer_id=p_customer and g.payment_mode=p_mode and g.active and (g.expires_at is null or g.expires_at>now())
 ) x where not exists(select 1 from edb_private.customer_access c where c.customer_id=p_customer and (c.blocked or c.deleting or c.closed))
$$;

create or replace function public.edb_client_admin(p_actor uuid,p_action text,p_mode text,p_data jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare
 target uuid:=(p_data->>'id')::uuid;
 address text:=lower(trim(p_data->>'email'));
 why text:=trim(p_data->>'reason');
 pid uuid:=(p_data->>'product')::uuid;
 until_at timestamptz:=(p_data->>'expires')::timestamptz;
 info edb_private.customer_access%rowtype;
 result jsonb;
begin
 if not exists(select 1 from public.admins where user_id=p_actor) or p_mode is null or p_mode not in ('live','test') then raise exception 'Forbidden'; end if;
 if p_action='list' then
  select coalesce(jsonb_agg(t),'[]') into result from (
   select c.id,c.email,c.created_at,false as guest,coalesce(s.blocked,false) blocked,coalesce(s.deleting,false) deleting,
    (select count(*) from public.orders o where (o.customer_id=c.id or (o.customer_id is null and o.guest_email=c.email)) and o.payment_mode=p_mode) as purchases
   from public.customers c left join edb_private.customer_access s on s.customer_id=c.id
   where not coalesce(s.closed,false) and not exists(select 1 from public.admins a where a.user_id=c.id)
    and strpos(lower(c.email),coalesce(address,''))>0
   union all
   select (array_agg(o.id order by o.created_at desc))[1],o.guest_email,min(o.created_at),true,false,false,count(*)
   from public.orders o where o.customer_id is null and o.payment_mode=p_mode and o.guest_email is not null
    and strpos(o.guest_email,coalesce(address,''))>0 and not exists(select 1 from public.customers c where c.email=o.guest_email)
   group by o.guest_email having bool_or(o.payment_status='approved' and o.access_override='default')
   order by created_at desc,id limit 31 offset greatest(0,(p_data->>'offset')::int)
  ) t;
  return result;
 end if;
 if p_action='guest_invite' then
  if why is null or length(why) not between 8 and 1000 then raise exception 'Invalid reason';end if;
  select o.guest_email into address from public.orders o where o.id=target and o.customer_id is null and o.payment_mode=p_mode;
  if address is null then raise exception 'Order unavailable';end if;
  insert into public.audit_log(actor,action,order_id,reason) values(p_actor,'client_guest_invite',target,why);
  return jsonb_build_object('email',address);
 end if;
 if p_action='register' then
  if target is null or exists(select 1 from public.admins where user_id=target) then raise exception 'Forbidden'; end if;
  insert into public.customers(id,email) values(target,address) on conflict(id) do nothing;
 end if;
 select c.email into address from public.customers c where c.id=target for update;
 if not found or exists(select 1 from public.admins where user_id=target) then raise exception 'Forbidden'; end if;
 select * into info from edb_private.customer_access where customer_id=target;
 if info.closed or (info.deleting and p_action not in ('delete','finish')) then raise exception 'Account unavailable'; end if;
 if p_action='history' then
  return jsonb_build_object('orders',(select coalesce(jsonb_agg(x),'[]') from (
   select o.id,o.created_at,o.payment_status,o.total_cents,o.access_override,
   (select string_agg(i.title,', ') from public.order_items i where i.order_id=o.id) items
   from public.orders o where (o.customer_id=target or (o.customer_id is null and o.guest_email=address)) and o.payment_mode=p_mode order by o.created_at desc limit 200) x),
   'downloads',(select coalesce(jsonb_agg(x),'[]') from (select d.created_at,m.name from public.edb_download_log d join public.materials m on m.id=d.material_id where d.customer_id=target and d.payment_mode=p_mode order by d.created_at desc limit 200) x),
   'grants',(select coalesce(jsonb_agg(x),'[]') from (select g.product_id,g.active,g.expires_at,p.name from public.manual_grants g join public.products p on p.id=g.product_id where g.customer_id=target and g.payment_mode=p_mode) x));
 end if;
 if why is null or length(why) not between 8 and 1000 then raise exception 'Invalid reason';end if;
 if p_action in ('grant','revoke') then
  if p_action='grant' and until_at<=now() then raise exception 'Invalid expiry';end if;
  perform public.set_direct_grant(p_actor,target,pid,p_action='grant',why,p_mode);
  update public.manual_grants set expires_at=case when p_action='grant' then until_at end where customer_id=target and product_id=pid and payment_mode=p_mode;
  return jsonb_build_object('ok',true);
 elsif p_action in ('block','unblock','sessions','delete') then
  if p_action='delete' and lower(trim(p_data->>'confirm')) is distinct from address then raise exception 'Confirmation mismatch';end if;
  insert into edb_private.customer_access as ca(customer_id,blocked,invalid_before,deleting)
   values(target,p_action in ('block','delete'),clock_timestamp(),p_action='delete')
   on conflict(customer_id) do update set blocked=case when p_action='sessions' then ca.blocked else excluded.blocked end,
   invalid_before=excluded.invalid_before,deleting=excluded.deleting;
 elsif p_action='finish' and info.deleting then
  update edb_private.customer_access set closed=true,deleting=false where customer_id=target;
  update public.customers set email=target::text||'@deleted.invalid' where id=target;
  update public.manual_grants set active=false,updated_at=now() where customer_id=target;
 elsif p_action='invite' then
  if info.blocked then raise exception 'Blocked';end if;
 elsif p_action<>'register' or p_action is null then raise exception 'Invalid action';
 end if;
 insert into public.audit_log(actor,action,customer_id,reason) values(p_actor,'client_'||p_action,target,why);
 return jsonb_build_object('ok',true,'email',address);
end $$;
revoke all on function public.edb_client_admin(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.edb_client_admin(uuid,text,text,jsonb) to service_role;

-- Only the service can resolve an email. Do not return this result to public callers.
create or replace function edb_private.library_identity(addr text,pm text) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',u.id,'admin',a.user_id is not null,
  'blocked',coalesce(s.blocked or s.deleting or s.closed,false),
  'registered',c.id is not null,
  'paid',exists(select 1 from public.orders o where o.payment_mode=pm and o.guest_email=addr and o.customer_id is null and o.payment_status='approved' and o.access_override<>'block'))
 from (values (1)) seed(i) left join auth.users u on lower(u.email)=addr and u.deleted_at is null
 left join public.admins a on a.user_id=u.id left join public.customers c on c.id=u.id
 left join edb_private.customer_access s on s.customer_id=u.id limit 1
$$;
create or replace function public.edb_library_identity(addr text,pm text) returns jsonb
language sql stable set search_path='' as $$select edb_private.library_identity(addr,pm)$$;
revoke all on function edb_private.library_identity(text,text),public.edb_library_identity(text,text) from public,anon,authenticated;
grant execute on function edb_private.library_identity(text,text),public.edb_library_identity(text,text) to service_role;
notify pgrst, 'reload schema';

-- Keep the existing dashboard and grant endpoint in sync with the new validity field.
do $$
declare definition text;
begin
 select pg_get_functiondef('public.edb_admin_snapshot(uuid)'::regprocedure) into definition;
 if strpos(definition,'product_id,active,payment_mode,updated_at from public.manual_grants')>0 then
  execute replace(definition,'product_id,active,payment_mode,updated_at from public.manual_grants','product_id,active,payment_mode,updated_at,expires_at from public.manual_grants');
 end if;
end $$;
create or replace function edb_private.reset_direct_expiry() returns trigger language plpgsql set search_path='' as $$
begin new.expires_at=null;return new;end $$;
revoke all on function edb_private.reset_direct_expiry() from public,anon,authenticated;
drop trigger if exists edb_manual_expiry on public.manual_grants;
create trigger edb_manual_expiry before update of active on public.manual_grants for each row execute function edb_private.reset_direct_expiry();

begin;
-- A single bounded read-only database snapshot replaces seven separate REST requests.
create or replace function public.edb_admin_snapshot(p_actor uuid) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
 if not exists(select 1 from public.admins where user_id=p_actor) then raise exception 'Forbidden' using errcode='42501';end if;
 select jsonb_build_object(
 'orders',(select coalesce(jsonb_agg(to_jsonb(o) || jsonb_build_object('customers',(select jsonb_build_object('email',c.email) from public.customers c where c.id=o.customer_id),'order_items',(select coalesce(jsonb_agg(jsonb_build_object('title',i.title,'product_id',i.product_id)),'[]') from public.order_items i where i.order_id=o.id),'payments',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'status',p.status,'amount_cents',p.amount_cents)),'[]') from public.payments p where p.order_id=o.id)) order by o.created_at desc),'[]') from (select id,customer_id,total_cents,payment_status,payment_mode,access_override,created_at from public.orders order by created_at desc limit 200) o),
 'products',(select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('materials',(select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'version_no',m.version_no,'retired_at',m.retired_at,'replaces_id',m.replaces_id)),'[]') from public.materials m where m.product_id=p.id),'edb_preview_assets',(select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'kind',a.kind,'name',a.name,'mime',a.mime)),'[]') from public.edb_preview_assets a where a.product_id=p.id)) order by p.created_at desc),'[]') from (select * from public.products order by created_at desc limit 200) p),
 'customers',(select coalesce(jsonb_agg(to_jsonb(c) order by c.created_at desc),'[]') from (select id,email,created_at from public.customers order by created_at desc limit 500)c),
 'audit',(select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc),'[]') from (select * from public.audit_log order by created_at desc limit 100)a),
 'webhooks',(select coalesce(jsonb_agg(to_jsonb(w) order by w.created_at desc),'[]') from (select * from public.webhook_log order by created_at desc limit 100)w),
 'grants',(select coalesce(jsonb_agg(to_jsonb(g) order by g.updated_at desc),'[]') from (select customer_id,product_id,active,payment_mode,updated_at from public.manual_grants order by updated_at desc limit 500)g),
 'admins',(select coalesce(jsonb_agg(jsonb_build_object('user_id',user_id)),'[]') from public.admins)
 ) into result;return result;
end $$;
revoke all on function public.edb_admin_snapshot(uuid) from public,anon,authenticated;
grant execute on function public.edb_admin_snapshot(uuid) to service_role;
commit;
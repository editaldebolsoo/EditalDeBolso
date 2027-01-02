-- Extend only the history result. Preserve existing authorization, grants and all write branches.
do $migration$
declare
  src text := pg_get_functiondef('public.edb_client_admin(uuid,text,text,jsonb)'::regprocedure);
  anchor text := $a$if p_action='history' then
  return jsonb_build_object($a$;
  extra text := $field$'paid_downloads',(
    with paid as (
      select i.product_id, min(coalesce(o.approved_at,o.created_at)) as since
      from public.orders o join public.order_items i on i.order_id=o.id
      where (o.customer_id=target or (o.customer_id is null and o.guest_email=address))
        and o.payment_mode=p_mode and o.payment_status='approved' and o.total_cents>0
        and not exists(select 1 from edb_private.internal_orders z where z.order_id=o.id)
      group by i.product_id
    )
    select jsonb_build_object('total',count(*),'started',count(*) filter(where exists(
      select 1 from public.edb_download_log d
      where d.customer_id=target and d.payment_mode=p_mode and d.product_id=m.product_id
        and d.material_id=m.id and d.created_at>=paid.since
    )))
    from paid join public.materials m on m.product_id=paid.product_id and m.retired_at is null
  ),$field$;
begin
  if strpos(src,extra)>0 then return; end if;
  if array_length(string_to_array(src,anchor),1) is distinct from 2 or strpos(src,'''paid_downloads''')>0 then
    raise exception 'Unexpected customer history definition';
  end if;
  execute replace(src,anchor,anchor||extra);
end
$migration$;


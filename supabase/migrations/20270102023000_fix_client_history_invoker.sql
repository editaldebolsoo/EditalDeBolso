-- Paid file coverage depends on payment status, not internal sales reporting flags.
-- Keep the admin RPC invoker-only and avoid new privileges on private tables.
do $fix$
declare
  src text := pg_get_functiondef('public.edb_client_admin(uuid,text,text,jsonb)'::regprocedure);
  old_sql text := $a$and o.total_cents>0
        and not exists(select 1 from edb_private.internal_orders z where z.order_id=o.id)
      group by i.product_id$a$;
begin
  if strpos(src,'''paid_downloads''')=0 then raise exception 'Missing paid download summary'; end if;
  if strpos(src,old_sql)=0 and strpos(src,'edb_private.internal_orders')=0 then return; end if;
  if array_length(string_to_array(src,old_sql),1) is distinct from 2 then
    raise exception 'Unexpected customer history definition';
  end if;
  execute replace(src,old_sql,$a$and o.total_cents>0
      group by i.product_id$a$);
end
$fix$;

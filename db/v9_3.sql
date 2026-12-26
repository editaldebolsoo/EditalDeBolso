begin;
alter table public.products add column if not exists deleted_at timestamptz;
create or replace function public.edb_product_touch() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.deleted_at is not null then new.archived_at:=coalesce(new.archived_at,new.deleted_at);end if;
 if new.archived_at is not null then new.active:=false;end if;
 new.updated_at:=now();return new;
end $$;
create or replace function public.edb_catalog_action(p_actor uuid,p_product uuid,p_action text,p_confirmation text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare p public.products%rowtype; action_name text; msg text;
begin
 if not exists(select 1 from public.admins where user_id=p_actor) then raise exception 'Forbidden' using errcode='42501';end if;
 if p_confirmation is distinct from (case when p_action='trash' then 'EXCLUIR' else 'CONFIRMAR' end) then return jsonb_build_object('ok',false,'status',400,'error','Confirme a operação.');end if;
 select * into p from public.products where id=p_product for update;
 if not found then return jsonb_build_object('ok',false,'status',404,'error','Material não encontrado.');end if;
 case p_action
 when 'archive' then
  if p.deleted_at is not null then return jsonb_build_object('ok',false,'status',409,'error','Restaure o material da lixeira primeiro.');end if;
  if p.archived_at is not null then return jsonb_build_object('ok',true,'changed',false);end if;
  update public.products set active=false,archived_at=now() where id=p.id;
  action_name:='product_archive';msg:='Material arquivado; acessos existentes preservados';
 when 'restore' then
  if p.deleted_at is not null then return jsonb_build_object('ok',false,'status',409,'error','Restaure o material da lixeira primeiro.');end if;
  if p.archived_at is null then return jsonb_build_object('ok',true,'changed',false);end if;
  update public.products set active=false,archived_at=null where id=p.id;
  action_name:='product_restore';msg:='Material restaurado como rascunho';
 when 'trash' then
  if p.deleted_at is not null then return jsonb_build_object('ok',true,'changed',false);end if;
  if p.archived_at is null then return jsonb_build_object('ok',false,'status',409,'error','Arquive o material antes de excluir.');end if;
  if exists(select 1 from public.order_items where product_id=p.id) or exists(select 1 from public.manual_grants where product_id=p.id) then return jsonb_build_object('ok',false,'status',409,'error','Material possui pedidos ou liberações registradas. Mantenha-o arquivado para preservar o histórico e os acessos.');end if;
  update public.products set active=false,deleted_at=now() where id=p.id;
  action_name:='product_trash';msg:='Exclusão lógica; arquivos e auditoria preservados';
 when 'untrash' then
  if p.deleted_at is null then return jsonb_build_object('ok',true,'changed',false);end if;
  update public.products set active=false,deleted_at=null,archived_at=coalesce(archived_at,now()) where id=p.id;
  action_name:='product_untrash';msg:='Material recuperado da lixeira para arquivados';
 else return jsonb_build_object('ok',false,'status',400,'error','Ação inválida.');
 end case;
 insert into public.audit_log(actor,action,product_id,reason) values(p_actor,action_name,p.id,msg);
 return jsonb_build_object('ok',true,'changed',true,'message',msg);
end $$;
revoke all on function public.edb_catalog_action(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.edb_catalog_action(uuid,uuid,text,text) to service_role;
-- Never let new grants be attached to trashed products; existing history is preserved.
create or replace function public.edb_guard_trashed_grant() returns trigger language plpgsql security invoker set search_path='' as $$
declare gone timestamptz;
begin
 select deleted_at into gone from public.products where id=new.product_id for share;
 if gone is not null and new.active then raise exception 'Material na lixeira';end if;
 return new;
end $$;
drop trigger if exists edb_guard_trashed_grant on public.manual_grants;
create trigger edb_guard_trashed_grant before insert or update on public.manual_grants for each row execute function public.edb_guard_trashed_grant();
revoke all on function public.edb_guard_trashed_grant() from public,anon,authenticated;
commit;
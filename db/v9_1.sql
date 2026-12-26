begin;
create table if not exists public.edb_store_settings(
 id boolean primary key default true check(id),
 name text not null default '' check(length(name)<=160),
 document text not null default '' check(length(document)<=40),
 email text not null default '' check(length(email)<=254),
 address text not null default '' check(length(address)<=300),
 policy text not null default '' check(length(policy)<=500),
 updated_at timestamptz not null default now()
);
alter table public.edb_store_settings enable row level security;
revoke all on public.edb_store_settings from public,anon,authenticated;
grant select,insert,update on public.edb_store_settings to service_role;
-- The app's revocation marker must be persisted even if Auth logout fails.
create or replace function edb_private.logout_session(p_user uuid,p_session uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.admins where user_id=p_user) then return false; end if;
 if not exists(select 1 from auth.sessions where id=p_session and user_id=p_user) then return false; end if;
 insert into public.edb_admin_sessions(session_id,user_id,revoked_at) values(p_session,p_user,now())
 on conflict(session_id) do update set revoked_at=coalesce(public.edb_admin_sessions.revoked_at,now()) where public.edb_admin_sessions.user_id=p_user;
 return found;
end $$;
create or replace function public.edb_logout_session(p_user uuid,p_session uuid) returns boolean
language sql security invoker set search_path='' as $$ select edb_private.logout_session(p_user,p_session); $$;
revoke all on function edb_private.logout_session(uuid,uuid),public.edb_logout_session(uuid,uuid) from public,anon,authenticated;
grant execute on function edb_private.logout_session(uuid,uuid),public.edb_logout_session(uuid,uuid) to service_role;
-- Do not label expired sessions active and do not report already revoked sessions as newly revoked.
create or replace function edb_private.admin_sessions(p_user uuid) returns jsonb language sql security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'created_at',s.created_at,'last_seen',coalesce(g.last_seen,s.updated_at),'aal',coalesce(s.aal::text,'aal1'),'revoked',g.revoked_at is not null,'expired',s.created_at<=now()-interval '12 hours' or (s.not_after is not null and s.not_after<=now()) or coalesce(g.last_seen,s.updated_at)<=now()-interval '30 minutes','device',left(coalesce(s.user_agent,''),180)) order by s.created_at desc),'[]'::jsonb)
 from (select * from auth.sessions where user_id=p_user and created_at>now()-interval '31 days' order by created_at desc limit 30) s left join public.edb_admin_sessions g on g.session_id=s.id
 where exists(select 1 from public.admins where user_id=p_user);
$$;
create or replace function edb_private.revoke_admin_sessions(p_user uuid,p_current uuid,p_target uuid) returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if not exists(select 1 from public.admins where user_id=p_user) then raise exception 'Forbidden'; end if;
 insert into public.edb_admin_sessions(session_id,user_id,revoked_at)
 select id,user_id,now() from auth.sessions where user_id=p_user and id<>p_current and (p_target is null or id=p_target)
 on conflict(session_id) do update set revoked_at=now() where public.edb_admin_sessions.revoked_at is null;
 get diagnostics n=row_count; return n;
end $$;
commit;
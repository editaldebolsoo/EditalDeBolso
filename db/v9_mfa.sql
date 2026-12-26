-- V9.1: trusted authenticator enrollment; direct Auth enrollment alone cannot grant app access.
begin;
alter table public.edb_admin_sessions add column if not exists mfa_verified_at timestamptz;
alter table public.edb_admin_sessions add column if not exists mfa_factor_id uuid;
create table if not exists public.edb_admin_factors(
 factor_id uuid primary key, user_id uuid not null references public.admins(user_id) on delete cascade,
 enrollment_session uuid not null, state text not null default 'pending' check(state in ('pending','trusted','revoked')),
 created_at timestamptz not null default now(), trusted_at timestamptz
);
alter table public.edb_admin_factors enable row level security;
revoke all on public.edb_admin_factors from public,anon,authenticated;
grant select,insert,update,delete on public.edb_admin_factors to service_role;
create index if not exists edb_admin_factors_user_idx on public.edb_admin_factors(user_id,state);
create or replace function edb_private.session_status(p_user uuid,p_session uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s auth.sessions%rowtype; a boolean; factors jsonb; g public.edb_admin_sessions%rowtype; live boolean; trusted boolean;
begin
 select * into s from auth.sessions where id=p_session and user_id=p_user and (not_after is null or not_after>now());
 if not found then return jsonb_build_object('active',false); end if;
 select exists(select 1 from public.admins where user_id=p_user) into a;
 if not a then return jsonb_build_object('active',true,'admin',false,'aal',coalesce(s.aal::text,'aal1')); end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'name',f.friendly_name,'type',f.factor_type,'status',f.status) order by f.created_at),'[]'::jsonb) into factors
 from auth.mfa_factors f join public.edb_admin_factors t on t.factor_id=f.id and t.user_id=f.user_id and t.state='trusted' where f.user_id=p_user and f.status='verified';
 insert into public.edb_admin_sessions(session_id,user_id,first_seen,last_seen) values(p_session,p_user,now(),now()) on conflict(session_id) do nothing;
 select * into g from public.edb_admin_sessions where session_id=p_session and user_id=p_user for update;
 live:=found and g.revoked_at is null and s.created_at>now()-interval '12 hours' and g.last_seen>now()-interval '30 minutes';
 if live then update public.edb_admin_sessions set last_seen=now() where session_id=p_session and last_seen<now()-interval '1 minute';
 else update public.edb_admin_sessions set revoked_at=coalesce(revoked_at,now()) where session_id=p_session; end if;
 trusted:=g.mfa_verified_at is not null and exists(select 1 from public.edb_admin_factors t join auth.mfa_factors f on f.id=t.factor_id and f.user_id=t.user_id where t.user_id=p_user and t.factor_id=g.mfa_factor_id and t.state='trusted' and f.status='verified');
 return jsonb_build_object('active',live,'admin',true,'aal',coalesce(s.aal::text,'aal1'),'factors',factors,'app_mfa',trusted,'mfa_at',case when trusted then g.mfa_verified_at else null end);
end $$;
create or replace function edb_private.trust_factor(p_user uuid,p_session uuid,p_previous uuid,p_factor uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare f public.edb_admin_factors%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':mfa',0));
 select * into f from public.edb_admin_factors where factor_id=p_factor and user_id=p_user for update;
 if not found or f.state='revoked' or (f.state='pending' and (f.enrollment_session<>p_previous or f.created_at<now()-interval '15 minutes')) then return false; end if;
 if not exists(select 1 from auth.mfa_factors where id=p_factor and user_id=p_user and status='verified' and factor_type='totp') then return false; end if;
 if not exists(select 1 from auth.sessions where id=p_session and user_id=p_user and aal='aal2' and (not_after is null or not_after>now())) then return false; end if;
 insert into public.edb_admin_sessions(session_id,user_id) values(p_session,p_user) on conflict(session_id) do nothing;
 update public.edb_admin_sessions set mfa_verified_at=now(),mfa_factor_id=p_factor where session_id=p_session and user_id=p_user and revoked_at is null;
 if not found then return false; end if;
 update public.edb_admin_factors set state='trusted',trusted_at=coalesce(trusted_at,now()) where factor_id=p_factor;
 return true;
end $$;
create or replace function public.edb_trust_factor(p_user uuid,p_session uuid,p_previous uuid,p_factor uuid) returns boolean
language sql security invoker set search_path='' as $$ select edb_private.trust_factor(p_user,p_session,p_previous,p_factor); $$;
create or replace function public.edb_revoke_factor(p_user uuid,p_factor uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':mfa',0));
 if (select count(*) from public.edb_admin_factors where user_id=p_user and state='trusted')<2 then return false; end if;
 update public.edb_admin_factors set state='revoked' where user_id=p_user and factor_id=p_factor and state='trusted';
 return found;
end $$;
revoke all on function edb_private.trust_factor(uuid,uuid,uuid,uuid),public.edb_trust_factor(uuid,uuid,uuid,uuid),public.edb_revoke_factor(uuid,uuid) from public,anon,authenticated;
grant execute on function edb_private.trust_factor(uuid,uuid,uuid,uuid),public.edb_trust_factor(uuid,uuid,uuid,uuid),public.edb_revoke_factor(uuid,uuid) to service_role;
commit;

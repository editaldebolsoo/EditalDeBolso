-- Only outbound requests to our production API. No customer text or addresses stored.
create extension if not exists pg_net with schema extensions;
revoke usage on schema net from public, anon, authenticated;
revoke all on net.http_request_queue, net._http_response from public, anon, authenticated;
create table edb_private.support_poll (
 singleton boolean primary key default true check (singleton),
 ticket_hash bytea, expires timestamptz, started timestamptz default now() not null,
 last_poll timestamptz, request_id bigint
);
insert into edb_private.support_poll default values;
create table edb_private.support_sent (
 inbound_id uuid primary key, outbound_id uuid not null, processed_at timestamptz default now() not null
);
revoke all on edb_private.support_poll, edb_private.support_sent from public,anon,authenticated,service_role;
alter table edb_private.support_poll enable row level security;
alter table edb_private.support_sent enable row level security;

create function edb_private.poll_support() returns bigint language plpgsql security invoker set search_path='' as $$
declare ticket text:=encode(extensions.gen_random_bytes(32),'hex'); rid bigint;
begin
 select net.http_post(url:='https://editaldebolso.lbthub.com/api/atendimento',
  headers:=jsonb_build_object('Content-Type','application/json','Origin','https://editaldebolso.lbthub.com','Authorization','Bearer '||ticket),
  body:='{}'::jsonb, timeout_milliseconds:=45000) into rid;
 update edb_private.support_poll set request_id=rid,ticket_hash=extensions.digest(ticket,'sha256'), expires=now()+interval '75 seconds';
 delete from edb_private.support_sent where processed_at<now()-interval '35 days';
 return rid;
end $$;
revoke all on function edb_private.poll_support() from public,anon,authenticated,service_role;
create function public.edb_support_claim(p_ticket text) returns timestamptz language sql security definer set search_path='' as $$
 update edb_private.support_poll set ticket_hash=null,last_poll=now()
 where ticket_hash=extensions.digest(p_ticket,'sha256') and expires>now()
 returning greatest(started,now()-interval '30 days')
$$;
create function public.edb_support_done(p_ids uuid[]) returns uuid[] language sql security definer set search_path='' as $$
 select coalesce(array_agg(inbound_id),'{}'::uuid[]) from edb_private.support_sent where inbound_id=any(p_ids)
$$;
create function public.edb_support_save(p_id uuid,p_sent uuid) returns void language sql security definer set search_path='' as $$
 insert into edb_private.support_sent(inbound_id,outbound_id) values(p_id,p_sent) on conflict do nothing
$$;
revoke all on function public.edb_support_claim(text), public.edb_support_done(uuid[]), public.edb_support_save(uuid,uuid) from public,anon,authenticated;
grant execute on function public.edb_support_claim(text), public.edb_support_done(uuid[]), public.edb_support_save(uuid,uuid) to service_role;
notify pgrst,'reload schema';

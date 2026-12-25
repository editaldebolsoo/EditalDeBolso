-- V8: daily retention, independent from traffic or external advertisements.
create extension if not exists pg_cron;
select cron.schedule('edb-v8-retention','17 5 * * *','select public.edb_marketing_purge()');

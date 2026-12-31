-- Replace the old poller atomically after deploying the queue consumer.
select cron.schedule('edb-support-forward','20 seconds','select edb_private.support_tick()');

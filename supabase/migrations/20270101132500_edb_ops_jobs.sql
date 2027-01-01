-- Execute after deploying backend with private single-use job authentication.
select edb_private.ops_backup();
select edb_private.ops_files_check();
select cron.schedule('edb-catalog-restore','15 6 * * *','select edb_private.ops_backup()');
select cron.schedule('edb-material-integrity','7 * * * *','select edb_private.ops_files_check()');
select cron.schedule('edb-payment-reconcile','*/5 * * * *','select edb_private.ops_tick()');

-- Ejecútalo UNA vez en Supabase → SQL Editor, después de desplegar las funciones.
-- Sustituye <PROJECT_REF> y <CRON_SECRET> (el mismo valor que guardaste como secreto).
-- No es una migración porque contiene la URL del proyecto y un secreto.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'push-dispatch',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/push-dispatch',
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', '<CRON_SECRET>'),
    body := '{}'::jsonb
  );
  $$
);

-- Para comprobarlo:  select * from cron.job;  select * from cron.job_run_details order by start_time desc limit 5;
-- Para quitarlo:     select cron.unschedule('push-dispatch');

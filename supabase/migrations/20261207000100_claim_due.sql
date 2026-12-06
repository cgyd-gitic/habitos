-- Reclama de forma atómica los avisos vencidos: dos ejecuciones solapadas nunca reciben la misma fila.
create or replace function public.claim_due(p_now timestamptz)
returns setof public.scheduled_notification
language sql
security definer
set search_path = public
as $$
  update public.scheduled_notification n
     set status = 'sending'
   where n.id in (
     select id from public.scheduled_notification
      where status = 'pending' and fire_at <= p_now
      order by fire_at
      for update skip locked
      limit 500)
  returning n.*;
$$;
revoke all on function public.claim_due(timestamptz) from public, anon, authenticated;
grant execute on function public.claim_due(timestamptz) to service_role;

-- Filas que se quedaron en 'sending' más de 10 min (función caída) se marcan como fallidas, no se reenvían.
create or replace function public.fail_stuck()
returns void language sql security definer set search_path = public as $$
  update public.scheduled_notification set status = 'failed'
   where status = 'sending' and fire_at < now() - interval '10 minutes';
$$;
revoke all on function public.fail_stuck() from public, anon, authenticated;
grant execute on function public.fail_stuck() to service_role;

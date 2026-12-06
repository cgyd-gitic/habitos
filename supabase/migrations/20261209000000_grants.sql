-- Los proyectos nuevos de Supabase ya no dan permisos automáticos sobre las tablas de public
-- a los roles de la API. Se conceden explícitamente: RLS (owner_all) sigue limitando cada fila a su dueño.
-- anon no recibe nada: la app solo funciona con sesión iniciada.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;

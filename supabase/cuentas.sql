-- Cuentas y rutas de la app. Se pega entero en Supabase > SQL Editor y se pulsa Run.
create table if not exists public.perfiles (
  id uuid primary key references auth.users on delete cascade,
  usuario text not null unique,
  es_admin boolean not null default false
);
create table if not exists public.rutas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.perfiles on delete cascade,
  tipo text not null check (tipo in ('plan', 'hecha')),
  nombre text not null check (char_length(nombre) <= 300),
  datos jsonb not null check (pg_column_size(datos) < 1000000),
  creada timestamptz not null default now(),
  unique (user_id, tipo, nombre)
);

-- El perfil se crea solo al registrarse
create or replace function public.nuevo_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfiles (id, usuario) values (new.id, lower(split_part(new.email, '@', 1)));
  return new;
end $$;
drop trigger if exists al_registrarse on auth.users;
create trigger al_registrarse after insert on auth.users
  for each row execute function public.nuevo_perfil();

create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select es_admin from public.perfiles where id = auth.uid()), false)
$$;

alter table public.perfiles enable row level security;
alter table public.rutas enable row level security;

revoke all on public.perfiles, public.rutas from anon, authenticated;
-- Nadie puede hacerse admin desde la web: en perfiles solo se puede leer
grant select on public.perfiles to authenticated;
grant select, insert, update, delete on public.rutas to authenticated;

drop policy if exists ver_perfil on public.perfiles;
create policy ver_perfil on public.perfiles for select to authenticated
  using (id = auth.uid() or public.es_admin());

drop policy if exists ver_rutas on public.rutas;
create policy ver_rutas on public.rutas for select to authenticated
  using (user_id = auth.uid() or public.es_admin());
drop policy if exists crear_rutas on public.rutas;
create policy crear_rutas on public.rutas for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists cambiar_rutas on public.rutas;
create policy cambiar_rutas on public.rutas for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists borrar_rutas on public.rutas;
create policy borrar_rutas on public.rutas for delete to authenticated
  using (user_id = auth.uid());

-- Por si alguien se registró antes de pegar esto
insert into public.perfiles (id, usuario)
  select id, lower(split_part(email, '@', 1)) from auth.users
  on conflict do nothing;

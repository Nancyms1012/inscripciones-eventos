-- =====================================================================
-- INSCRIPCIONES-EVENTOS: esquema para cualquier evento
-- Proyecto Supabase: ijqalxopeqyqfzwpfmfj (el mismo de La Copa)
-- Ejecutar UNA vez en Supabase > SQL Editor.
--
-- Todas las tablas llevan el prefijo ie_ y NO tocan ninguna tabla de La Copa
-- (inscripciones, cronograma, pasos_carrera, config_inscripciones, boxes, etc.).
--
-- Seguridad (RLS activo en todo):
--   * Publico (llave anon): solo LEE eventos publicados con sus modalidades y
--     categorias, y se inscribe unicamente mediante la funcion ie_inscribir().
--     No puede leer inscripciones, cedulas ni correos.
--   * Personal con login (tabla ie_admins): rol admin / operador / juez.
--       admin    = todo
--       operador = ve inscripciones y registra check-in
--       juez     = solo lectura de inscripciones y check-in
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Personal autorizado
-- ---------------------------------------------------------------------
create table if not exists public.ie_admins (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  rol       text not null default 'admin' check (rol in ('admin', 'operador', 'juez')),
  creado_en timestamptz not null default now()
);

create or replace function public.ie_rol()
returns text language sql stable security definer set search_path = public as $$
  select rol from public.ie_admins where user_id = auth.uid()
$$;

create or replace function public.ie_es_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select rol = 'admin' from public.ie_admins where user_id = auth.uid()), false)
$$;

create or replace function public.ie_es_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.ie_admins where user_id = auth.uid())
$$;

create or replace function public.ie_toca_actualizado()
returns trigger language plpgsql as $$
begin
  new.actualizado_en = now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 1. Eventos, modalidades y categorias (todo configurable desde el admin)
-- ---------------------------------------------------------------------
create table if not exists public.ie_eventos (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  nombre           text not null,
  tipo_evento      text not null default 'Otro',
  descripcion      text not null default '',
  lugar            text not null default '',
  fecha_inicio     date,
  fecha_fin        date,
  anio_competitivo int  not null default extract(year from now())::int,  -- edad = anio_competitivo - anio de nacimiento
  logo_url         text not null default '',
  publicado        boolean not null default false,   -- visible para el publico
  abierto          boolean not null default true,    -- interruptor manual de inscripciones
  cierre_at        timestamptz,                      -- cierre automatico (opcional)
  pagos            jsonb not null default '{
    "efectivo": {"activo": true,  "instrucciones": ""},
    "sinpe":    {"activo": false, "numero": "", "nombre": "", "instrucciones": ""},
    "tarjeta":  {"activo": false, "proveedor": "", "instrucciones": "", "auto_confirmar": false}
  }'::jsonb,
  campos           jsonb not null default '{}'::jsonb, -- opciones del formulario (pide_beneficiario, pide_licencia, ...)
  terminos         text not null default '',
  dias             jsonb not null default '[]'::jsonb, -- [{"clave":"D1","nombre":"Sabado"}] para el check-in
  creado_por       uuid default auth.uid(),
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now()
);

create table if not exists public.ie_modalidades (
  id             uuid primary key default gen_random_uuid(),
  evento_id      uuid not null references public.ie_eventos(id) on delete cascade,
  nombre         text not null,
  descripcion    text not null default '',
  orden          int  not null default 0,
  activa         boolean not null default true,
  abierta        boolean not null default true,     -- permite cerrar una modalidad sin cerrar el evento
  cierre_at      timestamptz,
  cupo           int check (cupo is null or cupo >= 0),   -- cupo total de la modalidad (null = sin limite)
  dias           text[] not null default '{}',      -- claves de ie_eventos.dias en las que participa
  una_por_persona boolean not null default false,   -- true: una persona solo puede inscribirse una vez en la modalidad
  es_menores     boolean not null default false,    -- true: formulario de menores (datos del encargado)
  creado_en      timestamptz not null default now(),
  unique (evento_id, nombre)
);

create table if not exists public.ie_categorias (
  id             uuid primary key default gen_random_uuid(),
  evento_id      uuid not null references public.ie_eventos(id) on delete cascade,
  modalidad_id   uuid not null references public.ie_modalidades(id) on delete cascade,
  nombre         text not null,
  genero         text not null default 'FM' check (genero in ('M', 'F', 'FM')),
  edad_min       int,
  edad_max       int,
  precio         numeric(12,0) not null default 0 check (precio >= 0),
  link_tarjeta   text not null default '',          -- enlace de pago con tarjeta (opcional)
  cupo           int check (cupo is null or cupo >= 0),
  sufijo_genero  boolean not null default true,     -- agrega "Femenino"/"Masculino" al nombre guardado
  orden          int  not null default 0,
  activa         boolean not null default true,
  creado_en      timestamptz not null default now(),
  unique (modalidad_id, nombre, genero),
  check (edad_min is null or edad_max is null or edad_min <= edad_max)
);

create index if not exists ie_modalidades_evento_idx on public.ie_modalidades (evento_id, orden);
create index if not exists ie_categorias_modalidad_idx on public.ie_categorias (modalidad_id, orden);

-- ---------------------------------------------------------------------
-- 2. Inscripciones y check-in
-- ---------------------------------------------------------------------
create table if not exists public.ie_inscripciones (
  id                    uuid primary key default gen_random_uuid(),
  codigo_inscripcion    text not null unique,
  evento_id             uuid not null references public.ie_eventos(id) on delete restrict,
  modalidad_id          uuid references public.ie_modalidades(id) on delete set null,
  categoria_id          uuid references public.ie_categorias(id) on delete set null,
  modalidad             text not null,              -- nombre guardado (para reportes aunque se edite la config)
  categoria             text not null,
  nacionalidad          text not null default '',
  tipo_identificacion   text not null default '',
  numero_identificacion text not null,
  nombre                text not null,
  primer_apellido       text not null default '',
  segundo_apellido      text not null default '',
  celular               text not null default '',
  email                 text not null,
  fecha_nacimiento      date,
  genero                text check (genero in ('M', 'F')),
  provincia             text not null default '',
  canton                text not null default '',
  equipo                text not null default '',
  tipo_licencia         text not null default '',
  uci_id                text not null default '',
  talla_camiseta        text not null default '',
  beneficiario_nombre   text not null default '',
  beneficiario_cedula   text not null default '',
  beneficiario_telefono text not null default '',
  beneficiario_parentesco text not null default '',
  metodo_pago           text not null check (metodo_pago in ('Tarjeta', 'Sinpe', 'Efectivo')),
  monto                 numeric(12,0) not null default 0,   -- calculado por el servidor a partir del precio de la categoria
  comprobante_url       text,
  requiere_factura      boolean not null default false,
  factura_nombre        text not null default '',
  factura_cedula        text not null default '',
  factura_email         text not null default '',
  estado_pago           text not null default 'pendiente' check (estado_pago in ('pendiente', 'confirmado')),
  email_enviado         boolean not null default false,
  dorsal                text not null default '',
  extra                 jsonb not null default '{}'::jsonb,
  creado_en             timestamptz not null default now(),
  actualizado_en        timestamptz not null default now()
);

create index if not exists ie_insc_evento_idx on public.ie_inscripciones (evento_id, creado_en desc);
create index if not exists ie_insc_ident_idx on public.ie_inscripciones (evento_id, numero_identificacion);
create index if not exists ie_insc_email_idx on public.ie_inscripciones (email);

create table if not exists public.ie_checkins (
  id             uuid primary key default gen_random_uuid(),
  inscripcion_id uuid not null references public.ie_inscripciones(id) on delete cascade,
  dia            text not null,                       -- clave de ie_eventos.dias
  operador       text not null default '',
  creado_en      timestamptz not null default now(),
  unique (inscripcion_id, dia)
);

drop trigger if exists ie_eventos_actualizado on public.ie_eventos;
create trigger ie_eventos_actualizado before update on public.ie_eventos
  for each row execute function public.ie_toca_actualizado();
drop trigger if exists ie_insc_actualizado on public.ie_inscripciones;
create trigger ie_insc_actualizado before update on public.ie_inscripciones
  for each row execute function public.ie_toca_actualizado();

-- ---------------------------------------------------------------------
-- 3. Seguridad (RLS)
-- ---------------------------------------------------------------------
alter table public.ie_admins        enable row level security;
alter table public.ie_eventos       enable row level security;
alter table public.ie_modalidades   enable row level security;
alter table public.ie_categorias    enable row level security;
alter table public.ie_inscripciones enable row level security;
alter table public.ie_checkins      enable row level security;

-- Permisos de tabla: el publico solo lee la configuracion publicada
revoke all on public.ie_admins, public.ie_eventos, public.ie_modalidades, public.ie_categorias,
              public.ie_inscripciones, public.ie_checkins from anon, authenticated;
grant select on public.ie_eventos, public.ie_modalidades, public.ie_categorias to anon;
grant select, insert, update, delete on public.ie_eventos, public.ie_modalidades, public.ie_categorias,
              public.ie_inscripciones, public.ie_checkins, public.ie_admins to authenticated;

-- ie_admins: solo administradores
drop policy if exists ie_admins_admin on public.ie_admins;
create policy ie_admins_admin on public.ie_admins for all to authenticated
  using (public.ie_es_admin()) with check (public.ie_es_admin());
drop policy if exists ie_admins_yo on public.ie_admins;
create policy ie_admins_yo on public.ie_admins for select to authenticated
  using (user_id = auth.uid());

-- Eventos / modalidades / categorias: publico lee lo publicado; admin escribe todo
drop policy if exists ie_eventos_publico on public.ie_eventos;
create policy ie_eventos_publico on public.ie_eventos for select to anon, authenticated
  using (publicado or public.ie_es_staff());
drop policy if exists ie_eventos_admin on public.ie_eventos;
create policy ie_eventos_admin on public.ie_eventos for all to authenticated
  using (public.ie_es_admin()) with check (public.ie_es_admin());

drop policy if exists ie_modalidades_publico on public.ie_modalidades;
create policy ie_modalidades_publico on public.ie_modalidades for select to anon, authenticated
  using (exists (select 1 from public.ie_eventos e where e.id = evento_id and (e.publicado or public.ie_es_staff())));
drop policy if exists ie_modalidades_admin on public.ie_modalidades;
create policy ie_modalidades_admin on public.ie_modalidades for all to authenticated
  using (public.ie_es_admin()) with check (public.ie_es_admin());

drop policy if exists ie_categorias_publico on public.ie_categorias;
create policy ie_categorias_publico on public.ie_categorias for select to anon, authenticated
  using (exists (select 1 from public.ie_eventos e where e.id = evento_id and (e.publicado or public.ie_es_staff())));
drop policy if exists ie_categorias_admin on public.ie_categorias;
create policy ie_categorias_admin on public.ie_categorias for all to authenticated
  using (public.ie_es_admin()) with check (public.ie_es_admin());

-- Inscripciones: el personal las ve; solo admin y operador las modifican; solo admin las borra
drop policy if exists ie_insc_ver on public.ie_inscripciones;
create policy ie_insc_ver on public.ie_inscripciones for select to authenticated
  using (public.ie_es_staff());
drop policy if exists ie_insc_editar on public.ie_inscripciones;
create policy ie_insc_editar on public.ie_inscripciones for update to authenticated
  using (public.ie_rol() in ('admin', 'operador')) with check (public.ie_rol() in ('admin', 'operador'));
drop policy if exists ie_insc_borrar on public.ie_inscripciones;
create policy ie_insc_borrar on public.ie_inscripciones for delete to authenticated
  using (public.ie_es_admin());
drop policy if exists ie_insc_crear_admin on public.ie_inscripciones;
create policy ie_insc_crear_admin on public.ie_inscripciones for insert to authenticated
  with check (public.ie_es_admin());

-- Check-in
drop policy if exists ie_checkins_ver on public.ie_checkins;
create policy ie_checkins_ver on public.ie_checkins for select to authenticated
  using (public.ie_es_staff());
drop policy if exists ie_checkins_escribir on public.ie_checkins;
create policy ie_checkins_escribir on public.ie_checkins for all to authenticated
  using (public.ie_rol() in ('admin', 'operador')) with check (public.ie_rol() in ('admin', 'operador'));

-- ---------------------------------------------------------------------
-- 4. Funciones publicas (la unica via de escritura del publico)
-- ---------------------------------------------------------------------

-- Cuantos inscritos hay por modalidad y por categoria (para mostrar cupos)
create or replace function public.ie_cupos(p_evento uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'modalidades', coalesce((select jsonb_object_agg(modalidad_id, n) from (
        select modalidad_id, count(*) n from public.ie_inscripciones
        where evento_id = p_evento and modalidad_id is not null group by modalidad_id) x), '{}'::jsonb),
    'categorias', coalesce((select jsonb_object_agg(categoria_id, n) from (
        select categoria_id, count(*) n from public.ie_inscripciones
        where evento_id = p_evento and categoria_id is not null group by categoria_id) y), '{}'::jsonb)
  )
$$;

-- Codigo de inscripcion legible, unico por evento
create or replace function public.ie_generar_codigo(p_slug text)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  pref text := upper(left(regexp_replace(p_slug, '[^a-z0-9]', '', 'g'), 3));
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  cod text;
  i int;
begin
  if pref = '' then pref := 'IE'; end if;
  loop
    cod := pref || '-';
    for i in 1..6 loop
      cod := cod || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.ie_inscripciones where codigo_inscripcion = cod);
  end loop;
  return cod;
end $$;

-- Inscribirse. El precio y las reglas se validan aqui, no en el navegador.
create or replace function public.ie_inscribir(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  ev   public.ie_eventos%rowtype;
  mo   public.ie_modalidades%rowtype;
  ca   public.ie_categorias%rowtype;
  cod  text;
  nuevo uuid;
  metodo text := p->>'metodo_pago';
  ident text := btrim(coalesce(p->>'numero_identificacion', ''));
  estado text := 'pendiente';
  n_mod int;
  n_cat int;
begin
  select * into ev from public.ie_eventos where id = (p->>'evento_id')::uuid and publicado;
  if not found then raise exception 'EVENTO_NO_DISPONIBLE'; end if;
  if not ev.abierto or (ev.cierre_at is not null and ev.cierre_at <= now()) then
    raise exception 'INSCRIPCIONES_CERRADAS';
  end if;

  select * into mo from public.ie_modalidades
   where id = (p->>'modalidad_id')::uuid and evento_id = ev.id and activa;
  if not found then raise exception 'MODALIDAD_NO_DISPONIBLE'; end if;
  if not mo.abierta or (mo.cierre_at is not null and mo.cierre_at <= now()) then
    raise exception 'MODALIDAD_CERRADA';
  end if;

  select * into ca from public.ie_categorias
   where id = (p->>'categoria_id')::uuid and modalidad_id = mo.id and activa;
  if not found then raise exception 'CATEGORIA_NO_DISPONIBLE'; end if;

  if metodo not in ('Tarjeta', 'Sinpe', 'Efectivo') then raise exception 'METODO_PAGO_INVALIDO'; end if;
  if (ev.pagos -> lower(metodo) ->> 'activo')::boolean is distinct from true then
    raise exception 'METODO_PAGO_NO_DISPONIBLE';
  end if;
  if ident = '' or btrim(coalesce(p->>'nombre', '')) = '' or btrim(coalesce(p->>'email', '')) = '' then
    raise exception 'DATOS_INCOMPLETOS';
  end if;

  -- Duplicados
  if exists (
    select 1 from public.ie_inscripciones i
     where i.evento_id = ev.id and i.numero_identificacion = ident and i.modalidad_id = mo.id
       and (mo.una_por_persona or i.categoria_id = ca.id)
  ) then raise exception 'YA_INSCRITO'; end if;

  -- Cupos
  if mo.cupo is not null then
    select count(*) into n_mod from public.ie_inscripciones where modalidad_id = mo.id;
    if n_mod >= mo.cupo then raise exception 'CUPO_LLENO'; end if;
  end if;
  if ca.cupo is not null then
    select count(*) into n_cat from public.ie_inscripciones where categoria_id = ca.id;
    if n_cat >= ca.cupo then raise exception 'CUPO_LLENO'; end if;
  end if;

  -- Pago con tarjeta confirmado al regresar (solo si el evento lo permite)
  if metodo = 'Tarjeta' and (ev.pagos -> 'tarjeta' ->> 'auto_confirmar')::boolean is true
     and p->>'pago_retorno' = 'ok' then
    estado := 'confirmado';
  end if;

  cod := public.ie_generar_codigo(ev.slug);

  insert into public.ie_inscripciones (
    codigo_inscripcion, evento_id, modalidad_id, categoria_id, modalidad, categoria,
    nacionalidad, tipo_identificacion, numero_identificacion, nombre, primer_apellido, segundo_apellido,
    celular, email, fecha_nacimiento, genero, provincia, canton, equipo, tipo_licencia, uci_id, talla_camiseta,
    beneficiario_nombre, beneficiario_cedula, beneficiario_telefono, beneficiario_parentesco,
    metodo_pago, monto, comprobante_url, requiere_factura, factura_nombre, factura_cedula, factura_email,
    estado_pago, extra
  ) values (
    cod, ev.id, mo.id, ca.id, mo.nombre,
    case when p->>'categoria_nombre' is not null and p->>'categoria_nombre' <> '' then p->>'categoria_nombre' else ca.nombre end,
    coalesce(p->>'nacionalidad', ''), coalesce(p->>'tipo_identificacion', ''), ident,
    btrim(p->>'nombre'), coalesce(p->>'primer_apellido', ''), coalesce(p->>'segundo_apellido', ''),
    coalesce(p->>'celular', ''), btrim(p->>'email'), nullif(p->>'fecha_nacimiento', '')::date,
    nullif(p->>'genero', ''), coalesce(p->>'provincia', ''), coalesce(p->>'canton', ''),
    coalesce(p->>'equipo', ''), coalesce(p->>'tipo_licencia', ''), coalesce(p->>'uci_id', ''),
    coalesce(p->>'talla_camiseta', ''),
    coalesce(p->>'beneficiario_nombre', ''), coalesce(p->>'beneficiario_cedula', ''),
    coalesce(p->>'beneficiario_telefono', ''), coalesce(p->>'beneficiario_parentesco', ''),
    metodo, ca.precio, nullif(p->>'comprobante_url', ''),
    coalesce((p->>'requiere_factura')::boolean, false),
    coalesce(p->>'factura_nombre', ''), coalesce(p->>'factura_cedula', ''), coalesce(p->>'factura_email', ''),
    estado, coalesce(p->'extra', '{}'::jsonb)
  ) returning id into nuevo;

  return jsonb_build_object('id', nuevo, 'codigo', cod, 'monto', ca.precio, 'estado_pago', estado);
end $$;

-- Consulta del ciclista con su codigo: devuelve solo datos no sensibles
create or replace function public.ie_mi_inscripcion(p_codigo text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'codigo', i.codigo_inscripcion, 'evento', e.nombre, 'lugar', e.lugar,
    'fecha_inicio', e.fecha_inicio, 'fecha_fin', e.fecha_fin,
    'modalidad', i.modalidad, 'categoria', i.categoria,
    'nombre', i.nombre, 'primer_apellido', i.primer_apellido,
    'estado_pago', i.estado_pago, 'metodo_pago', i.metodo_pago, 'monto', i.monto, 'dorsal', i.dorsal,
    'checkins', coalesce((select jsonb_agg(c.dia) from public.ie_checkins c where c.inscripcion_id = i.id), '[]'::jsonb)
  )
  from public.ie_inscripciones i join public.ie_eventos e on e.id = i.evento_id
  where i.codigo_inscripcion = upper(btrim(p_codigo)) and e.publicado
$$;

-- Lista publica de inscritos (nombre y categoria; sin cedula ni contacto)
create or replace function public.ie_lista_publica(p_evento uuid)
returns table (nombre text, primer_apellido text, modalidad text, categoria text, equipo text, estado_pago text)
language sql stable security definer set search_path = public as $$
  select i.nombre, i.primer_apellido, i.modalidad, i.categoria, i.equipo, i.estado_pago
  from public.ie_inscripciones i join public.ie_eventos e on e.id = i.evento_id
  where i.evento_id = p_evento and e.publicado and coalesce(e.campos ->> 'lista_publica', 'todos') <> 'no'
  order by i.modalidad, i.categoria, i.primer_apellido, i.nombre
$$;

-- Datos para el correo de confirmacion (solo recien creada la inscripcion, o personal con login)
create or replace function public.ie_datos_correo(p_codigo text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'email', i.email, 'nombre', i.nombre, 'primer_apellido', i.primer_apellido,
    'codigo', i.codigo_inscripcion, 'evento', e.nombre, 'lugar', e.lugar,
    'modalidad', i.modalidad, 'categoria', i.categoria, 'monto', i.monto,
    'metodo_pago', i.metodo_pago, 'fecha_inicio', e.fecha_inicio, 'fecha_fin', e.fecha_fin,
    'pagos', e.pagos, 'email_enviado', i.email_enviado, 'estado_pago', i.estado_pago, 'slug', e.slug,
    'lista_publica', coalesce(e.campos ->> 'lista_publica', 'todos')
  )
  from public.ie_inscripciones i join public.ie_eventos e on e.id = i.evento_id
  where i.codigo_inscripcion = upper(btrim(p_codigo))
    and (public.ie_es_staff() or i.creado_en > now() - interval '2 hours')
$$;

create or replace function public.ie_marcar_email(p_codigo text, p_ok boolean)
returns void language sql volatile security definer set search_path = public as $$
  update public.ie_inscripciones set email_enviado = p_ok
   where codigo_inscripcion = upper(btrim(p_codigo))
     and (public.ie_es_staff() or creado_en > now() - interval '2 hours')
$$;

-- Recuperar la inscripcion sin el codigo: cedula + fecha de nacimiento (dos datos que solo la persona conoce).
-- Devuelve solo datos no sensibles y nunca mas de 20 inscripciones.
create or replace function public.ie_mis_inscripciones(p_cedula text, p_nacimiento date)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x.j order by x.creado), '[]'::jsonb) from (
    select i.creado_en as creado, jsonb_build_object(
      'codigo', i.codigo_inscripcion, 'evento', e.nombre, 'lugar', e.lugar,
      'fecha_inicio', e.fecha_inicio, 'fecha_fin', e.fecha_fin,
      'modalidad', i.modalidad, 'categoria', i.categoria,
      'nombre', i.nombre, 'primer_apellido', i.primer_apellido,
      'estado_pago', i.estado_pago, 'metodo_pago', i.metodo_pago, 'monto', i.monto, 'dorsal', i.dorsal,
      'checkins', coalesce((select jsonb_agg(c.dia) from public.ie_checkins c where c.inscripcion_id = i.id), '[]'::jsonb)
    ) as j
    from public.ie_inscripciones i join public.ie_eventos e on e.id = i.evento_id
    where e.publicado
      and p_nacimiento is not null
      and length(regexp_replace(coalesce(p_cedula, ''), '[^A-Za-z0-9]', '', 'g')) >= 5
      and upper(regexp_replace(i.numero_identificacion, '[^A-Za-z0-9]', '', 'g')) = upper(regexp_replace(p_cedula, '[^A-Za-z0-9]', '', 'g'))
      and i.fecha_nacimiento = p_nacimiento
    order by i.creado_en desc
    limit 20
  ) x
$$;

revoke all on function public.ie_inscribir(jsonb), public.ie_cupos(uuid), public.ie_mi_inscripcion(text),
  public.ie_lista_publica(uuid), public.ie_datos_correo(text), public.ie_marcar_email(text, boolean),
  public.ie_generar_codigo(text), public.ie_mis_inscripciones(text, date) from public;
grant execute on function public.ie_inscribir(jsonb), public.ie_cupos(uuid), public.ie_mi_inscripcion(text),
  public.ie_lista_publica(uuid), public.ie_datos_correo(text), public.ie_marcar_email(text, boolean),
  public.ie_mis_inscripciones(text, date)
  to anon, authenticated;
grant execute on function public.ie_rol(), public.ie_es_admin(), public.ie_es_staff() to anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. Comprobantes de pago (SINPE): el publico sube, solo el personal ve
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ie-comprobantes', 'ie-comprobantes', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

drop policy if exists ie_comprobantes_subir on storage.objects;
create policy ie_comprobantes_subir on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'ie-comprobantes');
drop policy if exists ie_comprobantes_ver on storage.objects;
create policy ie_comprobantes_ver on storage.objects for select to authenticated
  using (bucket_id = 'ie-comprobantes' and public.ie_es_staff());

-- ---------------------------------------------------------------------
-- 6. Despues de correr este archivo: dar permiso de administrador a tu usuario
--    (primero crea el usuario en Authentication > Users)
--
--   insert into public.ie_admins (user_id, rol)
--   select id, 'admin' from auth.users where email = 'tu@correo.com'
--   on conflict (user_id) do update set rol = 'admin';
-- ---------------------------------------------------------------------

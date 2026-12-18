import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';

const db = new PGlite();
const sql = fs.readFileSync('./ie_schema.sql', 'utf8');

// Simulacion minima de Supabase (roles, auth, storage)
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit int, allowed_mime_types text[]);
  create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant usage on schema public, auth to anon, authenticated;
  grant select on auth.users to authenticated;
`);

const res = {};
const ok = (n, v) => { res[n] = v; };
try {
  await db.exec(sql);
  ok('schema', 'OK');
  // Se corre dos veces para comprobar que es repetible
  await db.exec(sql);
  ok('schema_repetible', 'OK');
} catch (e) { ok('schema_error', e.message); console.log(res); process.exit(1); }

const as = async (rol, sub, q, params) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${sub || ''}', false);`);
  if (rol !== 'postgres') await db.exec(`set role ${rol};`);
  try { const r = await db.query(q, params); return r.rows; }
  catch (e) { return { error: e.message }; }
  finally { await db.exec('reset role;'); }
};

// usuarios
const adminId = '11111111-1111-1111-1111-111111111111';
const opId = '22222222-2222-2222-2222-222222222222';
const juezId = '33333333-3333-3333-3333-333333333333';
await db.exec(`insert into auth.users(id,email) values ('${adminId}','admin@x.com'),('${opId}','op@x.com'),('${juezId}','juez@x.com');
  insert into public.ie_admins(user_id,rol) values ('${adminId}','admin'),('${opId}','operador'),('${juezId}','juez');`);

// admin crea evento, modalidad, categorias
const ev = await as('authenticated', adminId, `insert into ie_eventos (slug,nombre,tipo_evento,publicado,abierto,pagos) values ('copa-demo','Copa Demo','Ciclismo de montana', false, true,
  '{"efectivo":{"activo":true},"sinpe":{"activo":true,"numero":"8888"},"tarjeta":{"activo":false}}'::jsonb) returning id`);
ok('admin_crea_evento', Array.isArray(ev) ? 'OK' : ev);
const evId = ev[0].id;
const mo = await as('authenticated', adminId, `insert into ie_modalidades (evento_id,nombre,cupo) values ($1,'XCO',3) returning id`, [evId]);
const moId = mo[0].id;
const ca = await as('authenticated', adminId, `insert into ie_categorias (evento_id,modalidad_id,nombre,genero,edad_min,edad_max,precio,cupo) values ($1,$2,'Elite','FM',19,34,15000,2) returning id`, [evId, moId]);
const caId = ca[0].id;
const ca2 = await as('authenticated', adminId, `insert into ie_categorias (evento_id,modalidad_id,nombre,genero,precio) values ($1,$2,'Open','FM',12000) returning id`, [evId, moId]);

// operador y juez no pueden crear eventos
ok('operador_no_crea_evento', JSON.stringify(await as('authenticated', opId, `insert into ie_eventos (slug,nombre) values ('x','X')`)).includes('row-level security') ? 'BLOQUEADO' : 'FALLA');
ok('anon_no_crea_evento', JSON.stringify(await as('anon', '', `insert into ie_eventos (slug,nombre) values ('y','Y')`)).includes('permission denied') ? 'BLOQUEADO' : 'FALLA');

// publico: evento no publicado no se ve
ok('anon_ve_no_publicado', (await as('anon', '', `select count(*)::int n from ie_eventos`))[0].n);
await as('authenticated', adminId, `update ie_eventos set publicado = true where id = $1`, [evId]);
ok('anon_ve_publicado', (await as('anon', '', `select count(*)::int n from ie_eventos`))[0].n);
ok('anon_ve_categorias', (await as('anon', '', `select count(*)::int n from ie_categorias`))[0].n);
ok('anon_lee_inscripciones', JSON.stringify(await as('anon', '', `select * from ie_inscripciones`)).includes('permission denied') ? 'BLOQUEADO' : 'FALLA');

const base = (extra = {}) => JSON.stringify({ evento_id: evId, modalidad_id: moId, categoria_id: caId, metodo_pago: 'Sinpe',
  numero_identificacion: '101110111', nombre: 'Ana', primer_apellido: 'Mora', email: 'ana@x.com', genero: 'F', fecha_nacimiento: '1995-03-02', ...extra });

const r1 = await as('anon', '', `select ie_inscribir($1::jsonb) r`, [base()]);
ok('inscribir_ok', r1[0] && r1[0].r ? `${r1[0].r.codigo} monto=${r1[0].r.monto} estado=${r1[0].r.estado_pago}` : r1);
ok('duplicado', (await as('anon', '', `select ie_inscribir($1::jsonb)`, [base()])).error);
ok('metodo_inactivo_tarjeta', (await as('anon', '', `select ie_inscribir($1::jsonb)`, [base({ metodo_pago: 'Tarjeta', numero_identificacion: '202' })])).error);
ok('monto_manipulado_se_ignora', (await as('anon', '', `select ie_inscribir($1::jsonb) r`, [base({ numero_identificacion: '303', monto: 1, precio: 1 })]))[0].r.monto);
// cupo de la categoria = 2 -> la tercera falla
ok('cupo_categoria', (await as('anon', '', `select ie_inscribir($1::jsonb)`, [base({ numero_identificacion: '404' })])).error);
// otra categoria dentro del cupo de modalidad (3): ya hay 2, entra una mas
const caOpen = ca2[0].id;
ok('otra_categoria_ok', (await as('anon', '', `select ie_inscribir($1::jsonb) r`, [base({ numero_identificacion: '505', categoria_id: caOpen })]))[0].r.codigo ? 'OK' : 'FALLA');
ok('cupo_modalidad', (await as('anon', '', `select ie_inscribir($1::jsonb)`, [base({ numero_identificacion: '606', categoria_id: caOpen })])).error);
ok('cupos_json', JSON.stringify((await as('anon', '', `select ie_cupos($1) c`, [evId]))[0].c.modalidades));

// cierre
await as('authenticated', adminId, `update ie_eventos set abierto = false where id = $1`, [evId]);
ok('cerrado', (await as('anon', '', `select ie_inscribir($1::jsonb)`, [base({ numero_identificacion: '707' })])).error);
await as('authenticated', adminId, `update ie_eventos set abierto = true, cierre_at = now() - interval '1 hour' where id = $1`, [evId]);
ok('cierre_fecha', (await as('anon', '', `select ie_inscribir($1::jsonb)`, [base({ numero_identificacion: '808' })])).error);
await as('authenticated', adminId, `update ie_eventos set cierre_at = null where id = $1`, [evId]);

// consulta del ciclista
const cod = r1[0].r.codigo;
const mi = (await as('anon', '', `select ie_mi_inscripcion($1) m`, [cod.toLowerCase()]))[0].m;
ok('mi_inscripcion', mi ? `${mi.nombre} ${mi.categoria} ${mi.estado_pago} (sin cedula: ${mi.numero_identificacion === undefined})` : 'null');
const porCedula = async (ced, fecha) => (await as('anon', '', `select ie_mis_inscripciones($1, $2::date) m`, [ced, fecha]))[0].m;
const ma = await porCedula('1-0111-0111', '1995-03-02');
ok('por_cedula_ok_con_guiones', ma.length === 1 && ma[0].codigo === cod ? 'OK' : 'FALLA ' + JSON.stringify(ma));
ok('por_cedula_sin_datos_sensibles', ['numero_identificacion', 'email', 'celular', 'fecha_nacimiento'].some((k) => k in ma[0]) ? 'FALLA' : 'OK');
ok('por_cedula_fecha_incorrecta', (await porCedula('101110111', '1995-03-03')).length === 0 ? 'VACIO' : 'FALLA');
ok('por_cedula_cedula_incorrecta', (await porCedula('999999999', '1995-03-02')).length === 0 ? 'VACIO' : 'FALLA');
ok('por_cedula_vacia', (await porCedula('', '1995-03-02')).length === 0 ? 'VACIO' : 'FALLA');
ok('por_cedula_fecha_nula', (await as('anon', '', `select ie_mis_inscripciones('101110111', null) m`))[0].m.length === 0 ? 'VACIO' : 'FALLA');
ok('lista_publica', (await as('anon', '', `select count(*)::int n from ie_lista_publica($1)`, [evId]))[0].n);
ok('datos_correo_anon_reciente', (await as('anon', '', `select ie_datos_correo($1) d`, [cod]))[0].d ? 'OK' : 'null');
await db.exec(`update ie_inscripciones set creado_en = now() - interval '3 hours'`);
ok('datos_correo_anon_viejo', (await as('anon', '', `select ie_datos_correo($1) d`, [cod]))[0].d === null ? 'BLOQUEADO' : 'FALLA');
ok('datos_correo_admin_viejo', (await as('authenticated', adminId, `select ie_datos_correo($1) d`, [cod]))[0].d ? 'OK' : 'FALLA');

// personal
ok('admin_ve_inscripciones', (await as('authenticated', adminId, `select count(*)::int n from ie_inscripciones`))[0].n);
ok('juez_ve_inscripciones', (await as('authenticated', juezId, `select count(*)::int n from ie_inscripciones`))[0].n);
const idIns = (await as('authenticated', adminId, `select id from ie_inscripciones limit 1`))[0].id;
ok('juez_no_edita', (await as('authenticated', juezId, `update ie_inscripciones set dorsal='9' where id=$1 returning id`, [idIns])).length === 0 ? 'BLOQUEADO' : 'FALLA');
ok('operador_edita', (await as('authenticated', opId, `update ie_inscripciones set dorsal='9' where id=$1 returning id`, [idIns])).length === 1 ? 'OK' : 'FALLA');
ok('operador_checkin', Array.isArray(await as('authenticated', opId, `insert into ie_checkins(inscripcion_id,dia,operador) values ($1,'D1','op') returning id`, [idIns])) ? 'OK' : 'FALLA');
ok('juez_no_checkin', JSON.stringify(await as('authenticated', juezId, `insert into ie_checkins(inscripcion_id,dia) values ($1,'D2')`, [idIns])).includes('row-level security') ? 'BLOQUEADO' : 'FALLA');
ok('juez_ve_checkins', (await as('authenticated', juezId, `select count(*)::int n from ie_checkins`))[0].n);
ok('operador_no_borra', (await as('authenticated', opId, `delete from ie_inscripciones where id=$1 returning id`, [idIns])).length === 0 ? 'BLOQUEADO' : 'FALLA');
ok('usuario_sin_rol_ve_insc', (await as('authenticated', '99999999-9999-9999-9999-999999999999', `select count(*)::int n from ie_inscripciones`))[0].n);
console.log('BORRAR_EVENTO:', JSON.stringify(await as('authenticated', adminId, `delete from ie_eventos where id=$1 returning id`, [evId])));
ok('mi_inscripcion_checkin', JSON.stringify((await as('anon', '', `select ie_mi_inscripcion($1) m`, [cod]))[0].m.checkins));

console.log(JSON.stringify(res, null, 1));

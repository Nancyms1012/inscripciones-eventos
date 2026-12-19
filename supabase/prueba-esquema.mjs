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
  grant usage on schema storage to anon, authenticated;
  grant select on storage.objects to authenticated;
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
const orgAId = '44444444-4444-4444-4444-444444444444';
const orgBId = '55555555-5555-5555-5555-555555555555';
const nadieId = '99999999-9999-9999-9999-999999999999';
await db.exec(`insert into auth.users(id,email) values ('${adminId}','admin@x.com'),('${opId}','Op@x.com'),('${juezId}','juez@x.com'),
  ('${orgAId}','orga@x.com'),('${orgBId}','orgb@x.com'),('${nadieId}','nadie@x.com');
  insert into public.ie_admins(user_id,rol) values ('${adminId}','admin');`);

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
const porCedula = async (ced) => (await as('anon', '', `select ie_mis_inscripciones($1) m`, [ced]))[0].m;
const ma = await porCedula('1-0111-0111');
ok('por_cedula_ok_con_guiones', ma.length === 1 && ma[0].codigo === cod ? 'OK' : 'FALLA ' + JSON.stringify(ma));
ok('por_cedula_sin_datos_sensibles', ['numero_identificacion', 'email', 'celular', 'fecha_nacimiento'].some((k) => k in ma[0]) ? 'FALLA' : 'OK');
ok('por_cedula_incorrecta', (await porCedula('999999999')).length === 0 ? 'VACIO' : 'FALLA');
ok('por_cedula_muy_corta', (await porCedula('1011')).length === 0 ? 'VACIO' : 'FALLA');
ok('por_cedula_vacia', (await porCedula('')).length === 0 ? 'VACIO' : 'FALLA');
ok('lista_publica', (await as('anon', '', `select count(*)::int n from ie_lista_publica($1)`, [evId]))[0].n);
ok('datos_correo_anon_reciente', (await as('anon', '', `select ie_datos_correo($1) d`, [cod]))[0].d ? 'OK' : 'null');
await db.exec(`update ie_inscripciones set creado_en = now() - interval '3 hours'`);
ok('datos_correo_anon_viejo', (await as('anon', '', `select ie_datos_correo($1) d`, [cod]))[0].d === null ? 'BLOQUEADO' : 'FALLA');
ok('datos_correo_admin_viejo', (await as('authenticated', adminId, `select ie_datos_correo($1) d`, [cod]))[0].d ? 'OK' : 'FALLA');

// ---------------------------------------------------------------------
// PERSONAL POR EVENTO: cada organizador ve y maneja SOLO su evento
// ---------------------------------------------------------------------
const bloq = (r) => (Array.isArray(r) ? (r.length === 0 ? 'BLOQUEADO' : 'FALLA') : (/row-level security|permission denied|SIN_PERMISO|SOLO_ADMIN|violates/i.test(r.error || '') ? 'BLOQUEADO' : 'FALLA ' + JSON.stringify(r)));
const n = async (rol, sub, q, params) => { const r = await as(rol, sub, q, params); return Array.isArray(r) ? r[0].n : r; };

// Evento B (de otro organizador): se crea publicado para inscribir y luego se despublica
const evB = (await as('authenticated', adminId, `insert into ie_eventos (slug,nombre,publicado,abierto,pagos) values ('otro-evento','Otro Evento', true, true,
  '{"efectivo":{"activo":true},"sinpe":{"activo":false},"tarjeta":{"activo":false}}'::jsonb) returning id`))[0].id;
const moB = (await as('authenticated', adminId, `insert into ie_modalidades (evento_id,nombre) values ($1,'10K') returning id`, [evB]))[0].id;
const caB = (await as('authenticated', adminId, `insert into ie_categorias (evento_id,modalidad_id,nombre,genero,precio) values ($1,$2,'Libre','FM',5000) returning id`, [evB, moB]))[0].id;
await as('anon', '', `select ie_inscribir($1::jsonb)`, [JSON.stringify({ evento_id: evB, modalidad_id: moB, categoria_id: caB, metodo_pago: 'Efectivo', numero_identificacion: '777', nombre: 'Luis', primer_apellido: 'B', email: 'l@x.com', genero: 'M', fecha_nacimiento: '1990-01-01' })]);
await as('authenticated', adminId, `update ie_eventos set publicado = false where id = $1`, [evB]);
await db.exec(`update ie_inscripciones set creado_en = now() - interval '3 hours'`);
const idInsA = (await as('authenticated', adminId, `select id from ie_inscripciones where evento_id = $1 limit 1`, [evId]))[0].id;
const idInsB = (await as('authenticated', adminId, `select id from ie_inscripciones where evento_id = $1 limit 1`, [evB]))[0].id;
ok('admin_ve_todo', await n('authenticated', adminId, `select count(*)::int n from ie_inscripciones`));

// Sin asignar nadie tiene acceso
ok('sin_asignar_no_ve_nada', await n('authenticated', orgAId, `select count(*)::int n from ie_inscripciones`));
ok('sin_asignar_mi_acceso', JSON.stringify((await as('authenticated', orgAId, `select ie_mi_acceso() a`))[0].a));

// El administrador asigna el equipo
ok('admin_asigna_organizador_A', (await as('authenticated', adminId, `select ie_agregar_staff($1,'orga@x.com','organizador')`, [evId])).error || 'OK');
ok('admin_asigna_organizador_B', (await as('authenticated', adminId, `select ie_agregar_staff($1,'ORGB@x.com','organizador')`, [evB])).error || 'OK');
ok('usuario_inexistente', (await as('authenticated', adminId, `select ie_agregar_staff($1,'nadie-existe@x.com','operador')`, [evId])).error);
ok('rol_invalido', (await as('authenticated', adminId, `select ie_agregar_staff($1,'op@x.com','dios')`, [evId])).error);

// --- Organizador A
ok('orgA_ve_solo_su_evento_en_lista', JSON.stringify((await as('authenticated', orgAId, `select slug from ie_mis_eventos()`)).map((x) => x.slug)));
ok('orgA_mi_acceso', JSON.stringify((await as('authenticated', orgAId, `select ie_mi_acceso() a`))[0].a.eventos.map((e) => e.rol)));
ok('orgA_ve_sus_inscripciones', await n('authenticated', orgAId, `select count(*)::int n from ie_inscripciones where evento_id=$1`, [evId]));
ok('orgA_NO_ve_inscripciones_de_B', await n('authenticated', orgAId, `select count(*)::int n from ie_inscripciones where evento_id=$1`, [evB]));
ok('orgA_total_visible', await n('authenticated', orgAId, `select count(*)::int n from ie_inscripciones`));
ok('orgA_NO_ve_evento_B_despublicado', await n('authenticated', orgAId, `select count(*)::int n from ie_eventos where id=$1`, [evB]));
ok('orgA_NO_ve_categorias_de_B', await n('authenticated', orgAId, `select count(*)::int n from ie_categorias where evento_id=$1`, [evB]));
ok('orgA_edita_su_evento', (await as('authenticated', orgAId, `update ie_eventos set descripcion='hola' where id=$1 returning id`, [evId])).length === 1 ? 'OK' : 'FALLA');
ok('orgA_NO_edita_evento_B', bloq(await as('authenticated', orgAId, `update ie_eventos set descripcion='hackeado' where id=$1 returning id`, [evB])));
ok('orgA_NO_cambia_evento_a_B_publicado', bloq(await as('authenticated', orgAId, `update ie_eventos set slug='copa-demo' where id=$1 returning id`, [evB])));
ok('orgA_NO_crea_evento', bloq(await as('authenticated', orgAId, `insert into ie_eventos (slug,nombre) values ('mio','Mio')`)));
ok('orgA_NO_borra_su_evento', bloq(await as('authenticated', orgAId, `delete from ie_eventos where id=$1 returning id`, [evId])));
ok('orgA_crea_categoria_en_A', Array.isArray(await as('authenticated', orgAId, `insert into ie_categorias (evento_id,modalidad_id,nombre,genero,precio) values ($1,$2,'Nueva','FM',1000) returning id`, [evId, moId])) ? 'OK' : 'FALLA');
ok('orgA_NO_crea_categoria_en_B', bloq(await as('authenticated', orgAId, `insert into ie_categorias (evento_id,modalidad_id,nombre,genero,precio) values ($1,$2,'Colada','FM',1) returning id`, [evB, moB])));
ok('orgA_NO_mueve_categoria_a_B', bloq(await as('authenticated', orgAId, `update ie_categorias set evento_id=$1, modalidad_id=$2 where id=$3 returning id`, [evB, moB, ca2[0].id])));
ok('orgA_NO_edita_inscripcion_de_B', bloq(await as('authenticated', orgAId, `update ie_inscripciones set dorsal='1' where id=$1 returning id`, [idInsB])));
ok('orgA_NO_mueve_inscripcion_a_B', bloq(await as('authenticated', orgAId, `update ie_inscripciones set evento_id=$1 where id=$2 returning id`, [evB, idInsA])));
ok('orgA_NO_borra_inscripcion_de_B', bloq(await as('authenticated', orgAId, `delete from ie_inscripciones where id=$1 returning id`, [idInsB])));
ok('orgA_NO_hace_checkin_en_B', bloq(await as('authenticated', orgAId, `insert into ie_checkins(inscripcion_id,dia) values ($1,'D1') returning id`, [idInsB])));
ok('orgA_hace_checkin_en_A', Array.isArray(await as('authenticated', orgAId, `insert into ie_checkins(inscripcion_id,dia,operador) values ($1,'D1','orga') returning id`, [idInsA])) ? 'OK' : 'FALLA');
ok('orgA_NO_crea_inscripcion_a_mano', bloq(await as('authenticated', orgAId, `insert into ie_inscripciones(codigo_inscripcion,evento_id,modalidad,categoria,numero_identificacion,nombre,email,metodo_pago) values ('ZZZ-111111',$1,'x','x','1','n','e@x.com','Efectivo')`, [evId])));
// correo / comprobantes
ok('orgA_datos_correo_de_A', (await as('authenticated', orgAId, `select ie_datos_correo($1) d`, [cod]))[0].d ? 'OK' : 'FALLA');
const codB = (await as('authenticated', adminId, `select codigo_inscripcion c from ie_inscripciones where id=$1`, [idInsB]))[0].c;
ok('orgA_NO_datos_correo_de_B', (await as('authenticated', orgAId, `select ie_datos_correo($1) d`, [codB]))[0].d === null ? 'BLOQUEADO' : 'FALLA');
await db.exec(`insert into storage.objects(bucket_id,name) values ('ie-comprobantes','copa-demo/a.png'),('ie-comprobantes','otro-evento/b.png')`);
ok('orgA_comprobantes_visibles', await n('authenticated', orgAId, `select count(*)::int n from storage.objects where bucket_id='ie-comprobantes'`));
ok('orgB_comprobantes_visibles', await n('authenticated', orgBId, `select count(*)::int n from storage.objects where bucket_id='ie-comprobantes'`));
ok('anon_comprobantes_visibles', (await as('anon', '', `select count(*)::int n from storage.objects where bucket_id='ie-comprobantes'`)).error ? 'BLOQUEADO' : 'revisar');

// --- Equipo del evento
ok('orgA_agrega_operador_A', (await as('authenticated', orgAId, `select ie_agregar_staff($1,'op@x.com','operador')`, [evId])).error || 'OK');
ok('orgA_agrega_juez_A', (await as('authenticated', orgAId, `select ie_agregar_staff($1,'juez@x.com','juez')`, [evId])).error || 'OK');
ok('orgA_NO_nombra_organizador', (await as('authenticated', orgAId, `select ie_agregar_staff($1,'nadie@x.com','organizador')`, [evId])).error);
ok('orgA_NO_agrega_staff_en_B', (await as('authenticated', orgAId, `select ie_agregar_staff($1,'nadie@x.com','operador')`, [evB])).error);
ok('orgA_NO_degrada_a_otro_organizador', (await as('authenticated', orgAId, `select ie_agregar_staff($1,'orga@x.com','juez')`, [evId])).error || 'FALLA (se degrado a si misma sin ser admin?)');
ok('orgA_ve_su_equipo', JSON.stringify((await as('authenticated', orgAId, `select email, rol from ie_staff_evento($1)`, [evId])).map((x) => x.rol)));
ok('orgA_NO_ve_equipo_de_B', (await as('authenticated', orgAId, `select count(*)::int n from ie_staff_evento($1)`, [evB]))[0].n);
ok('orgA_NO_quita_staff_de_B', (await as('authenticated', orgAId, `select ie_quitar_staff($1,$2)`, [evB, orgBId])).error);
ok('tabla_staff_cerrada', bloq(await as('authenticated', orgAId, `select * from ie_evento_staff`)));
ok('tabla_staff_no_se_escribe', bloq(await as('authenticated', orgAId, `insert into ie_evento_staff(evento_id,user_id,rol) values ($1,$2,'organizador')`, [evB, orgAId])));

// --- Operador y juez de A
ok('operador_ve_solo_A', await n('authenticated', opId, `select count(*)::int n from ie_inscripciones`));
ok('operador_edita_inscripcion_A', (await as('authenticated', opId, `update ie_inscripciones set dorsal='9' where id=$1 returning id`, [idInsA])).length === 1 ? 'OK' : 'FALLA');
ok('operador_checkin_A', Array.isArray(await as('authenticated', opId, `insert into ie_checkins(inscripcion_id,dia,operador) values ($1,'D2','op') returning id`, [idInsA])) ? 'OK' : 'FALLA');
ok('operador_NO_borra', bloq(await as('authenticated', opId, `delete from ie_inscripciones where id=$1 returning id`, [idInsA])));
ok('operador_NO_edita_evento', bloq(await as('authenticated', opId, `update ie_eventos set nombre='x' where id=$1 returning id`, [evId])));
ok('operador_NO_crea_categoria', bloq(await as('authenticated', opId, `insert into ie_categorias (evento_id,modalidad_id,nombre,genero,precio) values ($1,$2,'X','FM',1) returning id`, [evId, moId])));
ok('operador_NO_ve_equipo', (await as('authenticated', opId, `select count(*)::int n from ie_staff_evento($1)`, [evId]))[0].n);
ok('operador_NO_agrega_staff', (await as('authenticated', opId, `select ie_agregar_staff($1,'nadie@x.com','juez')`, [evId])).error);
ok('juez_ve_inscripciones_A', await n('authenticated', juezId, `select count(*)::int n from ie_inscripciones`));
ok('juez_NO_edita', bloq(await as('authenticated', juezId, `update ie_inscripciones set dorsal='7' where id=$1 returning id`, [idInsA])));
ok('juez_NO_checkin', bloq(await as('authenticated', juezId, `insert into ie_checkins(inscripcion_id,dia) values ($1,'D3')`, [idInsA])));
ok('juez_ve_checkins', await n('authenticated', juezId, `select count(*)::int n from ie_checkins`));
ok('juez_NO_borra', bloq(await as('authenticated', juezId, `delete from ie_inscripciones where id=$1 returning id`, [idInsA])));

// --- Organizador A puede borrar inscripciones de SU evento
ok('orgA_borra_inscripcion_de_A', (await as('authenticated', orgAId, `delete from ie_inscripciones where id=$1 returning id`, [idInsA])).length === 1 ? 'OK' : 'FALLA');

// --- Organizador B y gente sin acceso
ok('orgB_ve_solo_B', await n('authenticated', orgBId, `select count(*)::int n from ie_inscripciones`));
ok('orgB_ve_su_evento_despublicado', JSON.stringify((await as('authenticated', orgBId, `select slug from ie_mis_eventos()`)).map((x) => x.slug)));
ok('orgB_edita_su_evento', (await as('authenticated', orgBId, `update ie_eventos set descripcion='b' where id=$1 returning id`, [evB])).length === 1 ? 'OK' : 'FALLA');
ok('nadie_ve_inscripciones', await n('authenticated', nadieId, `select count(*)::int n from ie_inscripciones`));
ok('nadie_mis_eventos', (await as('authenticated', nadieId, `select count(*)::int n from ie_mis_eventos()`))[0].n);
ok('admin_quita_operador', (await as('authenticated', adminId, `select ie_quitar_staff($1,$2)`, [evId, opId])).error || 'OK');
ok('ex_operador_ya_no_ve', await n('authenticated', opId, `select count(*)::int n from ie_inscripciones`));

// --- El publico sigue igual
ok('anon_no_llama_mi_acceso', (await as('anon', '', `select ie_mi_acceso()`)).error ? 'BLOQUEADO' : 'FALLA');
ok('anon_no_llama_agregar_staff', (await as('anon', '', `select ie_agregar_staff($1,'x@x.com','juez')`, [evId])).error ? 'BLOQUEADO' : 'FALLA');
await as('authenticated', adminId, `update ie_eventos set publicado = true where id = $1`, [evB]);
ok('anon_ve_eventos_publicados', (await as('anon', '', `select count(*)::int n from ie_eventos`))[0].n);
ok('anon_lee_inscripciones', JSON.stringify(await as('anon', '', `select * from ie_inscripciones`)).includes('permission denied') ? 'BLOQUEADO' : 'FALLA');
ok('mi_inscripcion_checkin', JSON.stringify((await as('anon', '', `select ie_mi_inscripcion($1) m`, [cod]))[0].m));

console.log(JSON.stringify(res, null, 1));

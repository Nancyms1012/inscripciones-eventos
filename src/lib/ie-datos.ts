// Acceso a datos de la administracion de eventos (Supabase)
import { supabase } from './supabase';
import { CAMPOS_DEFECTO, PAGOS_DEFECTO } from './ie-constantes';
import type { Categoria, Evento, Inscripcion, Modalidad } from './ie-types';

export type Rol = 'admin' | 'organizador' | 'operador' | 'juez';

/** A que tiene acceso la persona con sesion: administradora general o personal de ciertos eventos */
export interface Acceso {
  admin: boolean;
  eventos: { evento_id: string; rol: Exclude<Rol, 'admin'> }[];
  /** true si la base de datos todavia no tiene los permisos por evento (version anterior) */
  legacy?: boolean;
}

export function rolEn(a: Acceso | null, eventoId: string | null): Rol | null {
  if (!a || !eventoId) return null;
  if (a.admin) return 'admin';
  return a.eventos.find((e) => e.evento_id === eventoId)?.rol ?? null;
}
export const puedeOperar = (r: Rol | null): boolean => r === 'admin' || r === 'organizador' || r === 'operador';
export const puedeGestionar = (r: Rol | null): boolean => r === 'admin' || r === 'organizador';

export function etiquetaAcceso(a: Acceso): string {
  if (a.admin) return 'administradora general';
  const roles = a.eventos.map((e) => e.rol);
  if (roles.includes('organizador')) return 'organizador';
  if (roles.includes('operador')) return 'operador';
  return 'juez';
}

export function mensajeError(e: { message?: string; code?: string } | null | undefined): string {
  if (!e) return '';
  if (/USUARIO_NO_ENCONTRADO/.test(e.message || '')) return 'No hay ningún usuario con ese correo. Primero hay que crearlo en Supabase (Authentication > Users).';
  if (/SOLO_ADMIN/.test(e.message || '')) return 'Solo la administradora general puede nombrar o cambiar organizadores.';
  if (/SIN_PERMISO/.test(e.message || '')) return 'No tienes permiso para esto en este evento.';
  if (/ROL_INVALIDO/.test(e.message || '')) return 'Rol no válido.';
  if (/abort|timed? ?out|failed to fetch|networkerror|load failed/i.test(e.message || '')) {
    return 'No hubo respuesta del servidor. Revisa tu conexión e inténtalo de nuevo (si sigue igual, recarga la página).';
  }
  if (e.code === '23505') return 'Ya existe un registro con ese nombre o enlace.';
  if (e.code === '23503') return 'No se puede borrar: tiene inscripciones u otros datos asociados.';
  if (e.code === '42501' || /row-level security|permission denied/i.test(e.message || '')) {
    return 'No tienes permiso para esta accion.';
  }
  if (e.code === '42P01' || /does not exist|schema cache/i.test(e.message || '')) {
    return 'Faltan las tablas en Supabase: ejecuta supabase/ie_schema.sql en el SQL Editor.';
  }
  return e.message || 'Error desconocido';
}

export async function obtenerAcceso(): Promise<Acceso | null> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data, error } = await supabase.rpc('ie_mi_acceso');
  if (error) {
    if (error.code === 'PGRST202') {
      // La base todavia no tiene los permisos por evento: comportamiento anterior (solo administradora)
      const { data: a } = await supabase.from('ie_admins').select('rol').eq('user_id', u.user.id).maybeSingle();
      return a && a.rol === 'admin' ? { admin: true, eventos: [], legacy: true } : null;
    }
    return null;
  }
  const acc = data as Acceso;
  if (!acc.admin && (!acc.eventos || acc.eventos.length === 0)) return null;
  return { admin: !!acc.admin, eventos: acc.eventos || [] };
}

function normalizarEvento(e: Evento): Evento {
  return {
    ...e,
    pagos: {
      efectivo: { ...PAGOS_DEFECTO.efectivo, ...(e.pagos?.efectivo || {}) },
      sinpe: { ...PAGOS_DEFECTO.sinpe, ...(e.pagos?.sinpe || {}) },
      tarjeta: { ...PAGOS_DEFECTO.tarjeta, ...(e.pagos?.tarjeta || {}) },
    },
    campos: { ...CAMPOS_DEFECTO, ...(e.campos || {}) },
    dias: Array.isArray(e.dias) ? e.dias : [],
  };
}

export async function listarEventos(): Promise<{ eventos: Evento[]; error: string }> {
  const { data, error } = await supabase.from('ie_eventos').select('*').order('creado_en', { ascending: false });
  if (error) return { eventos: [], error: mensajeError(error) };
  return { eventos: (data as Evento[]).map(normalizarEvento), error: '' };
}

export async function contarInscritosPorEvento(): Promise<Record<string, number>> {
  const { data } = await supabase.from('ie_inscripciones').select('evento_id');
  const r: Record<string, number> = {};
  (data || []).forEach((x: { evento_id: string }) => { r[x.evento_id] = (r[x.evento_id] || 0) + 1; });
  return r;
}

export async function obtenerEvento(id: string): Promise<{ evento: Evento | null; modalidades: Modalidad[]; categorias: Categoria[]; error: string }> {
  const [e, m, c] = await Promise.all([
    supabase.from('ie_eventos').select('*').eq('id', id).maybeSingle(),
    supabase.from('ie_modalidades').select('*').eq('evento_id', id).order('orden').order('creado_en'),
    supabase.from('ie_categorias').select('*').eq('evento_id', id).order('orden').order('creado_en'),
  ]);
  const err = e.error || m.error || c.error;
  if (err) return { evento: null, modalidades: [], categorias: [], error: mensajeError(err) };
  return {
    evento: e.data ? normalizarEvento(e.data as Evento) : null,
    modalidades: (m.data || []) as Modalidad[],
    categorias: (c.data || []) as Categoria[],
    error: '',
  };
}

export type EventoEditable = Omit<Evento, 'id'> & { id?: string };

export async function guardarEvento(ev: EventoEditable): Promise<{ id: string | null; error: string }> {
  const { id, ...resto } = ev;
  if (id) {
    const { error } = await supabase.from('ie_eventos').update(resto).eq('id', id);
    return { id: error ? null : id, error: mensajeError(error) };
  }
  const { data, error } = await supabase.from('ie_eventos').insert(resto).select('id').single();
  return { id: error ? null : (data as { id: string }).id, error: mensajeError(error) };
}

export async function eliminarEvento(id: string): Promise<string> {
  const { error } = await supabase.from('ie_eventos').delete().eq('id', id);
  return mensajeError(error);
}

export type ModalidadEditable = Omit<Modalidad, 'id'> & { id?: string };

export async function guardarModalidad(m: ModalidadEditable): Promise<{ modalidad: Modalidad | null; error: string }> {
  const { id, ...resto } = m;
  const q = id
    ? supabase.from('ie_modalidades').update(resto).eq('id', id).select('*').single()
    : supabase.from('ie_modalidades').insert(resto).select('*').single();
  const { data, error } = await q;
  return { modalidad: error ? null : (data as Modalidad), error: mensajeError(error) };
}

export async function eliminarModalidad(id: string): Promise<string> {
  const { error } = await supabase.from('ie_modalidades').delete().eq('id', id);
  return mensajeError(error);
}

export type CategoriaEditable = Omit<Categoria, 'id'> & { id?: string };

export async function guardarCategoria(c: CategoriaEditable): Promise<{ categoria: Categoria | null; error: string }> {
  const { id, ...resto } = c;
  const q = id
    ? supabase.from('ie_categorias').update(resto).eq('id', id).select('*').single()
    : supabase.from('ie_categorias').insert(resto).select('*').single();
  const { data, error } = await q;
  return { categoria: error ? null : (data as Categoria), error: mensajeError(error) };
}

export async function eliminarCategoria(id: string): Promise<string> {
  const { error } = await supabase.from('ie_categorias').delete().eq('id', id);
  return mensajeError(error);
}

// ---------------------------------------------------------------------
// Importar categorias pegando una lista (desde Excel, separada por tabulador, ; o coma)
// Columnas: nombre ; genero (F/M/Ambos) ; edad minima ; edad maxima ; precio ; enlace de pago con tarjeta
// ---------------------------------------------------------------------
export interface FilaCategoria {
  nombre: string;
  genero: 'M' | 'F' | 'FM';
  edad_min: number | null;
  edad_max: number | null;
  precio: number;
  link_tarjeta: string;
}

function numeroONulo(v: string): number | null {
  const t = (v || '').replace(/[^\d]/g, '');
  return t === '' ? null : parseInt(t, 10);
}

export function parsearCategorias(texto: string): { filas: FilaCategoria[]; errores: string[] } {
  const filas: FilaCategoria[] = [];
  const errores: string[] = [];
  texto.split(/\r?\n/).forEach((linea, i) => {
    if (!linea.trim()) return;
    const sep = linea.includes('\t') ? '\t' : linea.includes(';') ? ';' : ',';
    const c = linea.split(sep).map((x) => x.trim());
    // Se omite una fila de encabezado
    if (i === 0 && /^nombre|^categor/i.test(c[0]) && !/\d/.test(c.slice(2, 5).join(''))) return;
    if (!c[0]) { errores.push(`Linea ${i + 1}: falta el nombre`); return; }
    const g = (c[1] || 'FM').toLowerCase();
    const genero: 'M' | 'F' | 'FM' =
      /^(f|fem)/.test(g) ? 'F' : /^(m|mas)/.test(g) ? 'M' : 'FM';
    const edad_min = numeroONulo(c[2]);
    const edad_max = numeroONulo(c[3]);
    if (edad_min !== null && edad_max !== null && edad_min > edad_max) {
      errores.push(`Linea ${i + 1}: la edad minima es mayor que la maxima`);
      return;
    }
    filas.push({ nombre: c[0], genero, edad_min, edad_max, precio: numeroONulo(c[4]) ?? 0, link_tarjeta: c[5] || '' });
  });
  return { filas, errores };
}

export async function importarCategorias(eventoId: string, modalidadId: string, filas: FilaCategoria[], ordenInicial: number): Promise<{ categorias: Categoria[]; error: string }> {
  const filasDb = filas.map((f, i) => ({
    evento_id: eventoId, modalidad_id: modalidadId, ...f,
    cupo: null, sufijo_genero: true, orden: ordenInicial + i, activa: true,
  }));
  const { data, error } = await supabase.from('ie_categorias').insert(filasDb).select('*');
  return { categorias: error ? [] : (data as Categoria[]), error: mensajeError(error) };
}

// ---------------------------------------------------------------------
// Inscripciones (personal con sesion)
// ---------------------------------------------------------------------
/** Trae todas las inscripciones de un evento (pagina de a 1000, el limite de Supabase). */
export async function listarInscripciones(eventoId: string): Promise<{ filas: Inscripcion[]; error: string }> {
  const filas: Inscripcion[] = [];
  const TAM = 1000;
  for (let desde = 0; ; desde += TAM) {
    const { data, error } = await supabase
      .from('ie_inscripciones')
      .select('*, ie_checkins(dia)')
      .eq('evento_id', eventoId)
      .order('creado_en', { ascending: false })
      .range(desde, desde + TAM - 1);
    if (error) return { filas: [], error: mensajeError(error) };
    filas.push(...((data || []) as Inscripcion[]));
    if (!data || data.length < TAM) break;
  }
  return { filas, error: '' };
}

/** Actualiza una inscripcion y confirma que la base realmente la modifico (RLS puede ignorar el cambio en silencio). */
export async function actualizarInscripcion(id: string, cambios: Partial<Inscripcion>): Promise<string> {
  const limpio = { ...cambios } as Record<string, unknown>;
  delete limpio.ie_checkins; delete limpio.id; delete limpio.creado_en;
  const { data, error } = await supabase.from('ie_inscripciones').update(limpio).eq('id', id).select('id');
  if (error) return mensajeError(error);
  if (!data || data.length === 0) return 'No tienes permiso para modificar esta inscripción.';
  return '';
}

export async function borrarInscripcion(id: string): Promise<string> {
  const { data, error } = await supabase.from('ie_inscripciones').delete().eq('id', id).select('id');
  if (error) return mensajeError(error);
  if (!data || data.length === 0) return 'No tienes permiso para borrar inscripciones.';
  return '';
}

/** Enlace temporal (5 min) para ver un comprobante guardado en el bucket privado. */
export async function enlaceComprobante(ruta: string): Promise<{ url: string; error: string }> {
  const { data, error } = await supabase.storage.from('ie-comprobantes').createSignedUrl(ruta, 300);
  if (error || !data) return { url: '', error: 'No se pudo abrir el comprobante.' };
  return { url: data.signedUrl, error: '' };
}

// ---------------------------------------------------------------------
// Check-in (admin y operador)
// ---------------------------------------------------------------------

/** Registra el check-in de un dia. Si ya existia (otro dispositivo lo hizo antes) lo reporta sin error. */
export async function registrarCheckin(inscripcionId: string, dia: string, operador: string): Promise<{ yaExistia: boolean; error: string }> {
  const { error } = await supabase.from('ie_checkins').insert({ inscripcion_id: inscripcionId, dia, operador });
  if (error) {
    if (error.code === '23505') return { yaExistia: true, error: '' };
    return { yaExistia: false, error: mensajeError(error) };
  }
  return { yaExistia: false, error: '' };
}

export async function revertirCheckin(inscripcionId: string, dia: string): Promise<string> {
  const { data, error } = await supabase.from('ie_checkins').delete().eq('inscripcion_id', inscripcionId).eq('dia', dia).select('id');
  if (error) return mensajeError(error);
  if (!data || data.length === 0) return 'No se pudo deshacer el check-in (sin permiso o ya no existe).';
  return '';
}

/** Envia o reenvia el correo de confirmacion usando la sesion del personal. Devuelve un mensaje de error o ''. */
export async function reenviarCorreo(codigo: string): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return 'Tu sesión expiró. Vuelve a iniciar sesión.';
  try {
    const r = await fetch('/api/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ codigo, forzar: true }),
    });
    if (r.ok) return '';
    const j = await r.json().catch(() => ({}));
    const { error: e1, detalle } = j as { error?: string; detalle?: string };
    return `${e1 || 'No se pudo enviar el correo.'}${detalle ? ` (${detalle})` : ''}`;
  } catch {
    return 'No se pudo contactar el servidor.';
  }
}


// ---------------------------------------------------------------------
// Eventos propios y equipo de cada evento
// ---------------------------------------------------------------------

/** Eventos que la persona puede ver: todos si es administradora; si no, solo los asignados */
export async function listarEventosMios(): Promise<{ eventos: Evento[]; error: string }> {
  const { data, error } = await supabase.rpc('ie_mis_eventos');
  if (error) {
    if (error.code === 'PGRST202') return listarEventos();
    return { eventos: [], error: mensajeError(error) };
  }
  return { eventos: ((data || []) as Evento[]).map(normalizarEvento), error: '' };
}

export interface MiembroEquipo { user_id: string; email: string; rol: 'organizador' | 'operador' | 'juez' }

export async function listarEquipo(eventoId: string): Promise<{ miembros: MiembroEquipo[]; error: string }> {
  const { data, error } = await supabase.rpc('ie_staff_evento', { p_evento: eventoId });
  if (error) return { miembros: [], error: error.code === 'PGRST202' ? 'Falta actualizar la base de datos (ejecutar supabase/ie_schema.sql).' : mensajeError(error) };
  return { miembros: (data || []) as MiembroEquipo[], error: '' };
}

export async function agregarMiembro(eventoId: string, email: string, rol: string): Promise<string> {
  const { error } = await supabase.rpc('ie_agregar_staff', { p_evento: eventoId, p_email: email.trim(), p_rol: rol });
  return error ? mensajeError(error) : '';
}

export async function quitarMiembro(eventoId: string, userId: string): Promise<string> {
  const { error } = await supabase.rpc('ie_quitar_staff', { p_evento: eventoId, p_user: userId });
  return error ? mensajeError(error) : '';
}

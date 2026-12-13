// Acceso publico (sin sesion): leer evento publicado y enviar una inscripcion
import { supabase } from './supabase';
import { CAMPOS_DEFECTO, PAGOS_DEFECTO } from './ie-constantes';
import type { Categoria, Evento, Modalidad } from './ie-types';

export const TIPOS_IDENTIFICACION = ['Cédula física', 'Cédula jurídica', 'Pasaporte', 'DIMEX / otro'];
export const NACIONALIDADES = ['Nacional', 'Extranjero'];
export const TIPOS_LICENCIA = ['1 Día', 'Anual'];
export const PARENTESCOS = ['Esposo/Esposa', 'Padre/Madre', 'Hijo/Hija', 'Hermano/Hermana', 'Amigo/Amiga', 'Otro'];

export interface EventoPublico {
  evento: Evento;
  modalidades: Modalidad[];
  categorias: Categoria[];
  cupos: { modalidades: Record<string, number>; categorias: Record<string, number> };
}

export async function cargarEventoPublico(slug: string): Promise<{ datos: EventoPublico | null; error: string }> {
  const { data: ev, error } = await supabase.from('ie_eventos').select('*').eq('slug', slug).eq('publicado', true).maybeSingle();
  if (error) return { datos: null, error: 'No se pudo cargar el evento. Intenta de nuevo.' };
  if (!ev) return { datos: null, error: '' };
  const e = ev as Evento;
  const evento: Evento = {
    ...e,
    pagos: {
      efectivo: { ...PAGOS_DEFECTO.efectivo, ...(e.pagos?.efectivo || {}) },
      sinpe: { ...PAGOS_DEFECTO.sinpe, ...(e.pagos?.sinpe || {}) },
      tarjeta: { ...PAGOS_DEFECTO.tarjeta, ...(e.pagos?.tarjeta || {}) },
    },
    campos: { ...CAMPOS_DEFECTO, ...(e.campos || {}) },
    dias: Array.isArray(e.dias) ? e.dias : [],
  };
  const [m, c, cu] = await Promise.all([
    supabase.from('ie_modalidades').select('*').eq('evento_id', evento.id).eq('activa', true).order('orden').order('creado_en'),
    supabase.from('ie_categorias').select('*').eq('evento_id', evento.id).eq('activa', true).order('orden').order('creado_en'),
    supabase.rpc('ie_cupos', { p_evento: evento.id }),
  ]);
  const cupos = (cu.data as EventoPublico['cupos']) || { modalidades: {}, categorias: {} };
  return { datos: { evento, modalidades: (m.data || []) as Modalidad[], categorias: (c.data || []) as Categoria[], cupos }, error: '' };
}

export function edadCompetitiva(fechaNacimiento: string, anioCompetitivo: number): number | null {
  const y = parseInt(fechaNacimiento.slice(0, 4), 10);
  if (!y || fechaNacimiento.length < 10) return null;
  return anioCompetitivo - y;
}

/** Categorias de la modalidad a las que puede entrar la persona (por genero y edad). */
export function categoriasElegibles(cats: Categoria[], modalidadId: string, genero: string, edad: number | null): Categoria[] {
  return cats.filter((c) => {
    if (c.modalidad_id !== modalidadId) return false;
    if (c.genero !== 'FM' && c.genero !== genero) return false;
    if (edad !== null) {
      if (c.edad_min !== null && edad < c.edad_min) return false;
      if (c.edad_max !== null && edad > c.edad_max) return false;
    }
    return true;
  });
}

export function nombreCategoria(c: Categoria, genero: string): string {
  if (!c.sufijo_genero) return c.nombre;
  return `${c.nombre} ${genero === 'F' ? 'Femenino' : 'Masculino'}`;
}

export const MENSAJES_ERROR: Record<string, string> = {
  EVENTO_NO_DISPONIBLE: 'Este evento ya no está disponible.',
  INSCRIPCIONES_CERRADAS: 'Las inscripciones de este evento están cerradas.',
  MODALIDAD_NO_DISPONIBLE: 'Esa modalidad ya no está disponible.',
  MODALIDAD_CERRADA: 'Las inscripciones de esa modalidad están cerradas.',
  CATEGORIA_NO_DISPONIBLE: 'Esa categoría ya no está disponible.',
  METODO_PAGO_INVALIDO: 'Elige una forma de pago válida.',
  METODO_PAGO_NO_DISPONIBLE: 'Esa forma de pago no está disponible para este evento.',
  DATOS_INCOMPLETOS: 'Faltan datos obligatorios.',
  YA_INSCRITO: 'Ya hay una inscripción con esa identificación en esta modalidad o categoría.',
  CUPO_LLENO: 'Se llenó el cupo de esa modalidad o categoría.',
};

export function textoErrorInscripcion(msg: string): string {
  for (const k of Object.keys(MENSAJES_ERROR)) if (msg.includes(k)) return MENSAJES_ERROR[k];
  return 'No se pudo completar la inscripción. Intenta de nuevo.';
}

export interface ResultadoInscripcion { id: string; codigo: string; monto: number; estado_pago: string }

export async function enviarInscripcion(payload: Record<string, unknown>): Promise<{ ok: ResultadoInscripcion | null; error: string }> {
  const { data, error } = await supabase.rpc('ie_inscribir', { p: payload });
  if (error) return { ok: null, error: textoErrorInscripcion(error.message || '') };
  return { ok: data as ResultadoInscripcion, error: '' };
}

/** Sube el comprobante de SINPE (imagen o PDF, max 5 MB). Devuelve la ruta guardada. */
export async function subirComprobante(slug: string, archivo: File): Promise<{ ruta: string; error: string }> {
  const okTipo = /^image\//.test(archivo.type) || archivo.type === 'application/pdf';
  if (!okTipo) return { ruta: '', error: 'El comprobante debe ser una imagen o un PDF.' };
  if (archivo.size > 5 * 1024 * 1024) return { ruta: '', error: 'El comprobante pesa más de 5 MB.' };
  const ext = (archivo.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'bin';
  const ruta = `${slug}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from('ie-comprobantes').upload(ruta, archivo, { contentType: archivo.type, upsert: false });
  if (error) return { ruta: '', error: 'No se pudo subir el comprobante. Intenta de nuevo.' };
  return { ruta, error: '' };
}

export function formatoColones(n: number): string {
  return '₡' + Number(n).toLocaleString('es-CR');
}

export type EstadoCorreo = 'enviando' | 'ok' | 'fallo';

/** Pide al servidor enviar el correo de confirmacion. Nunca lanza: si falla, la inscripcion igual quedo hecha. */
export async function pedirCorreoConfirmacion(codigo: string): Promise<EstadoCorreo> {
  try {
    const r = await fetch('/api/email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ codigo }) });
    return r.ok ? 'ok' : 'fallo';
  } catch {
    return 'fallo';
  }
}

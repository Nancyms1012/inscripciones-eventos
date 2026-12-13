import type { CamposConfig, PagosConfig } from './ie-types';

export const TIPOS_EVENTO = [
  'Ciclismo de montaña',
  'Ciclismo de ruta',
  'Atletismo',
  'Triatlón',
  'Natación',
  'Otro',
] as const;

export const PAGOS_DEFECTO: PagosConfig = {
  efectivo: { activo: true, instrucciones: '' },
  sinpe: { activo: false, numero: '', nombre: '', instrucciones: '' },
  tarjeta: { activo: false, proveedor: 'Tilopay', instrucciones: '', auto_confirmar: false },
};

export const CAMPOS_DEFECTO: CamposConfig = {
  pide_equipo: true,
  pide_ubicacion: true,
  pide_licencia: false,
  pide_beneficiario: true,
  pide_factura: true,
  pide_talla: false,
  tallas: ['XS', 'S', 'M', 'L', 'XL', '2XL'],
  lista_publica: 'todos',
};

// Sugerencias iniciales segun el tipo de evento (se pueden cambiar despues)
const POR_TIPO: Record<string, Partial<CamposConfig>> = {
  'Ciclismo de montaña': { pide_licencia: true, pide_beneficiario: true, pide_talla: false },
  'Ciclismo de ruta': { pide_licencia: true, pide_beneficiario: true, pide_talla: false },
  'Atletismo': { pide_licencia: false, pide_beneficiario: false, pide_talla: true },
  'Triatlón': { pide_licencia: true, pide_beneficiario: true, pide_talla: true },
  'Natación': { pide_licencia: false, pide_beneficiario: false, pide_talla: false },
};

export function camposParaTipo(tipo: string): CamposConfig {
  return { ...CAMPOS_DEFECTO, ...(POR_TIPO[tipo] || {}) };
}

export function slugify(texto: string): string {
  return texto
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const GENEROS: { valor: 'M' | 'F' | 'FM'; etiqueta: string }[] = [
  { valor: 'FM', etiqueta: 'Ambos' },
  { valor: 'F', etiqueta: 'Femenino' },
  { valor: 'M', etiqueta: 'Masculino' },
];

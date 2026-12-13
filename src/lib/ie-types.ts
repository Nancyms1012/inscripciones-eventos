// Tipos de la configuracion de eventos (tablas ie_*)

export interface PagoEfectivo { activo: boolean; instrucciones: string }
export interface PagoSinpe { activo: boolean; numero: string; nombre: string; instrucciones: string }
export interface PagoTarjeta { activo: boolean; proveedor: string; instrucciones: string; auto_confirmar: boolean }
export interface PagosConfig { efectivo: PagoEfectivo; sinpe: PagoSinpe; tarjeta: PagoTarjeta }

export interface CamposConfig {
  pide_equipo: boolean;
  pide_ubicacion: boolean;     // provincia y canton de Costa Rica
  pide_licencia: boolean;      // tipo de licencia y UCI ID (ciclismo)
  pide_beneficiario: boolean;  // beneficiario / contacto de emergencia
  pide_factura: boolean;       // datos para factura electronica
  pide_talla: boolean;         // talla de camiseta
  tallas: string[];
  lista_publica: 'todos' | 'no';
}

export interface DiaEvento { clave: string; nombre: string }

export interface Evento {
  id: string;
  slug: string;
  nombre: string;
  tipo_evento: string;
  descripcion: string;
  lugar: string;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  anio_competitivo: number;
  logo_url: string;
  publicado: boolean;
  abierto: boolean;
  cierre_at: string | null;
  pagos: PagosConfig;
  campos: CamposConfig;
  terminos: string;
  dias: DiaEvento[];
}

export interface Modalidad {
  id: string;
  evento_id: string;
  nombre: string;
  descripcion: string;
  orden: number;
  activa: boolean;
  abierta: boolean;
  cierre_at: string | null;
  cupo: number | null;
  dias: string[];
  una_por_persona: boolean;
  es_menores: boolean;
}

export type GeneroCategoria = 'M' | 'F' | 'FM';

export interface Categoria {
  id: string;
  evento_id: string;
  modalidad_id: string;
  nombre: string;
  genero: GeneroCategoria;
  edad_min: number | null;
  edad_max: number | null;
  precio: number;
  link_tarjeta: string;
  cupo: number | null;
  sufijo_genero: boolean;
  orden: number;
  activa: boolean;
}

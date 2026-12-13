// Exportar inscritos a CSV para Excel: separador ";" y BOM UTF-8 (tildes correctas)
import type { Inscripcion } from './ie-types';

function celda(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  // Evita que Excel interprete texto como formula
  const seguro = /^[=+\-@]/.test(s) ? "'" + s : s;
  return /[";\n\r]/.test(seguro) ? '"' + seguro.replace(/"/g, '""') + '"' : seguro;
}

export function inscripcionesACsv(filas: Inscripcion[]): string {
  const cab = ['Código', 'Fecha de inscripción', 'Modalidad', 'Categoría', 'Dorsal', 'Nombre', 'Primer apellido', 'Segundo apellido',
    'Nacionalidad', 'Tipo de identificación', 'Identificación', 'Fecha de nacimiento', 'Género', 'Correo', 'Celular',
    'Provincia', 'Cantón', 'Equipo', 'Tipo de licencia', 'UCI ID', 'Talla', 'Contacto de emergencia', 'Cédula del contacto', 'Teléfono del contacto', 'Parentesco',
    'Forma de pago', 'Monto', 'Estado del pago', 'Requiere factura', 'Nombre factura', 'Cédula factura', 'Correo factura', 'Check-in'];
  const lineas = [cab.map(celda).join(';')];
  for (const i of filas) {
    lineas.push([
      i.codigo_inscripcion, new Date(i.creado_en).toLocaleString('es-CR'), i.modalidad, i.categoria, i.dorsal, i.nombre, i.primer_apellido, i.segundo_apellido,
      i.nacionalidad, i.tipo_identificacion, i.numero_identificacion, i.fecha_nacimiento || '', i.genero === 'F' ? 'Femenino' : i.genero === 'M' ? 'Masculino' : '', i.email, i.celular,
      i.provincia, i.canton, i.equipo, i.tipo_licencia, i.uci_id, i.talla_camiseta, i.beneficiario_nombre, i.beneficiario_cedula, i.beneficiario_telefono, i.beneficiario_parentesco,
      i.metodo_pago, i.monto, i.estado_pago === 'confirmado' ? 'Confirmado' : 'Pendiente', i.requiere_factura ? 'Sí' : 'No', i.factura_nombre, i.factura_cedula, i.factura_email,
      (i.ie_checkins || []).map((c) => c.dia).join(' / '),
    ].map(celda).join(';'));
  }
  return '\uFEFF' + lineas.join('\r\n');
}

export function descargarCsv(nombre: string, contenido: string) {
  const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

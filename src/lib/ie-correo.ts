// Contenido del correo de confirmacion (solo servidor)

export interface DatosCorreo {
  email: string; nombre: string; primer_apellido: string; codigo: string; evento: string; lugar: string;
  modalidad: string; categoria: string; monto: number; metodo_pago: 'Tarjeta' | 'Sinpe' | 'Efectivo';
  fecha_inicio: string | null; fecha_fin: string | null; estado_pago: 'pendiente' | 'confirmado'; slug: string; lista_publica: string;
  email_enviado: boolean;
  pagos: { efectivo?: { instrucciones?: string }; sinpe?: { numero?: string; nombre?: string; instrucciones?: string }; tarjeta?: { instrucciones?: string } };
}

export function esc(s: unknown): string {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fechas(ini: string | null, fin: string | null): string {
  if (!ini) return '';
  const f = (s: string) => new Date(s + 'T12:00:00Z').toLocaleDateString('es-CR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return fin && fin !== ini ? `${f(ini)} al ${f(fin)}` : f(ini);
}

const colones = (n: number) => '₡' + Number(n).toLocaleString('es-CR');

/** Nombre visible del remitente sin caracteres que rompan el encabezado "From". */
export function nombreRemitente(evento: string): string {
  return evento.replace(/[<>"@,;:\\\r\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Inscripciones';
}

export function construirCorreo(d: DatosCorreo, origen: string): { asunto: string; html: string } {
  const urlMi = `${origen}/mi-inscripcion?codigo=${encodeURIComponent(d.codigo)}`;
  const urlLista = d.lista_publica !== 'no' ? `${origen}/e/${encodeURIComponent(d.slug)}/inscritos` : '';
  const qr = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(d.codigo)}`;
  const confirmado = d.estado_pago === 'confirmado';

  let pago = '';
  if (confirmado) {
    pago = '<p style="margin:0;color:#166534"><strong>Tu pago está confirmado.</strong></p>';
  } else if (d.metodo_pago === 'Sinpe') {
    const s = d.pagos.sinpe || {};
    pago = `<p style="margin:0;color:#92400e"><strong>Pago pendiente de confirmar.</strong> Recibimos tu comprobante de SINPE; la organización lo revisará.</p>
      <p style="margin:6px 0 0;color:#4a5568">SINPE Móvil: <strong>${esc(s.numero)}</strong>${s.nombre ? ` a nombre de ${esc(s.nombre)}` : ''}. ${esc(s.instrucciones)}</p>`;
  } else if (d.metodo_pago === 'Efectivo') {
    pago = `<p style="margin:0;color:#92400e"><strong>Pago pendiente.</strong> ${esc(d.pagos.efectivo?.instrucciones || 'Pagas en efectivo según indique la organización.')}</p>`;
  } else {
    pago = `<p style="margin:0;color:#92400e"><strong>Pago pendiente de confirmar.</strong> ${esc(d.pagos.tarjeta?.instrucciones || 'Si ya pagaste con tarjeta, la organización lo confirmará pronto.')}</p>`;
  }

  const boton = (url: string, texto: string, color: string) =>
    `<a href="${esc(url)}" target="_blank" style="display:inline-block;background:${color};color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:bold;font-size:14px">${esc(texto)}</a>`;

  const html = `
  <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#f8fafc;padding:20px">
    <div style="background:#0f172a;padding:20px;border-radius:12px 12px 0 0;text-align:center">
      <h1 style="color:#ffffff;margin:0;font-size:22px">${esc(d.evento)}</h1>
      <p style="color:#93c5fd;margin:4px 0 0;font-size:14px">${esc([fechas(d.fecha_inicio, d.fecha_fin), d.lugar].filter(Boolean).join(' · '))}</p>
    </div>
    <div style="background:#ffffff;padding:28px;border-radius:0 0 12px 12px;border:1px solid #e2e8f0">
      <h2 style="color:#0f172a;margin-top:0">¡Inscripción registrada!</h2>
      <p style="color:#4a5568">Hola <strong>${esc(d.nombre)} ${esc(d.primer_apellido)}</strong>, estos son los datos de tu inscripción:</p>
      <div style="background:#f1f5f9;padding:16px;border-radius:8px;margin:18px 0">
        <p style="margin:4px 0;color:#4a5568"><strong>Código:</strong> <span style="font-family:monospace;font-size:18px;color:#1d4ed8">${esc(d.codigo)}</span></p>
        <p style="margin:4px 0;color:#4a5568"><strong>Modalidad:</strong> ${esc(d.modalidad)}</p>
        <p style="margin:4px 0;color:#4a5568"><strong>Categoría:</strong> ${esc(d.categoria)}</p>
        <p style="margin:4px 0;color:#4a5568"><strong>Monto:</strong> ${esc(colones(d.monto))}</p>
      </div>
      <div style="background:#fffbeb;border:1px solid #fde68a;padding:12px;border-radius:8px;margin:18px 0">${pago}</div>
      <div style="text-align:center;margin:24px 0">
        <p style="color:#4a5568;font-weight:bold">Tu código QR para el check-in:</p>
        <img src="${esc(qr)}" alt="Código QR ${esc(d.codigo)}" width="200" height="200" style="border-radius:8px" />
        <p style="color:#64748b;font-size:13px">Preséntalo el día del evento. Si no ves la imagen, dicta tu código: <strong>${esc(d.codigo)}</strong></p>
        <div style="margin-top:14px">${boton(urlMi, 'Ver mi inscripción', '#0f172a')}</div>
      </div>
      ${urlLista ? `<div style="text-align:center;padding-top:14px;border-top:1px dashed #e2e8f0"><p style="color:#4a5568;font-size:14px">Puedes ver quiénes se han inscrito:</p>${boton(urlLista, 'Ver lista de inscritos', '#1d4ed8')}</div>` : ''}
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:22px 0" />
      <p style="color:#94a3b8;font-size:12px;text-align:center">Este es un correo automático, por favor no respondas.</p>
    </div>
  </div>`;
  return { asunto: `Inscripción registrada · ${d.evento} · ${d.codigo}`, html };
}

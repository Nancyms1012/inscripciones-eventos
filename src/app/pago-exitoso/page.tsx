'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Confirmacion } from '@/components/FormularioEvento';
import { cargarEventoPublico, enviarInscripcion, pedirCorreoConfirmacion, type EstadoCorreo, type EventoPublico, type ResultadoInscripcion } from '@/lib/ie-publico';

// Retorno desde el enlace de pago con tarjeta (solo eventos con confirmacion automatica).
// El proveedor debe redirigir aqui al terminar el pago.
export default function PagoExitoso() {
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'sin-datos' | 'error'>('cargando');
  const [msg, setMsg] = useState('');
  const [res, setRes] = useState<{ ev: EventoPublico['evento']; r: ResultadoInscripcion } | null>(null);
  const corrio = useRef(false);
  const [correo, setCorreo] = useState<EstadoCorreo>('enviando');

  useEffect(() => {
    if (corrio.current) return;
    corrio.current = true;
    (async () => {
      const raw = sessionStorage.getItem('ie_pendiente');
      if (!raw) { setEstado('sin-datos'); return; }
      try {
        const { slug, payload } = JSON.parse(raw) as { slug: string; payload: Record<string, unknown> };
        const { datos } = await cargarEventoPublico(slug);
        if (!datos) { setEstado('error'); setMsg('No se encontró el evento.'); return; }
        const r = await enviarInscripcion({ ...payload, pago_retorno: 'ok' });
        if (r.error || !r.ok) { setEstado('error'); setMsg(r.error); return; }
        sessionStorage.removeItem('ie_pendiente');
        setRes({ ev: datos.evento, r: r.ok });
        pedirCorreoConfirmacion(r.ok.codigo).then(setCorreo);
        setEstado('listo');
      } catch {
        setEstado('error'); setMsg('No se pudo completar la inscripción.');
      }
    })();
  }, []);

  if (estado === 'listo' && res) return <Confirmacion ev={res.ev} r={res.r} metodo="Tarjeta" link="" correo={correo} />;
  return (
    <main className="mx-auto max-w-xl px-4 py-12">
      {estado === 'cargando' && <p className="text-slate-600">Confirmando tu inscripción...</p>}
      {estado === 'sin-datos' && (
        <>
          <h1 className="text-xl font-bold text-slate-900">No encontramos una inscripción en curso</h1>
          <p className="mt-2 text-slate-600">Si ya pagaste y no recibiste tu código, contacta a la organización del evento.</p>
        </>
      )}
      {estado === 'error' && <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-red-800">{msg}</p>}
      {estado !== 'cargando' && <Link href="/" className="mt-4 inline-block text-sm font-semibold text-blue-700 underline">Ir al inicio</Link>}
    </main>
  );
}

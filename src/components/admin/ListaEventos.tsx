'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { contarInscritosPorEvento, listarEventosMios, puedeGestionar, puedeOperar, rolEn, type Acceso } from '@/lib/ie-datos';
import type { Evento } from '@/lib/ie-types';
import { Aviso, btnPrimario, btnSecundario } from './ui';

function rangoFechas(e: Evento): string {
  if (!e.fecha_inicio) return 'Sin fecha';
  const f = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString('es-CR', { day: 'numeric', month: 'short', year: 'numeric' });
  return e.fecha_fin && e.fecha_fin !== e.fecha_inicio ? `${f(e.fecha_inicio)} – ${f(e.fecha_fin)}` : f(e.fecha_inicio);
}

export default function ListaEventos({ acceso }: { acceso: Acceso }) {
  const [eventos, setEventos] = useState<Evento[] | null>(null);
  const [conteo, setConteo] = useState<Record<string, number>>({});
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      const r = await listarEventosMios();
      setError(r.error);
      setEventos(r.eventos);
      if (!r.error) setConteo(await contarInscritosPorEvento());
    })();
  }, []);

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">{acceso.admin ? 'Eventos' : 'Mis eventos'}</h1>
        {acceso.admin && <Link href="/admin/evento" className={btnPrimario}>+ Nuevo evento</Link>}
      </div>
      {error && <div className="mt-4"><Aviso tipo="error">{error}</Aviso></div>}
      {eventos === null && !error && <p className="mt-6 text-sm text-slate-500">Cargando...</p>}
      {eventos && eventos.length === 0 && !error && (
        <p className="mt-6 text-sm text-slate-600">{acceso.admin ? 'Todavía no hay eventos. Crea el primero con el botón "Nuevo evento".' : 'Todavía no tienes eventos asignados.'}</p>
      )}
      <ul className="mt-4 space-y-3">
        {(eventos || []).map((e) => (
          <li key={e.id}>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/admin/inscritos?id=${e.id}`} className="text-lg font-semibold text-slate-900 hover:text-blue-700">{e.nombre}</Link>
                <span className="flex gap-2 text-xs">
                  <span className={`rounded-full px-2 py-1 font-semibold ${e.publicado ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-600'}`}>
                    {e.publicado ? 'Publicado' : 'Borrador'}
                  </span>
                  {(() => {
                    const porFecha = e.abierto && !!e.cierre_at && new Date(e.cierre_at).getTime() <= Date.now();
                    const abierto = e.abierto && !porFecha;
                    return (
                      <span className={`rounded-full px-2 py-1 font-semibold ${abierto ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'}`}>
                        {abierto ? 'Inscripciones abiertas' : porFecha ? 'Cerrado por la fecha de cierre' : 'Cerrado'}
                      </span>
                    );
                  })()}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-600">
                {e.tipo_evento} · {rangoFechas(e)}{e.lugar ? ` · ${e.lugar}` : ''} · {conteo[e.id] || 0} inscritos
              </p>
              <p className="mt-1 text-xs text-slate-400">/e/{e.slug}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href={`/admin/inscritos?id=${e.id}`} className={btnPrimario}>Ver inscritos ({conteo[e.id] || 0})</Link>
                {puedeOperar(rolEn(acceso, e.id)) && <Link href={`/admin/checkin?id=${e.id}`} className={btnSecundario}>Check-in</Link>}
                {puedeGestionar(rolEn(acceso, e.id)) && <Link href={`/admin/evento?id=${e.id}`} className={btnSecundario}>Configurar</Link>}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

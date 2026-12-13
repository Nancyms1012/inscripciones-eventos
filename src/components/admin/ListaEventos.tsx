'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { contarInscritosPorEvento, listarEventos } from '@/lib/ie-datos';
import type { Evento } from '@/lib/ie-types';
import { Aviso, btnPrimario } from './ui';

function rangoFechas(e: Evento): string {
  if (!e.fecha_inicio) return 'Sin fecha';
  const f = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString('es-CR', { day: 'numeric', month: 'short', year: 'numeric' });
  return e.fecha_fin && e.fecha_fin !== e.fecha_inicio ? `${f(e.fecha_inicio)} – ${f(e.fecha_fin)}` : f(e.fecha_inicio);
}

export default function ListaEventos() {
  const [eventos, setEventos] = useState<Evento[] | null>(null);
  const [conteo, setConteo] = useState<Record<string, number>>({});
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      const r = await listarEventos();
      setError(r.error);
      setEventos(r.eventos);
      if (!r.error) setConteo(await contarInscritosPorEvento());
    })();
  }, []);

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Eventos</h1>
        <Link href="/admin/evento" className={btnPrimario}>+ Nuevo evento</Link>
      </div>
      {error && <div className="mt-4"><Aviso tipo="error">{error}</Aviso></div>}
      {eventos === null && !error && <p className="mt-6 text-sm text-slate-500">Cargando...</p>}
      {eventos && eventos.length === 0 && !error && (
        <p className="mt-6 text-sm text-slate-600">Todavía no hay eventos. Crea el primero con el botón &ldquo;Nuevo evento&rdquo;.</p>
      )}
      <ul className="mt-4 space-y-3">
        {(eventos || []).map((e) => (
          <li key={e.id}>
            <Link href={`/admin/evento?id=${e.id}`} className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-blue-400">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-lg font-semibold text-slate-900">{e.nombre}</span>
                <span className="flex gap-2 text-xs">
                  <span className={`rounded-full px-2 py-1 font-semibold ${e.publicado ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-600'}`}>
                    {e.publicado ? 'Publicado' : 'Borrador'}
                  </span>
                  <span className={`rounded-full px-2 py-1 font-semibold ${e.abierto ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'}`}>
                    {e.abierto ? 'Inscripciones abiertas' : 'Cerrado'}
                  </span>
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-600">
                {e.tipo_evento} · {rangoFechas(e)}{e.lugar ? ` · ${e.lugar}` : ''} · {conteo[e.id] || 0} inscritos
              </p>
              <p className="mt-1 text-xs text-slate-400">/e/{e.slug}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

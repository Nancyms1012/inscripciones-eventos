'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import type { Evento } from '@/lib/ie-types';

function fechas(e: Evento): string {
  if (!e.fecha_inicio) return '';
  const f = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString('es-CR', { day: 'numeric', month: 'long', year: 'numeric' });
  return e.fecha_fin && e.fecha_fin !== e.fecha_inicio ? `${f(e.fecha_inicio)} al ${f(e.fecha_fin)}` : f(e.fecha_inicio);
}

export default function Inicio() {
  const [eventos, setEventos] = useState<Evento[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    (async () => {
      const { data, error: err } = await supabase
        .from('ie_eventos')
        .select('id, slug, nombre, tipo_evento, descripcion, lugar, fecha_inicio, fecha_fin, logo_url, abierto, cierre_at')
        .eq('publicado', true)
        .order('fecha_inicio', { ascending: true });
      if (err) setError(true);
      setEventos((data || []) as unknown as Evento[]);
    })();
  }, []);

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-bold text-slate-900">Inscripciones a eventos</h1>
      <p className="mt-2 text-slate-600">Elige el evento al que quieres inscribirte.</p>

      {eventos === null && <p className="mt-8 text-sm text-slate-500">Cargando eventos...</p>}
      {error && <p className="mt-8 text-sm text-red-700">No se pudieron cargar los eventos. Intenta de nuevo más tarde.</p>}
      {eventos && eventos.length === 0 && !error && <p className="mt-8 text-slate-600">No hay eventos con inscripciones disponibles por ahora.</p>}

      <ul className="mt-6 space-y-4">
        {(eventos || []).map((e) => {
          const cerrado = !e.abierto || (e.cierre_at && new Date(e.cierre_at).getTime() <= Date.now());
          return (
            <li key={e.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start gap-4">
                {e.logo_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={e.logo_url} alt="" className="h-16 w-16 rounded-lg object-contain" />
                )}
                <div className="flex-1">
                  <h2 className="text-xl font-semibold text-slate-900">{e.nombre}</h2>
                  <p className="text-sm text-slate-600">{[e.tipo_evento, fechas(e), e.lugar].filter(Boolean).join(' · ')}</p>
                  {e.descripcion && <p className="mt-2 text-sm text-slate-700">{e.descripcion}</p>}
                  <div className="mt-3">
                    {cerrado ? (
                      <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">Inscripciones cerradas</span>
                    ) : (
                      <Link href={`/e/${e.slug}`} className="inline-flex rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
                        Inscribirme
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
        ¿Ya te inscribiste?{' '}
        <Link href="/mi-inscripcion" className="font-semibold text-blue-700 underline">Consulta tu inscripción y tu código QR</Link>
        {' '}con tu código o con tu cédula.
      </div>

      <footer className="mt-12 border-t border-slate-200 pt-4 text-xs text-slate-400">
        <Link href="/admin" className="hover:underline">Administración</Link>
      </footer>
    </main>
  );
}

'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { inputCls } from '@/components/admin/ui';

interface Fila { nombre: string; primer_apellido: string; modalidad: string; categoria: string; equipo: string }
function normalizar(s: string) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }

export default function ListaPublica({ slug }: { slug: string }) {
  const [estado, setEstado] = useState<'cargando' | 'no' | 'oculta' | 'error' | 'listo'>('cargando');
  const [nombreEvento, setNombreEvento] = useState('');
  const [filas, setFilas] = useState<Fila[]>([]);
  const [q, setQ] = useState('');

  useEffect(() => {
    (async () => {
      const { data: ev, error } = await supabase.from('ie_eventos').select('id, nombre, campos').eq('slug', slug).eq('publicado', true).maybeSingle();
      if (error) { setEstado('error'); return; }
      if (!ev) { setEstado('no'); return; }
      setNombreEvento(ev.nombre as string);
      if ((ev.campos as { lista_publica?: string } | null)?.lista_publica === 'no') { setEstado('oculta'); return; }
      const { data, error: e2 } = await supabase.rpc('ie_lista_publica', { p_evento: ev.id });
      if (e2) { setEstado('error'); return; }
      setFilas((data || []) as Fila[]); setEstado('listo');
    })();
  }, [slug]);

  const grupos = useMemo(() => {
    const nq = normalizar(q.trim());
    const g = new Map<string, Fila[]>();
    filas.filter((f) => !nq || normalizar(`${f.nombre} ${f.primer_apellido} ${f.equipo}`).includes(nq)).forEach((f) => {
      const k = `${f.modalidad} · ${f.categoria}`;
      g.set(k, [...(g.get(k) || []), f]);
    });
    return Array.from(g.entries());
  }, [filas, q]);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <Link href={`/e/${slug}`} className="text-sm text-blue-700 underline">← Volver al evento</Link>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Inscritos{nombreEvento ? ` · ${nombreEvento}` : ''}</h1>
      {estado === 'cargando' && <p className="mt-4 text-sm text-slate-500">Cargando...</p>}
      {estado === 'no' && <p className="mt-4 text-slate-600">No encontramos ese evento.</p>}
      {estado === 'oculta' && <p className="mt-4 text-slate-600">La organización no publica la lista de inscritos de este evento.</p>}
      {estado === 'error' && <p className="mt-4 text-red-700">No se pudo cargar la lista. Intenta de nuevo.</p>}
      {estado === 'listo' && (
        <>
          <p className="mt-1 text-sm text-slate-600">{filas.length} persona(s) inscrita(s). Solo se muestran nombre, categoría y equipo.</p>
          <input className={`${inputCls} mt-4`} placeholder="Buscar por nombre o equipo..." value={q} onChange={(e) => setQ(e.target.value)} />
          {grupos.length === 0 && <p className="mt-6 text-center text-slate-500">No hay resultados.</p>}
          <div className="mt-4 space-y-4">
            {grupos.map(([k, personas]) => (
              <section key={k} className="rounded-2xl border border-slate-200 bg-white p-4">
                <h2 className="text-sm font-bold text-slate-900">{k} <span className="font-normal text-slate-500">({personas.length})</span></h2>
                <ul className="mt-2 divide-y divide-slate-100 text-sm">
                  {personas.map((p, i) => (
                    <li key={i} className="flex justify-between gap-3 py-1.5"><span>{p.nombre} {p.primer_apellido}</span><span className="text-slate-500">{p.equipo}</span></li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </main>
  );
}

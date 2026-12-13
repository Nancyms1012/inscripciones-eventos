'use client';

import { useMemo, useState } from 'react';
import MapaProvincias from '@/components/MapaProvincias';
import { CANTONES_POR_PROVINCIA } from '@/lib/cantones';
import type { Inscripcion } from '@/lib/ie-types';
import { inputCls } from './ui';

export default function CantonesInscritos({ filas }: { filas: Inscripcion[] }) {
  const [provincia, setProvincia] = useState('');
  const conteoProvincia = useMemo(() => {
    const c: Record<string, number> = {};
    filas.forEach((i) => { if (i.provincia) c[i.provincia] = (c[i.provincia] || 0) + 1; });
    return c;
  }, [filas]);
  const enProvincia = useMemo(() => filas.filter((i) => i.provincia && (!provincia || i.provincia === provincia)), [filas, provincia]);
  const cantones = useMemo(() => {
    const c: Record<string, number> = {};
    enProvincia.forEach((i) => { const k = i.canton || 'Sin cantón'; c[k] = (c[k] || 0) + 1; });
    return Object.entries(c).map(([canton, cantidad]) => ({ canton, cantidad })).sort((a, b) => b.cantidad - a.cantidad);
  }, [enProvincia]);
  const max = cantones[0]?.cantidad || 0;
  const sinUbicacion = filas.length - filas.filter((i) => i.provincia).length;

  return (
    <div className="mt-4 space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-bold text-slate-900">Mapa por provincia</h3>
        <p className="text-xs text-slate-500">Haz clic en una provincia para ver sus cantones.{sinUbicacion > 0 ? ` ${sinUbicacion} inscrito(s) sin provincia (extranjeros o evento sin ubicación).` : ''}</p>
        <div className="mx-auto mt-3 max-w-2xl">
          <MapaProvincias conteo={conteoProvincia} provinciaActiva={provincia} onSelectProvincia={setProvincia} />
        </div>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center gap-2">
          <select className={`${inputCls} max-w-xs`} value={provincia} onChange={(e) => setProvincia(e.target.value)}>
            <option value="">Todas las provincias</option>
            {Object.keys(CANTONES_POR_PROVINCIA).map((p) => <option key={p}>{p}</option>)}
          </select>
          {provincia && <button onClick={() => setProvincia('')} className="text-xs text-blue-700 underline">Ver todas</button>}
        </div>
        <p className="mt-3 text-sm text-slate-500">{enProvincia.length} inscrito(s){provincia ? ` en ${provincia}` : ''} · {cantones.length} cantón(es)</p>
        {cantones.length === 0 ? <p className="py-6 text-center text-slate-400">No hay datos para mostrar.</p> : (
          <div className="mt-3 space-y-2">
            {cantones.map(({ canton, cantidad }) => (
              <div key={canton} className="flex items-center gap-3">
                <div className="w-40 shrink-0 truncate text-right text-sm text-slate-700" title={canton}>{canton}</div>
                <div className="h-6 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div className="flex h-6 items-center justify-end rounded-full bg-blue-600 px-2" style={{ width: `${Math.max(Math.round((cantidad / max) * 100), 6)}%` }}>
                    <span className="text-xs font-bold text-white">{cantidad}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

'use client';

import { useMemo } from 'react';
import { formatoColones } from '@/lib/ie-publico';
import type { Categoria, Evento, Inscripcion, Modalidad } from '@/lib/ie-types';

interface Fila { clave: string; modalidad: string; categoria: string; cupo: number | null; n: number; conf: number; pend: number; montoConf: number; montoPend: number }

function contar(filas: Inscripcion[], fn: (i: Inscripcion) => string): [string, number][] {
  const m = new Map<string, number>();
  filas.forEach((i) => { const k = fn(i) || 'Sin dato'; m.set(k, (m.get(k) || 0) + 1); });
  return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
}

export default function ResumenInscritos({ evento, modalidades, categorias, filas }: { evento: Evento; modalidades: Modalidad[]; categorias: Categoria[]; filas: Inscripcion[] }) {
  const tabla = useMemo(() => {
    const r = new Map<string, Fila>();
    // Categorias configuradas (aunque no tengan inscritos)
    modalidades.forEach((m) => categorias.filter((c) => c.modalidad_id === m.id).forEach((c) => {
      r.set(c.id, { clave: c.id, modalidad: m.nombre, categoria: c.nombre, cupo: c.cupo, n: 0, conf: 0, pend: 0, montoConf: 0, montoPend: 0 });
    }));
    filas.forEach((i) => {
      const clave = i.categoria_id || `${i.modalidad}|${i.categoria}`;
      if (!r.has(clave)) r.set(clave, { clave, modalidad: i.modalidad, categoria: i.categoria, cupo: null, n: 0, conf: 0, pend: 0, montoConf: 0, montoPend: 0 });
      const x = r.get(clave)!;
      x.n++;
      if (i.estado_pago === 'confirmado') { x.conf++; x.montoConf += Number(i.monto); } else { x.pend++; x.montoPend += Number(i.monto); }
    });
    return Array.from(r.values());
  }, [modalidades, categorias, filas]);

  const tot = tabla.reduce((t, x) => ({ n: t.n + x.n, conf: t.conf + x.conf, pend: t.pend + x.pend, mc: t.mc + x.montoConf, mp: t.mp + x.montoPend }), { n: 0, conf: 0, pend: 0, mc: 0, mp: 0 });
  const porMetodo = contar(filas, (i) => (i.metodo_pago === 'Sinpe' ? 'SINPE' : i.metodo_pago));
  const porGenero = contar(filas, (i) => (i.genero === 'F' ? 'Femenino' : i.genero === 'M' ? 'Masculino' : ''));
  const porTalla = evento.campos.pide_talla ? contar(filas, (i) => i.talla_camiseta) : [];
  const porFecha = useMemo(() => {
    const m = new Map<string, number>();
    filas.forEach((i) => { const d = i.creado_en.slice(0, 10); m.set(d, (m.get(d) || 0) + 1); });
    return Array.from(m.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 14);
  }, [filas]);

  return (
    <div className="mt-4 space-y-6">
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
            <tr><th className="px-3 py-2">Modalidad</th><th className="px-3 py-2">Categoría</th><th className="px-3 py-2 text-right">Inscritos</th><th className="px-3 py-2 text-right">Cupo</th>
              <th className="px-3 py-2 text-right">Confirmados</th><th className="px-3 py-2 text-right">Pendientes</th><th className="px-3 py-2 text-right">Cobrado</th><th className="px-3 py-2 text-right">Por cobrar</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tabla.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-slate-500">Todavía no hay categorías.</td></tr>}
            {tabla.map((x) => (
              <tr key={x.clave}>
                <td className="px-3 py-2">{x.modalidad}</td><td className="px-3 py-2">{x.categoria}</td>
                <td className="px-3 py-2 text-right font-semibold">{x.n}</td><td className="px-3 py-2 text-right text-slate-500">{x.cupo ?? '—'}</td>
                <td className="px-3 py-2 text-right text-green-700">{x.conf}</td><td className="px-3 py-2 text-right text-amber-700">{x.pend}</td>
                <td className="px-3 py-2 text-right">{formatoColones(x.montoConf)}</td><td className="px-3 py-2 text-right">{formatoColones(x.montoPend)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-slate-50 font-bold">
            <tr><td className="px-3 py-2" colSpan={2}>Total</td><td className="px-3 py-2 text-right">{tot.n}</td><td />
              <td className="px-3 py-2 text-right text-green-700">{tot.conf}</td><td className="px-3 py-2 text-right text-amber-700">{tot.pend}</td>
              <td className="px-3 py-2 text-right">{formatoColones(tot.mc)}</td><td className="px-3 py-2 text-right">{formatoColones(tot.mp)}</td></tr>
          </tfoot>
        </table>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Lista titulo="Por forma de pago" datos={porMetodo} />
        <Lista titulo="Por género" datos={porGenero} />
        {porTalla.length > 0 && <Lista titulo="Tallas de camiseta" datos={porTalla} />}
        <Lista titulo="Inscripciones por día (últimos 14 con movimiento)" datos={porFecha.map(([d, n]) => [new Date(d + 'T00:00:00').toLocaleDateString('es-CR', { day: 'numeric', month: 'short' }), n] as [string, number])} />
      </div>
    </div>
  );
}

function Lista({ titulo, datos }: { titulo: string; datos: [string, number][] }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <h3 className="text-sm font-bold text-slate-900">{titulo}</h3>
      {datos.length === 0 ? <p className="mt-2 text-sm text-slate-500">Sin datos.</p> : (
        <ul className="mt-2 space-y-1 text-sm">
          {datos.map(([k, n]) => <li key={k} className="flex justify-between"><span className="text-slate-700">{k}</span><span className="font-semibold">{n}</span></li>)}
        </ul>
      )}
    </div>
  );
}

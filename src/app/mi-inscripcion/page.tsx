'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import QRCode from 'react-qr-code';
import { supabase } from '@/lib/supabase';
import { formatoColones } from '@/lib/ie-publico';
import { Campo, btnPrimario, inputCls } from '@/components/admin/ui';

interface Mi {
  codigo: string; evento: string; lugar: string; fecha_inicio: string | null; fecha_fin: string | null;
  modalidad: string; categoria: string; nombre: string; primer_apellido: string;
  estado_pago: 'pendiente' | 'confirmado'; metodo_pago: string; monto: number; dorsal: string; checkins: string[];
}

function fechas(ini: string | null, fin: string | null): string {
  if (!ini) return '';
  const f = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString('es-CR', { day: 'numeric', month: 'long', year: 'numeric' });
  return fin && fin !== ini ? `${f(ini)} al ${f(fin)}` : f(ini);
}

function Contenido() {
  const inicial = (useSearchParams().get('codigo') || '').trim().toUpperCase();
  const [entrada, setEntrada] = useState(inicial);
  const [codigo, setCodigo] = useState(inicial);
  const [estado, setEstado] = useState<'inicio' | 'cargando' | 'listo' | 'no' | 'error'>(inicial ? 'cargando' : 'inicio');
  const [datos, setDatos] = useState<Mi | null>(null);

  useEffect(() => {
    if (!codigo) return;
    let activo = true;
    (async () => {
      setEstado('cargando');
      const { data, error } = await supabase.rpc('ie_mi_inscripcion', { p_codigo: codigo });
      if (!activo) return;
      if (error) { setEstado('error'); return; }
      if (!data) { setEstado('no'); return; }
      setDatos(data as Mi); setEstado('listo');
    })();
    return () => { activo = false; };
  }, [codigo]);

  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <h1 className="text-2xl font-bold text-slate-900">Mi inscripción</h1>
      <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setCodigo(entrada.trim().toUpperCase()); }}>
        <Campo etiqueta="Código de inscripción" className="min-w-[14rem] flex-1">
          <input className={inputCls} value={entrada} onChange={(e) => setEntrada(e.target.value)} placeholder="Ej: MED-ABC234" autoCapitalize="characters" />
        </Campo>
        <button type="submit" className={btnPrimario}>Consultar</button>
      </form>

      {estado === 'cargando' && <p className="mt-6 text-sm text-slate-500">Buscando...</p>}
      {estado === 'no' && <p className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">No encontramos una inscripción con ese código. Revisa que esté bien escrito.</p>}
      {estado === 'error' && <p className="mt-6 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">No se pudo consultar. Intenta de nuevo en un momento.</p>}

      {estado === 'listo' && datos && (
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-sm text-slate-500">{datos.evento}</p>
          <p className="text-xs text-slate-500">{[fechas(datos.fecha_inicio, datos.fecha_fin), datos.lugar].filter(Boolean).join(' · ')}</p>
          <h2 className="mt-2 text-xl font-bold text-slate-900">{datos.nombre} {datos.primer_apellido}</h2>
          <p className="text-slate-700">{datos.modalidad} · {datos.categoria}</p>
          {datos.dorsal && <p className="mt-1 text-lg font-bold text-slate-900">Dorsal {datos.dorsal}</p>}
          <div className="mx-auto mt-5 w-fit rounded-lg border border-slate-200 p-3"><QRCode value={datos.codigo} size={170} /></div>
          <p className="mt-2 text-center font-mono text-lg font-bold tracking-wider">{datos.codigo}</p>
          <p className="text-center text-xs text-slate-500">Presenta este código QR en el check-in.</p>
          <div className="mt-5 space-y-1 text-sm text-slate-800">
            <p>Monto: <b>{formatoColones(datos.monto)}</b> · {datos.metodo_pago === 'Sinpe' ? 'SINPE Móvil' : datos.metodo_pago}</p>
            <p>
              Pago:{' '}
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${datos.estado_pago === 'confirmado' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
                {datos.estado_pago === 'confirmado' ? 'Confirmado' : 'Pendiente de confirmar'}
              </span>
            </p>
            <p>Check-in: <b>{datos.checkins.length > 0 ? 'Realizado' : 'Aún no'}</b></p>
          </div>
        </div>
      )}
      <Link href="/" className="mt-6 inline-block text-sm font-semibold text-blue-700 underline">Ver eventos</Link>
    </main>
  );
}

export default function MiInscripcion() {
  return <Suspense fallback={<p className="p-8 text-sm text-slate-500">Cargando...</p>}><Contenido /></Suspense>;
}

'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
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

type Estado = 'inicio' | 'cargando' | 'listo' | 'no' | 'error';

function fechas(ini: string | null, fin: string | null): string {
  if (!ini) return '';
  const f = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString('es-CR', { day: 'numeric', month: 'long', year: 'numeric' });
  return fin && fin !== ini ? `${f(ini)} al ${f(fin)}` : f(ini);
}

function Tarjeta({ d }: { d: Mi }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <p className="text-sm text-slate-500">{d.evento}</p>
      <p className="text-xs text-slate-500">{[fechas(d.fecha_inicio, d.fecha_fin), d.lugar].filter(Boolean).join(' · ')}</p>
      <h2 className="mt-2 text-xl font-bold text-slate-900">{d.nombre} {d.primer_apellido}</h2>
      <p className="text-slate-700">{d.modalidad} · {d.categoria}</p>
      {d.dorsal && <p className="mt-1 text-lg font-bold text-slate-900">Dorsal {d.dorsal}</p>}
      <div className="mx-auto mt-5 w-fit rounded-lg border border-slate-200 p-3"><QRCode value={d.codigo} size={170} /></div>
      <p className="mt-2 text-center font-mono text-lg font-bold tracking-wider">{d.codigo}</p>
      <p className="text-center text-xs text-slate-500">Presenta este código QR en el check-in.</p>
      <div className="mt-5 space-y-1 text-sm text-slate-800">
        <p>Monto: <b>{formatoColones(d.monto)}</b> · {d.metodo_pago === 'Sinpe' ? 'SINPE Móvil' : d.metodo_pago}</p>
        <p>
          Pago:{' '}
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${d.estado_pago === 'confirmado' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
            {d.estado_pago === 'confirmado' ? 'Confirmado' : 'Pendiente de confirmar'}
          </span>
        </p>
        <p>Check-in: <b>{d.checkins.length > 0 ? 'Realizado' : 'Aún no'}</b></p>
      </div>
    </div>
  );
}

function Contenido() {
  const inicial = (useSearchParams().get('codigo') || '').trim().toUpperCase();
  const [modo, setModo] = useState<'codigo' | 'cedula'>('codigo');
  const [codigo, setCodigo] = useState(inicial);
  const [cedula, setCedula] = useState('');
  const [nacimiento, setNacimiento] = useState('');
  const [estado, setEstado] = useState<Estado>('inicio');
  const [lista, setLista] = useState<Mi[]>([]);
  const [aviso, setAviso] = useState('');
  const yaBuscado = useRef(false);

  async function porCodigo(cod: string) {
    setEstado('cargando'); setAviso('');
    const { data, error } = await supabase.rpc('ie_mi_inscripcion', { p_codigo: cod });
    if (error) { setEstado('error'); return; }
    if (!data) { setEstado('no'); setAviso('No encontramos una inscripción con ese código. Revisa que esté bien escrito, o búscala con tu cédula.'); return; }
    setLista([data as Mi]); setEstado('listo');
  }

  async function porCedula() {
    setAviso('');
    if (cedula.replace(/[^A-Za-z0-9]/g, '').length < 5) { setEstado('no'); setAviso('Escribe tu número de cédula o identificación.'); return; }
    if (!nacimiento) { setEstado('no'); setAviso('Escribe tu fecha de nacimiento.'); return; }
    setEstado('cargando');
    const { data, error } = await supabase.rpc('ie_mis_inscripciones', { p_cedula: cedula.trim(), p_nacimiento: nacimiento });
    if (error) { setEstado('error'); return; }
    const filas = (data || []) as Mi[];
    if (filas.length === 0) { setEstado('no'); setAviso('No encontramos inscripciones con esa cédula y fecha de nacimiento. Revisa que sean los mismos datos que usaste al inscribirte.'); return; }
    setLista(filas); setEstado('listo');
  }

  // Si llega desde el correo con ?codigo=..., se consulta de una vez
  useEffect(() => {
    if (inicial && !yaBuscado.current) {
      yaBuscado.current = true;
      porCodigo(inicial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inicial]);

  const tabCls = (m: 'codigo' | 'cedula') => `flex-1 border-b-2 px-3 py-2 text-sm font-semibold ${modo === m ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`;

  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <h1 className="text-2xl font-bold text-slate-900">Mi inscripción</h1>
      <p className="mt-1 text-sm text-slate-600">Consulta tu inscripción y tu código QR. Si no te llegó el correo, búscala con tu cédula.</p>

      <div className="mt-4 flex border-b border-slate-200">
        <button className={tabCls('codigo')} onClick={() => { setModo('codigo'); setEstado('inicio'); setAviso(''); }}>Con mi código</button>
        <button className={tabCls('cedula')} onClick={() => { setModo('cedula'); setEstado('inicio'); setAviso(''); }}>Con mi cédula</button>
      </div>

      {modo === 'codigo' ? (
        <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (codigo.trim()) porCodigo(codigo.trim().toUpperCase()); }}>
          <Campo etiqueta="Código de inscripción" className="min-w-[14rem] flex-1">
            <input className={inputCls} value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Ej: MED-ABC234" autoCapitalize="characters" />
          </Campo>
          <button type="submit" className={btnPrimario}>Consultar</button>
        </form>
      ) : (
        <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); porCedula(); }}>
          <Campo etiqueta="Número de cédula o identificación">
            <input className={inputCls} value={cedula} onChange={(e) => setCedula(e.target.value)} inputMode="text" autoComplete="off" placeholder="Como la escribiste al inscribirte" />
          </Campo>
          <Campo etiqueta="Fecha de nacimiento">
            <input type="date" className={inputCls} value={nacimiento} onChange={(e) => setNacimiento(e.target.value)} />
          </Campo>
          <div className="sm:col-span-2">
            <button type="submit" className={btnPrimario}>Buscar mis inscripciones</button>
            <p className="mt-2 text-xs text-slate-500">Pedimos la fecha de nacimiento para proteger tus datos: así solo tú puedes ver tu inscripción.</p>
          </div>
        </form>
      )}

      {estado === 'cargando' && <p className="mt-6 text-sm text-slate-500">Buscando...</p>}
      {estado === 'no' && aviso && <p className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{aviso}</p>}
      {estado === 'error' && <p className="mt-6 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">No se pudo consultar. Intenta de nuevo en un momento.</p>}

      {estado === 'listo' && (
        <div className="mt-6 space-y-5">
          {lista.length > 1 && <p className="text-sm text-slate-600">Encontramos {lista.length} inscripciones.</p>}
          {lista.map((d) => <Tarjeta key={d.codigo} d={d} />)}
        </div>
      )}
      <Link href="/" className="mt-6 inline-block text-sm font-semibold text-blue-700 underline">Ver eventos</Link>
    </main>
  );
}

export default function MiInscripcion() {
  return <Suspense fallback={<p className="p-8 text-sm text-slate-500">Cargando...</p>}><Contenido /></Suspense>;
}

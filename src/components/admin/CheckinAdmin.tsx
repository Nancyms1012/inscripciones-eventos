'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { actualizarInscripcion, listarInscripciones, obtenerEvento, registrarCheckin, revertirCheckin, puedeOperar, type Rol } from '@/lib/ie-datos';
import type { Evento, Inscripcion, Modalidad } from '@/lib/ie-types';
import { Aviso, btnPrimario, btnSecundario, inputCls } from './ui';

function normalizar(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Saca el codigo de inscripcion de lo que lea el QR (codigo solo, o un enlace que lo contenga). */
export function extraerCodigo(texto: string): string {
  const t = texto.trim().toUpperCase();
  const m = /[A-Z0-9]{2,4}-[A-HJ-NP-Z2-9]{6}/.exec(t);
  return m ? m[0] : t;
}

type Resultado = { tipo: 'ok' | 'ya' | 'aviso' | 'error'; texto: string } | null;

export default function CheckinAdmin({ eventoId, rol }: { eventoId: string | null; rol: Rol }) {
  const [evento, setEvento] = useState<Evento | null>(null);
  const [modalidades, setModalidades] = useState<Modalidad[]>([]);
  const [filas, setFilas] = useState<Inscripcion[]>([]);
  const [operador, setOperador] = useState('');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [dia, setDia] = useState('');
  const [codigo, setCodigo] = useState('');
  const [seleccion, setSeleccion] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Resultado>(null);
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState<'todos' | 'hechos' | 'pendientes'>('todos');
  const [filtroCat, setFiltroCat] = useState('');
  const [escaneando, setEscaneando] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);
  const filasRef = useRef<Inscripcion[]>([]);
  const diaRef = useRef('');
  const puede = puedeOperar(rol);

  const dias = useMemo(() => (evento && evento.dias.length > 0 ? evento.dias : [{ clave: 'general', nombre: 'Check-in' }]), [evento]);

  const recargar = useCallback(async () => {
    if (!eventoId) return;
    const i = await listarInscripciones(eventoId);
    if (i.error) setError(i.error);
    else { setError(''); setFilas(i.filas); }
  }, [eventoId]);

  useEffect(() => {
    if (!eventoId) return;
    (async () => {
      const [e, u] = await Promise.all([obtenerEvento(eventoId), supabase.auth.getUser()]);
      setEvento(e.evento); setModalidades(e.modalidades);
      if (e.error) setError(e.error);
      setOperador(u.data.user?.email || '');
      await recargar();
      setCargando(false);
    })();
  }, [eventoId, recargar]);

  // Dia por defecto
  useEffect(() => { if (evento && !dias.some((d) => d.clave === dia)) setDia(dias[0].clave); }, [evento, dias, dia]);
  useEffect(() => { filasRef.current = filas; diaRef.current = dia; }, [filas, dia]);

  // Refresco periodico para ver los check-in de otros dispositivos
  useEffect(() => {
    const t = setInterval(() => { recargar(); }, 30000);
    return () => clearInterval(t);
  }, [recargar]);

  const aplica = useCallback((i: Inscripcion): boolean => {
    const m = modalidades.find((x) => x.id === i.modalidad_id);
    return !m || m.dias.length === 0 || m.dias.includes(dia);
  }, [modalidades, dia]);
  const hecho = useCallback((i: Inscripcion) => (i.ie_checkins || []).some((c) => c.dia === dia), [dia]);

  const delDia = useMemo(() => filas.filter(aplica), [filas, aplica]);
  const totalHechos = delDia.filter(hecho).length;
  const porCategoria = useMemo(() => {
    const m = new Map<string, { total: number; hechos: number }>();
    delDia.forEach((i) => {
      const k = `${i.modalidad} · ${i.categoria}`;
      const x = m.get(k) || { total: 0, hechos: 0 };
      x.total++; if (hecho(i)) x.hechos++;
      m.set(k, x);
    });
    return Array.from(m.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [delDia, hecho]);

  const seleccionada = filas.find((i) => i.id === seleccion) || null;

  const aplicarLocal = (id: string, dia_: string, activo: boolean) => {
    setFilas((p) => p.map((x) => {
      if (x.id !== id) return x;
      const otros = (x.ie_checkins || []).filter((c) => c.dia !== dia_);
      return { ...x, ie_checkins: activo ? [...otros, { dia: dia_ }] : otros };
    }));
  };

  async function hacerCheckin(i: Inscripcion, opciones: { confirmarPago?: boolean } = {}) {
    if (!puede) return;
    setTrabajando(true); setResultado(null);
    try {
      if (opciones.confirmarPago && i.estado_pago !== 'confirmado') {
        const e1 = await actualizarInscripcion(i.id, { estado_pago: 'confirmado' });
        if (e1) { setResultado({ tipo: 'error', texto: e1 }); return; }
        setFilas((p) => p.map((x) => (x.id === i.id ? { ...x, estado_pago: 'confirmado' } : x)));
      }
      const r = await registrarCheckin(i.id, dia, operador);
      if (r.error) { setResultado({ tipo: 'error', texto: r.error }); return; }
      aplicarLocal(i.id, dia, true);
      setResultado(r.yaExistia
        ? { tipo: 'ya', texto: 'Esta persona ya tenía el check-in hecho.' }
        : { tipo: 'ok', texto: `Check-in listo: ${i.nombre} ${i.primer_apellido}` });
    } finally { setTrabajando(false); }
  }

  async function deshacer(i: Inscripcion) {
    if (!puede || !window.confirm(`¿Deshacer el check-in de ${i.nombre} ${i.primer_apellido}?`)) return;
    setTrabajando(true);
    const err = await revertirCheckin(i.id, dia);
    setTrabajando(false);
    if (err) { setResultado({ tipo: 'error', texto: err }); return; }
    aplicarLocal(i.id, dia, false);
    setResultado({ tipo: 'aviso', texto: 'Check-in deshecho.' });
  }

  const buscarCodigo = useCallback(async (texto: string, automatico: boolean) => {
    const cod = extraerCodigo(texto);
    if (!cod) return;
    let lista = filasRef.current;
    let i = lista.find((x) => x.codigo_inscripcion.toUpperCase() === cod);
    if (!i && eventoId) { // puede ser una inscripcion nueva: refresca y reintenta
      const r = await listarInscripciones(eventoId);
      if (!r.error) { lista = r.filas; setFilas(r.filas); i = lista.find((x) => x.codigo_inscripcion.toUpperCase() === cod); }
    }
    if (!i) { setSeleccion(null); setResultado({ tipo: 'error', texto: `No hay ninguna inscripción con el código ${cod} en este evento.` }); return; }
    setSeleccion(i.id); setCodigo('');
    const d = diaRef.current;
    const yaHecho = (i.ie_checkins || []).some((c) => c.dia === d);
    if (yaHecho) { setResultado({ tipo: 'ya', texto: 'Esta persona ya tenía el check-in hecho.' }); return; }
    // Al escanear se hace solo si el pago esta confirmado; si no, el operador decide
    if (automatico && puede && i.estado_pago === 'confirmado') {
      setTrabajando(true);
      const r = await registrarCheckin(i.id, d, operador);
      setTrabajando(false);
      if (r.error) { setResultado({ tipo: 'error', texto: r.error }); return; }
      setFilas((p) => p.map((x) => (x.id === i!.id ? { ...x, ie_checkins: [...(x.ie_checkins || []).filter((c) => c.dia !== d), { dia: d }] } : x)));
      setResultado({ tipo: 'ok', texto: `Check-in listo: ${i.nombre} ${i.primer_apellido}` });
    } else {
      setResultado(i.estado_pago !== 'confirmado' ? { tipo: 'aviso', texto: 'El pago de esta persona está pendiente.' } : null);
    }
  }, [eventoId, operador, puede]);

  async function detenerScanner() {
    const s = scannerRef.current;
    scannerRef.current = null;
    if (s) { try { await s.stop(); s.clear(); } catch { /* ya detenido */ } }
    setEscaneando(false);
  }

  async function iniciarScanner() {
    setError(''); setEscaneando(true);
    await new Promise((r) => setTimeout(r, 100));
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const sc = new Html5Qrcode('lector-qr');
      scannerRef.current = sc;
      await sc.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 240, height: 240 } }, (texto) => {
        detenerScanner().then(() => buscarCodigo(texto, true));
      }, () => {});
    } catch {
      scannerRef.current = null; setEscaneando(false);
      setError('No se pudo usar la cámara. Revisa el permiso del navegador o busca por código o nombre.');
    }
  }

  useEffect(() => () => { const s = scannerRef.current; if (s) { s.stop().catch(() => {}); } }, []);

  const lista = useMemo(() => {
    const q = normalizar(busqueda.trim());
    const qLimpia = q.replace(/[-.\s]/g, '');
    return delDia.filter((i) => {
      if (filtro === 'hechos' && !hecho(i)) return false;
      if (filtro === 'pendientes' && hecho(i)) return false;
      if (filtroCat && `${i.modalidad} · ${i.categoria}` !== filtroCat) return false;
      if (!q) return true;
      const texto = normalizar([i.nombre, i.primer_apellido, i.segundo_apellido, i.numero_identificacion, i.codigo_inscripcion, i.dorsal].join(' '));
      return texto.includes(q) || (qLimpia.length >= 3 && texto.replace(/[-.\s]/g, '').includes(qLimpia));
    });
  }, [delDia, filtro, filtroCat, busqueda, hecho]);

  if (!eventoId) return <p className="mt-10 text-center text-slate-600">Falta indicar el evento. <Link href="/admin" className="text-blue-700 underline">Volver</Link></p>;
  if (cargando) return <p className="mt-10 text-center text-sm text-slate-500">Cargando...</p>;
  if (!evento) return <div className="mt-10"><Aviso tipo="error">{error || 'No se encontró el evento.'}</Aviso></div>;

  const pct = delDia.length ? Math.round((totalHechos / delDia.length) * 100) : 0;
  const colorRes = resultado?.tipo === 'ok' ? 'border-green-400 bg-green-50 text-green-900' : resultado?.tipo === 'ya' ? 'border-blue-300 bg-blue-50 text-blue-900'
    : resultado?.tipo === 'aviso' ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-red-300 bg-red-50 text-red-800';

  return (
    <div className="mt-6">
      <Link href={`/admin/inscritos?id=${evento.id}`} className="text-sm text-blue-700 underline">← Inscritos</Link>
      <h1 className="mt-1 text-2xl font-bold text-slate-900">Check-in · {evento.nombre}</h1>
      {!puede && <div className="mt-3"><Aviso tipo="info">Tu rol en este evento solo permite consultar. Para hacer check-in necesitas ser operador u organizador del evento.</Aviso></div>}
      {error && <div className="mt-3"><Aviso tipo="error">{error}</Aviso></div>}

      {dias.length > 1 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {dias.map((d) => (
            <button key={d.clave} onClick={() => { setDia(d.clave); setResultado(null); }}
              className={`rounded-lg border px-4 py-2 text-sm font-semibold ${dia === d.clave ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{d.nombre}</button>
          ))}
        </div>
      )}

      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-end justify-between">
          <p className="text-3xl font-bold text-slate-900">{totalHechos} <span className="text-lg font-medium text-slate-500">de {delDia.length} con check-in</span></p>
          <p className="text-lg font-bold text-blue-700">{pct}%</p>
        </div>
        <div className="mt-2 h-3 overflow-hidden rounded-full bg-slate-100"><div className="h-3 rounded-full bg-green-500" style={{ width: `${pct}%` }} /></div>
        {porCategoria.length > 0 && (
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-medium text-slate-700">Avance por categoría</summary>
            <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
              {porCategoria.map(([k, v]) => <li key={k} className="flex justify-between border-b border-slate-100 py-1"><span>{k}</span><span className="font-semibold">{v.hechos}/{v.total}</span></li>)}
            </ul>
          </details>
        )}
      </div>

      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-bold text-slate-900">Escanear o escribir el código</h2>
        <form className="mt-2 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); buscarCodigo(codigo, false); }}>
          <input className={`${inputCls} max-w-xs`} placeholder="Ej: MED-ABC234" value={codigo} onChange={(e) => setCodigo(e.target.value)} autoCapitalize="characters" />
          <button type="submit" className={btnPrimario}>Buscar</button>
          {!escaneando
            ? <button type="button" onClick={iniciarScanner} className={btnSecundario}>Escanear QR con la cámara</button>
            : <button type="button" onClick={detenerScanner} className={btnSecundario}>Cerrar cámara</button>}
        </form>
        {escaneando && <div id="lector-qr" className="mt-3 max-w-sm overflow-hidden rounded-xl" />}
      </div>

      {resultado && <div role="status" className={`mt-4 rounded-xl border p-3 text-sm font-semibold ${colorRes}`}>{resultado.texto}</div>}

      {seleccionada && (
        <div className="mt-4 rounded-2xl border-2 border-blue-300 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-mono text-xs text-slate-500">{seleccionada.codigo_inscripcion}</p>
              <h2 className="text-2xl font-bold text-slate-900">{seleccionada.nombre} {seleccionada.primer_apellido} {seleccionada.segundo_apellido}</h2>
              <p className="text-slate-700">{seleccionada.modalidad} · {seleccionada.categoria}</p>
              <p className="text-sm text-slate-500">
                Identificación {seleccionada.numero_identificacion}
                {seleccionada.dorsal ? ` · Dorsal ${seleccionada.dorsal}` : ''}{seleccionada.talla_camiseta ? ` · Talla ${seleccionada.talla_camiseta}` : ''}{seleccionada.equipo ? ` · ${seleccionada.equipo}` : ''}
              </p>
            </div>
            <div className="text-right">
              <span className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${seleccionada.estado_pago === 'confirmado' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
                Pago {seleccionada.estado_pago === 'confirmado' ? 'confirmado' : 'pendiente'}
              </span>
              {hecho(seleccionada) && <p className="mt-2 text-sm font-semibold text-green-700">✔ Check-in hecho</p>}
              {!aplica(seleccionada) && <p className="mt-2 text-sm font-semibold text-amber-700">No corre este día</p>}
            </div>
          </div>
          {puede && (
            <div className="mt-4 flex flex-wrap gap-2">
              {!hecho(seleccionada) && seleccionada.estado_pago === 'confirmado' && (
                <button disabled={trabajando} onClick={() => hacerCheckin(seleccionada)} className={btnPrimario}>Confirmar check-in</button>
              )}
              {!hecho(seleccionada) && seleccionada.estado_pago !== 'confirmado' && (
                <>
                  <button disabled={trabajando} onClick={() => hacerCheckin(seleccionada, { confirmarPago: true })} className={btnPrimario}>Confirmar pago y hacer check-in</button>
                  <button disabled={trabajando} onClick={() => hacerCheckin(seleccionada)} className={btnSecundario}>Check-in sin confirmar el pago</button>
                </>
              )}
              {hecho(seleccionada) && <button disabled={trabajando} onClick={() => deshacer(seleccionada)} className={btnSecundario}>Deshacer check-in</button>}
              <button onClick={() => { setSeleccion(null); setResultado(null); }} className={btnSecundario}>Cerrar</button>
            </div>
          )}
        </div>
      )}

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-2">
          <input className={`${inputCls} flex-1`} placeholder="Buscar por nombre, identificación, dorsal o código..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          <select className={`${inputCls} max-w-[11rem]`} value={filtro} onChange={(e) => setFiltro(e.target.value as typeof filtro)}>
            <option value="todos">Todos</option><option value="hechos">Con check-in</option><option value="pendientes">Sin check-in</option>
          </select>
          <select className={`${inputCls} max-w-[16rem]`} value={filtroCat} onChange={(e) => setFiltroCat(e.target.value)}>
            <option value="">Todas las categorías</option>
            {porCategoria.map(([k]) => <option key={k}>{k}</option>)}
          </select>
          <button onClick={recargar} className={btnSecundario}>Actualizar</button>
        </div>
        <p className="mt-2 text-xs text-slate-500">{lista.length} persona(s). La lista se actualiza sola cada 30 segundos.</p>
        <ul className="mt-2 divide-y divide-slate-100">
          {lista.length === 0 && <li className="py-6 text-center text-sm text-slate-500">No hay personas con esos filtros.</li>}
          {lista.slice(0, 200).map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 py-2">
              <button className="min-w-0 flex-1 text-left" onClick={() => { setSeleccion(i.id); setResultado(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                <span className="block truncate font-medium text-slate-900">{i.nombre} {i.primer_apellido} {i.segundo_apellido}</span>
                <span className="block truncate text-xs text-slate-500">{i.categoria}{i.dorsal ? ` · #${i.dorsal}` : ''}{i.estado_pago !== 'confirmado' ? ' · pago pendiente' : ''}</span>
              </button>
              {hecho(i)
                ? <button disabled={!puede || trabajando} onClick={() => deshacer(i)} className="rounded-md bg-green-100 px-3 py-1 text-xs font-semibold text-green-800">✔ Hecho</button>
                : <button disabled={!puede || trabajando} onClick={() => { setSeleccion(i.id); if (i.estado_pago === 'confirmado') hacerCheckin(i); else { setResultado({ tipo: 'aviso', texto: 'El pago de esta persona está pendiente.' }); window.scrollTo({ top: 0, behavior: 'smooth' }); } }} className="rounded-md border border-slate-300 px-3 py-1 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50">Check-in</button>}
            </li>
          ))}
        </ul>
        {lista.length > 200 && <p className="mt-2 text-xs text-slate-500">Se muestran las primeras 200. Usa la búsqueda para encontrar a alguien más.</p>}
      </div>
    </div>
  );
}

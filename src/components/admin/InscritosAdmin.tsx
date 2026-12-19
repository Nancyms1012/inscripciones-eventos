'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { actualizarInscripcion, borrarInscripcion, listarInscripciones, obtenerEvento, reenviarCorreo, puedeGestionar, puedeOperar, type Rol } from '@/lib/ie-datos';
import { descargarCsv, inscripcionesACsv } from '@/lib/ie-csv';
import type { Categoria, Evento, Inscripcion, Modalidad } from '@/lib/ie-types';
import { formatoColones } from '@/lib/ie-publico';
import { Aviso, btnPrimario, btnSecundario, inputCls } from './ui';
import DetalleInscripcion from './DetalleInscripcion';
import ResumenInscritos from './ResumenInscritos';
import CantonesInscritos from './CantonesInscritos';

type Pestana = 'inscritos' | 'resumen' | 'cantones';

function normalizar(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export default function InscritosAdmin({ eventoId, rol }: { eventoId: string | null; rol: Rol }) {
  const [evento, setEvento] = useState<Evento | null>(null);
  const [modalidades, setModalidades] = useState<Modalidad[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [filas, setFilas] = useState<Inscripcion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [pestana, setPestana] = useState<Pestana>('inscritos');
  const [busqueda, setBusqueda] = useState('');
  const [fModalidad, setFModalidad] = useState('');
  const [fCategoria, setFCategoria] = useState('');
  const [fPago, setFPago] = useState('');
  const [fMetodo, setFMetodo] = useState('');
  const [soloFactura, setSoloFactura] = useState(false);
  const [soloSinCorreo, setSoloSinCorreo] = useState(false);
  const [enviandoLote, setEnviandoLote] = useState('');
  const [detalle, setDetalle] = useState<Inscripcion | null>(null);
  const [trabajando, setTrabajando] = useState<string | null>(null);

  const puedeEditar = puedeOperar(rol);
  const puedeBorrar = puedeGestionar(rol);

  const cargar = useCallback(async () => {
    if (!eventoId) return;
    setCargando(true);
    const [e, i] = await Promise.all([obtenerEvento(eventoId), listarInscripciones(eventoId)]);
    setError(e.error || i.error);
    setEvento(e.evento); setModalidades(e.modalidades); setCategorias(e.categorias); setFilas(i.filas);
    setCargando(false);
  }, [eventoId]);

  useEffect(() => { cargar(); }, [cargar]);

  const filtradas = useMemo(() => {
    const q = normalizar(busqueda.trim());
    const qLimpia = q.replace(/[-.\s]/g, '');
    return filas.filter((i) => {
      if (fModalidad && i.modalidad_id !== fModalidad) return false;
      if (fCategoria && i.categoria !== fCategoria) return false;
      if (fPago && i.estado_pago !== fPago) return false;
      if (fMetodo && i.metodo_pago !== fMetodo) return false;
      if (soloFactura && !i.requiere_factura) return false;
      if (soloSinCorreo && i.email_enviado) return false;
      if (!q) return true;
      const texto = normalizar([i.nombre, i.primer_apellido, i.segundo_apellido, i.numero_identificacion, i.codigo_inscripcion, i.email, i.equipo, i.dorsal, i.celular].join(' '));
      return texto.includes(q) || (qLimpia.length >= 3 && texto.replace(/[-.\s]/g, '').includes(qLimpia));
    });
  }, [filas, busqueda, fModalidad, fCategoria, fPago, fMetodo, soloFactura, soloSinCorreo]);

  const categoriasFiltro = useMemo(
    () => Array.from(new Set(filas.filter((i) => !fModalidad || i.modalidad_id === fModalidad).map((i) => i.categoria))).sort(),
    [filas, fModalidad],
  );

  const total = filas.length;
  const confirmados = filas.filter((i) => i.estado_pago === 'confirmado');
  const pendientes = filas.filter((i) => i.estado_pago === 'pendiente');
  const conCheckin = filas.filter((i) => (i.ie_checkins || []).length > 0).length;
  const conFactura = filas.filter((i) => i.requiere_factura).length;
  const suma = (a: Inscripcion[]) => a.reduce((t, i) => t + Number(i.monto || 0), 0);

  async function cambiarPago(i: Inscripcion) {
    const nuevo = i.estado_pago === 'confirmado' ? 'pendiente' : 'confirmado';
    if (nuevo === 'pendiente' && !window.confirm('¿Marcar este pago como pendiente otra vez?')) return;
    setTrabajando(i.id); setAviso('');
    const err = await actualizarInscripcion(i.id, { estado_pago: nuevo });
    setTrabajando(null);
    if (err) { setError(err); return; }
    setError('');
    setFilas((p) => p.map((x) => (x.id === i.id ? { ...x, estado_pago: nuevo } : x)));
    setDetalle((d) => (d && d.id === i.id ? { ...d, estado_pago: nuevo } : d));
  }

  async function eliminar(i: Inscripcion) {
    if (!window.confirm(`¿Eliminar la inscripción de ${i.nombre} ${i.primer_apellido} (${i.codigo_inscripcion})? No se puede deshacer.`)) return;
    setTrabajando(i.id);
    const err = await borrarInscripcion(i.id);
    setTrabajando(null);
    if (err) { setError(err); return; }
    setError(''); setAviso('Inscripción eliminada.');
    setFilas((p) => p.filter((x) => x.id !== i.id));
    setDetalle(null);
  }

  async function reenviarUno(i: Inscripcion) {
    setTrabajando(i.id); setAviso(''); setError('');
    const err = await reenviarCorreo(i.codigo_inscripcion);
    setTrabajando(null);
    if (err) { setError(err); return; }
    setFilas((p) => p.map((x) => (x.id === i.id ? { ...x, email_enviado: true } : x)));
    setDetalle((d) => (d && d.id === i.id ? { ...d, email_enviado: true } : d));
    setAviso(`Correo enviado a ${i.email}.`);
  }

  async function reenviarPendientes() {
    const lote = filtradas.filter((i) => !i.email_enviado);
    if (lote.length === 0) { setAviso('No hay correos pendientes en esta vista.'); return; }
    if (!window.confirm(`¿Enviar ${lote.length} correo(s) de confirmación?`)) return;
    setError(''); setAviso('');
    let ok = 0; let fallos = 0; let ultimo = '';
    for (let n = 0; n < lote.length; n++) {
      setEnviandoLote(`Enviando ${n + 1} de ${lote.length}...`);
      const err = await reenviarCorreo(lote[n].codigo_inscripcion);
      if (err) { fallos++; ultimo = err; } else { ok++; setFilas((p) => p.map((x) => (x.id === lote[n].id ? { ...x, email_enviado: true } : x))); }
      await new Promise((r) => setTimeout(r, 600)); // el servicio de correo limita los envios por segundo
    }
    setEnviandoLote('');
    if (fallos > 0) setError(`${fallos} correo(s) no se pudieron enviar (${ultimo}). Enviados: ${ok}.`);
    else setAviso(`Se enviaron ${ok} correo(s).`);
  }

  function exportar() {
    if (!evento) return;
    const hoy = new Date().toISOString().slice(0, 10);
    descargarCsv(`inscritos-${evento.slug}-${hoy}.csv`, inscripcionesACsv(filtradas));
  }

  if (!eventoId) return <p className="mt-10 text-center text-slate-600">Falta indicar el evento. <Link href="/admin" className="text-blue-700 underline">Volver a eventos</Link></p>;
  if (cargando) return <p className="mt-10 text-center text-sm text-slate-500">Cargando inscritos...</p>;
  if (!evento) return <div className="mt-10"><Aviso tipo="error">{error || 'No se encontró el evento.'}</Aviso></div>;

  const tabCls = (t: Pestana) => `border-b-2 px-4 py-2 text-sm font-semibold ${pestana === t ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`;

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/admin" className="text-sm text-blue-700 underline">← Eventos</Link>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">{evento.nombre}</h1>
          <p className="text-sm text-slate-500">Inscritos{!evento.publicado ? ' · el evento no está publicado' : ''}</p>
        </div>
        <div className="flex gap-2">
          <Link href={`/admin/checkin?id=${evento.id}`} className={btnPrimario}>Abrir check-in</Link>
          {puedeGestionar(rol) && <Link href={`/admin/evento?id=${evento.id}`} className={btnSecundario}>Configurar evento</Link>}
          <button onClick={cargar} className={btnSecundario}>Actualizar</button>
        </div>
      </div>

      {error && <div className="mt-4"><Aviso tipo="error">{error}</Aviso></div>}
      {aviso && <div className="mt-4"><Aviso tipo="ok">{aviso}</Aviso></div>}

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Tarjeta valor={total} texto="Inscritos" color="text-slate-900" />
        <Tarjeta valor={confirmados.length} texto={`Pagos confirmados · ${formatoColones(suma(confirmados))}`} color="text-green-700" />
        <Tarjeta valor={pendientes.length} texto={`Pagos pendientes · ${formatoColones(suma(pendientes))}`} color="text-amber-700" />
        <Tarjeta valor={conCheckin} texto="Con check-in" color="text-blue-700" />
        <Tarjeta valor={conFactura} texto="Piden factura" color="text-slate-700" />
      </div>

      <div className="mt-6 flex gap-1 border-b border-slate-200">
        <button className={tabCls('inscritos')} onClick={() => setPestana('inscritos')}>Inscritos</button>
        <button className={tabCls('resumen')} onClick={() => setPestana('resumen')}>Resumen</button>
        <button className={tabCls('cantones')} onClick={() => setPestana('cantones')}>Provincias y cantones</button>
      </div>

      {pestana === 'resumen' && <ResumenInscritos evento={evento} modalidades={modalidades} categorias={categorias} filas={filas} />}
      {pestana === 'cantones' && <CantonesInscritos filas={filas} />}

      {pestana === 'inscritos' && (
        <div className="mt-4">
          <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 md:grid-cols-3">
            <input className={`${inputCls} md:col-span-3`} placeholder="Buscar por nombre, identificación, código, correo, equipo, dorsal..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
            <select className={inputCls} value={fModalidad} onChange={(e) => { setFModalidad(e.target.value); setFCategoria(''); }}>
              <option value="">Todas las modalidades</option>
              {modalidades.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
            </select>
            <select className={inputCls} value={fCategoria} onChange={(e) => setFCategoria(e.target.value)}>
              <option value="">Todas las categorías</option>
              {categoriasFiltro.map((c) => <option key={c}>{c}</option>)}
            </select>
            <select className={inputCls} value={fPago} onChange={(e) => setFPago(e.target.value)}>
              <option value="">Todos los pagos</option><option value="pendiente">Pendientes</option><option value="confirmado">Confirmados</option>
            </select>
            <select className={inputCls} value={fMetodo} onChange={(e) => setFMetodo(e.target.value)}>
              <option value="">Todas las formas de pago</option><option value="Efectivo">Efectivo</option><option value="Sinpe">SINPE</option><option value="Tarjeta">Tarjeta</option>
            </select>
            <div className="flex flex-col gap-1 md:col-span-2">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={soloFactura} onChange={(e) => setSoloFactura(e.target.checked)} /> Solo los que piden factura electrónica
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={soloSinCorreo} onChange={(e) => setSoloSinCorreo(e.target.checked)} /> Solo los que no han recibido el correo de confirmación
              </label>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-600">{filtradas.length} de {total} inscritos</p>
            <div className="flex flex-wrap items-center gap-2">
              {puedeEditar && (
                <button onClick={reenviarPendientes} disabled={!!enviandoLote} className={btnSecundario}>
                  {enviandoLote || 'Enviar correos pendientes'}
                </button>
              )}
              <button onClick={exportar} disabled={filtradas.length === 0} className={btnPrimario}>Exportar CSV (Excel)</button>
            </div>
          </div>

          <div className="mt-3 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-3 py-2">Código</th><th className="px-3 py-2">Nombre</th><th className="px-3 py-2">Identificación</th>
                  <th className="px-3 py-2">Modalidad / categoría</th><th className="px-3 py-2">Pago</th><th className="px-3 py-2">Dorsal</th><th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtradas.length === 0 && <tr><td colSpan={7} className="px-3 py-6 text-center text-slate-500">No hay inscritos con esos filtros.</td></tr>}
                {filtradas.map((i) => (
                  <tr key={i.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{i.codigo_inscripcion}</td>
                    <td className="px-3 py-2">
                      <button className="text-left font-medium text-blue-700 hover:underline" onClick={() => setDetalle(i)}>
                        {i.nombre} {i.primer_apellido} {i.segundo_apellido}
                      </button>
                      <div className="text-xs text-slate-500">{i.email} · {i.email_enviado ? 'correo enviado' : <span className="font-semibold text-amber-700">correo pendiente</span>}</div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">{i.numero_identificacion}</td>
                    <td className="px-3 py-2"><div>{i.modalidad}</div><div className="text-xs text-slate-500">{i.categoria}</div></td>
                    <td className="px-3 py-2">
                      <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${i.estado_pago === 'confirmado' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
                        {i.estado_pago === 'confirmado' ? 'Confirmado' : 'Pendiente'}
                      </span>
                      <div className="text-xs text-slate-500">{i.metodo_pago === 'Sinpe' ? 'SINPE' : i.metodo_pago} · {formatoColones(i.monto)}</div>
                    </td>
                    <td className="px-3 py-2">{i.dorsal || '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {puedeEditar && (
                        <button disabled={trabajando === i.id} onClick={() => cambiarPago(i)} className="mr-2 rounded-md border border-slate-300 px-2 py-1 text-xs font-medium hover:bg-slate-50 disabled:opacity-50">
                          {i.estado_pago === 'confirmado' ? 'Marcar pendiente' : 'Confirmar pago'}
                        </button>
                      )}
                      <button onClick={() => setDetalle(i)} className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium hover:bg-slate-50">Ver</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {detalle && (
        <DetalleInscripcion
          inscripcion={detalle}
          evento={evento}
          categorias={categorias}
          modalidades={modalidades}
          puedeEditar={puedeEditar}
          puedeBorrar={puedeBorrar}
          onCerrar={() => setDetalle(null)}
          onCambiarPago={cambiarPago}
          onReenviarCorreo={reenviarUno}
          onEliminar={eliminar}
          onGuardado={(nueva) => {
            setFilas((p) => p.map((x) => (x.id === nueva.id ? { ...x, ...nueva } : x)));
            setDetalle(null); setAviso('Cambios guardados.'); setError('');
          }}
        />
      )}
    </div>
  );
}

function Tarjeta({ valor, texto, color }: { valor: number; texto: string; color: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 text-center shadow-sm">
      <p className={`text-3xl font-bold ${color}`}>{valor}</p>
      <p className="mt-1 text-xs text-slate-500">{texto}</p>
    </div>
  );
}

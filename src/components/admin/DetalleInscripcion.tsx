'use client';

import { useEffect, useState } from 'react';
import { actualizarInscripcion, enlaceComprobante } from '@/lib/ie-datos';
import { CANTONES_POR_PROVINCIA, getCantones } from '@/lib/cantones';
import { formatoColones } from '@/lib/ie-publico';
import type { Categoria, Evento, Inscripcion, Modalidad } from '@/lib/ie-types';
import { Aviso, btnPeligro, btnPrimario, btnSecundario, Campo, inputCls } from './ui';

interface Props {
  inscripcion: Inscripcion;
  evento: Evento;
  categorias: Categoria[];
  modalidades: Modalidad[];
  puedeEditar: boolean;
  puedeBorrar: boolean;
  onCerrar: () => void;
  onCambiarPago: (i: Inscripcion) => void;
  onReenviarCorreo: (i: Inscripcion) => void;
  onEliminar: (i: Inscripcion) => void;
  onGuardado: (i: Inscripcion) => void;
}

function Dato({ t, v }: { t: string; v: React.ReactNode }) {
  if (v === '' || v === null || v === undefined) return null;
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t}</dt>
      <dd className="text-sm text-slate-900">{v}</dd>
    </div>
  );
}

export default function DetalleInscripcion({ inscripcion, evento, categorias, modalidades, puedeEditar, puedeBorrar, onCerrar, onCambiarPago, onReenviarCorreo, onEliminar, onGuardado }: Props) {
  const [editando, setEditando] = useState(false);
  const [f, setF] = useState<Inscripcion>(inscripcion);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [cargandoComp, setCargandoComp] = useState(false);
  const set = <K extends keyof Inscripcion>(k: K, v: Inscripcion[K]) => setF((p) => ({ ...p, [k]: v }));
  const i = inscripcion;

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [onCerrar]);
  const c = evento.campos;

  async function verComprobante() {
    if (!i.comprobante_url) return;
    setCargandoComp(true); setError('');
    const r = await enlaceComprobante(i.comprobante_url);
    setCargandoComp(false);
    if (r.error) { setError(r.error); return; }
    window.open(r.url, '_blank', 'noopener,noreferrer');
  }

  function cambiarCategoria(id: string) {
    const cat = categorias.find((x) => x.id === id);
    if (!cat) return;
    const mod = modalidades.find((m) => m.id === cat.modalidad_id);
    setF((p) => ({ ...p, categoria_id: cat.id, modalidad_id: cat.modalidad_id, categoria: cat.nombre, modalidad: mod?.nombre || p.modalidad }));
  }

  async function guardar() {
    if (!f.nombre.trim() || !f.numero_identificacion.trim() || !f.email.trim()) { setError('Nombre, identificación y correo son obligatorios.'); return; }
    setGuardando(true); setError('');
    const { ie_checkins, ...cambios } = f; void ie_checkins;
    const err = await actualizarInscripcion(i.id, { ...cambios, monto: Number(f.monto) || 0, genero: f.genero || null, fecha_nacimiento: f.fecha_nacimiento || null });
    setGuardando(false);
    if (err) { setError(err); return; }
    onGuardado({ ...f, monto: Number(f.monto) || 0 });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" onClick={onCerrar}>
      <div className="my-6 w-full max-w-3xl rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs text-slate-500">{i.codigo_inscripcion}</p>
            <h2 className="text-xl font-bold text-slate-900">{i.nombre} {i.primer_apellido} {i.segundo_apellido}</h2>
            <p className="text-sm text-slate-600">{i.modalidad} · {i.categoria}</p>
          </div>
          <button onClick={onCerrar} className="rounded-md px-2 py-1 text-xl leading-none text-slate-500 hover:bg-slate-100" aria-label="Cerrar">×</button>
        </div>

        {error && <div className="mt-3"><Aviso tipo="error">{error}</Aviso></div>}

        {!editando ? (
          <>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              <Dato t="Identificación" v={`${i.tipo_identificacion} ${i.numero_identificacion}`} />
              <Dato t="Nacionalidad" v={i.nacionalidad} />
              <Dato t="Correo" v={i.email} />
              <Dato t="Celular" v={i.celular} />
              <Dato t="Fecha de nacimiento" v={i.fecha_nacimiento ? new Date(i.fecha_nacimiento + 'T00:00:00').toLocaleDateString('es-CR') : ''} />
              <Dato t="Género" v={i.genero === 'F' ? 'Femenino' : i.genero === 'M' ? 'Masculino' : ''} />
              <Dato t="Provincia / cantón" v={[i.provincia, i.canton].filter(Boolean).join(' / ')} />
              <Dato t="Equipo" v={i.equipo} />
              <Dato t="Licencia" v={[i.tipo_licencia, i.uci_id && `UCI ${i.uci_id}`].filter(Boolean).join(' · ')} />
              <Dato t="Talla" v={i.talla_camiseta} />
              <Dato t="Dorsal" v={i.dorsal} />
              <Dato t="Contacto / responsable" v={[i.beneficiario_nombre, i.beneficiario_parentesco, i.beneficiario_telefono, i.beneficiario_cedula && `céd. ${i.beneficiario_cedula}`].filter(Boolean).join(' · ')} />
              <Dato t="Factura" v={i.requiere_factura ? [i.factura_nombre, i.factura_cedula, i.factura_email].filter(Boolean).join(' · ') : ''} />
              <Dato t="Check-in" v={(i.ie_checkins || []).map((x) => evento.dias.find((d) => d.clave === x.dia)?.nombre || x.dia).join(', ')} />
              <Dato t="Inscrito el" v={new Date(i.creado_en).toLocaleString('es-CR')} />
              <Dato t="Correo de confirmación" v={i.email_enviado ? 'Enviado' : 'Pendiente'} />
            </dl>
            <div className="mt-5 rounded-xl bg-slate-50 p-4">
              <p className="text-sm text-slate-800">
                Forma de pago: <b>{i.metodo_pago === 'Sinpe' ? 'SINPE Móvil' : i.metodo_pago}</b> · Monto: <b>{formatoColones(i.monto)}</b> ·{' '}
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${i.estado_pago === 'confirmado' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
                  {i.estado_pago === 'confirmado' ? 'Confirmado' : 'Pendiente'}
                </span>
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {i.comprobante_url && <button onClick={verComprobante} disabled={cargandoComp} className={btnSecundario}>{cargandoComp ? 'Abriendo...' : 'Ver comprobante'}</button>}
                {puedeEditar && <button onClick={() => onReenviarCorreo(i)} className={btnSecundario}>{i.email_enviado ? 'Reenviar correo' : 'Enviar correo'}</button>}
                {puedeEditar && <button onClick={() => onCambiarPago(i)} className={btnPrimario}>{i.estado_pago === 'confirmado' ? 'Marcar pago pendiente' : 'Confirmar pago'}</button>}
              </div>
            </div>
            <div className="mt-5 flex flex-wrap justify-between gap-2">
              {puedeBorrar ? <button onClick={() => onEliminar(i)} className={btnPeligro}>Eliminar inscripción</button> : <span />}
              <div className="flex gap-2">
                {puedeEditar && <button onClick={() => setEditando(true)} className={btnPrimario}>Editar datos</button>}
                <button onClick={onCerrar} className={btnSecundario}>Cerrar</button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="Categoría" className="sm:col-span-2">
                <select className={inputCls} value={f.categoria_id || ''} onChange={(e) => cambiarCategoria(e.target.value)}>
                  {!f.categoria_id && <option value="">{f.modalidad} · {f.categoria} (ya no existe)</option>}
                  {modalidades.map((m) => (
                    <optgroup key={m.id} label={m.nombre}>
                      {categorias.filter((x) => x.modalidad_id === m.id).map((x) => <option key={x.id} value={x.id}>{x.nombre}{x.genero === 'M' ? ' (M)' : x.genero === 'F' ? ' (F)' : ''}</option>)}
                    </optgroup>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Nombre"><input className={inputCls} value={f.nombre} onChange={(e) => set('nombre', e.target.value)} /></Campo>
              <Campo etiqueta="Primer apellido"><input className={inputCls} value={f.primer_apellido} onChange={(e) => set('primer_apellido', e.target.value)} /></Campo>
              <Campo etiqueta="Segundo apellido"><input className={inputCls} value={f.segundo_apellido} onChange={(e) => set('segundo_apellido', e.target.value)} /></Campo>
              <Campo etiqueta="Identificación"><input className={inputCls} value={f.numero_identificacion} onChange={(e) => set('numero_identificacion', e.target.value)} /></Campo>
              <Campo etiqueta="Correo"><input type="email" className={inputCls} value={f.email} onChange={(e) => set('email', e.target.value)} /></Campo>
              <Campo etiqueta="Celular"><input className={inputCls} value={f.celular} onChange={(e) => set('celular', e.target.value)} /></Campo>
              <Campo etiqueta="Fecha de nacimiento"><input type="date" className={inputCls} value={f.fecha_nacimiento || ''} onChange={(e) => set('fecha_nacimiento', e.target.value || null)} /></Campo>
              <Campo etiqueta="Género">
                <select className={inputCls} value={f.genero || ''} onChange={(e) => set('genero', (e.target.value || null) as Inscripcion['genero'])}>
                  <option value="">—</option><option value="M">Masculino</option><option value="F">Femenino</option>
                </select>
              </Campo>
              {c.pide_ubicacion && (
                <>
                  <Campo etiqueta="Provincia">
                    <select className={inputCls} value={f.provincia} onChange={(e) => setF((p) => ({ ...p, provincia: e.target.value, canton: '' }))}>
                      <option value="">—</option>{Object.keys(CANTONES_POR_PROVINCIA).map((p) => <option key={p}>{p}</option>)}
                    </select>
                  </Campo>
                  <Campo etiqueta="Cantón">
                    <select className={inputCls} value={f.canton} onChange={(e) => set('canton', e.target.value)}>
                      <option value="">—</option>{getCantones(f.provincia).map((k) => <option key={k}>{k}</option>)}
                    </select>
                  </Campo>
                </>
              )}
              {c.pide_equipo && <Campo etiqueta="Equipo"><input className={inputCls} value={f.equipo} onChange={(e) => set('equipo', e.target.value)} /></Campo>}
              {c.pide_licencia && (
                <>
                  <Campo etiqueta="Tipo de licencia"><input className={inputCls} value={f.tipo_licencia} onChange={(e) => set('tipo_licencia', e.target.value)} /></Campo>
                  <Campo etiqueta="UCI ID"><input className={inputCls} value={f.uci_id} onChange={(e) => set('uci_id', e.target.value)} /></Campo>
                </>
              )}
              {c.pide_talla && (
                <Campo etiqueta="Talla">
                  <select className={inputCls} value={f.talla_camiseta} onChange={(e) => set('talla_camiseta', e.target.value)}>
                    <option value="">—</option>{c.tallas.map((t) => <option key={t}>{t}</option>)}
                  </select>
                </Campo>
              )}
              <Campo etiqueta="Dorsal"><input className={inputCls} value={f.dorsal} onChange={(e) => set('dorsal', e.target.value)} /></Campo>
              {(c.pide_beneficiario || modalidades.find((m) => m.id === f.modalidad_id)?.es_menores) && (
                <>
                  <Campo etiqueta="Contacto / responsable"><input className={inputCls} value={f.beneficiario_nombre} onChange={(e) => set('beneficiario_nombre', e.target.value)} /></Campo>
                  <Campo etiqueta="Cédula del contacto"><input className={inputCls} value={f.beneficiario_cedula} onChange={(e) => set('beneficiario_cedula', e.target.value)} /></Campo>
                  <Campo etiqueta="Teléfono del contacto"><input className={inputCls} value={f.beneficiario_telefono} onChange={(e) => set('beneficiario_telefono', e.target.value)} /></Campo>
                  <Campo etiqueta="Parentesco"><input className={inputCls} value={f.beneficiario_parentesco} onChange={(e) => set('beneficiario_parentesco', e.target.value)} /></Campo>
                </>
              )}
              <Campo etiqueta="Forma de pago">
                <select className={inputCls} value={f.metodo_pago} onChange={(e) => set('metodo_pago', e.target.value as Inscripcion['metodo_pago'])}>
                  <option value="Efectivo">Efectivo</option><option value="Sinpe">SINPE</option><option value="Tarjeta">Tarjeta</option>
                </select>
              </Campo>
              <Campo etiqueta="Monto (₡)" ayuda="Se cambia solo si hace falta ajustar el cobro.">
                <input type="number" min={0} className={inputCls} value={f.monto} onChange={(e) => set('monto', Number(e.target.value))} />
              </Campo>
              {c.pide_factura && (
                <>
                  <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={f.requiere_factura} onChange={(e) => set('requiere_factura', e.target.checked)} /> Requiere factura electrónica</label>
                  {f.requiere_factura && (
                    <>
                      <Campo etiqueta="Nombre factura"><input className={inputCls} value={f.factura_nombre} onChange={(e) => set('factura_nombre', e.target.value)} /></Campo>
                      <Campo etiqueta="Cédula factura"><input className={inputCls} value={f.factura_cedula} onChange={(e) => set('factura_cedula', e.target.value)} /></Campo>
                      <Campo etiqueta="Correo factura"><input className={inputCls} value={f.factura_email} onChange={(e) => set('factura_email', e.target.value)} /></Campo>
                    </>
                  )}
                </>
              )}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => { setEditando(false); setF(inscripcion); setError(''); }} className={btnSecundario}>Cancelar</button>
              <button onClick={guardar} disabled={guardando} className={btnPrimario}>{guardando ? 'Guardando...' : 'Guardar cambios'}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

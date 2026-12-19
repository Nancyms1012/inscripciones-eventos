'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  eliminarEvento, guardarEvento, obtenerEvento, type EventoEditable,
} from '@/lib/ie-datos';
import { CAMPOS_DEFECTO, PAGOS_DEFECTO, TIPOS_EVENTO, camposParaTipo, slugify } from '@/lib/ie-constantes';
import type { Categoria, DiaEvento, Evento, Modalidad } from '@/lib/ie-types';
import ModalidadesCategorias from './ModalidadesCategorias';
import EquipoEvento from './EquipoEvento';
import { Aviso, btnPeligro, btnPrimario, btnSecundario, Campo, CampoCierre, inputCls, Interruptor, Seccion } from './ui';

function eventoNuevo(): EventoEditable {
  const tipo = TIPOS_EVENTO[0];
  return {
    slug: '', nombre: '', tipo_evento: tipo, descripcion: '', lugar: '',
    fecha_inicio: null, fecha_fin: null, anio_competitivo: new Date().getFullYear(),
    logo_url: '', publicado: false, abierto: true, cierre_at: null,
    pagos: PAGOS_DEFECTO, campos: camposParaTipo(tipo), terminos: '', dias: [],
  };
}

export default function EventoEditor({ id, esAdmin = false }: { id: string | null; esAdmin?: boolean }) {
  const router = useRouter();
  const [ev, setEv] = useState<EventoEditable | null>(id ? null : eventoNuevo());
  const [modalidades, setModalidades] = useState<Modalidad[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [slugManual, setSlugManual] = useState(false);
  const [cargando, setCargando] = useState(!!id);
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  const cargar = useCallback(async (eventoId: string) => {
    setCargando(true);
    const r = await obtenerEvento(eventoId);
    if (r.error) setMsg({ tipo: 'error', texto: r.error });
    else if (!r.evento) setMsg({ tipo: 'error', texto: 'No se encontró el evento.' });
    else {
      setEv(r.evento);
      setModalidades(r.modalidades);
      setCategorias(r.categorias);
      setSlugManual(true);
    }
    setCargando(false);
  }, []);

  useEffect(() => { if (id) cargar(id); }, [id, cargar]);

  if (cargando) return <p className="mt-10 text-center text-sm text-slate-500">Cargando evento...</p>;
  if (!ev) return <div className="mt-10">{msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}</div>;

  const actual: EventoEditable = ev;
  const set = <K extends keyof EventoEditable>(k: K, v: EventoEditable[K]) => setEv({ ...actual, [k]: v });
  const setPago = <G extends keyof typeof actual.pagos>(g: G, cambios: Partial<(typeof actual.pagos)[G]>) =>
    setEv({ ...actual, pagos: { ...actual.pagos, [g]: { ...actual.pagos[g], ...cambios } } });
  const setCampo = <K extends keyof typeof actual.campos>(k: K, v: (typeof actual.campos)[K]) =>
    setEv({ ...actual, campos: { ...actual.campos, [k]: v } });

  function cambiarNombre(nombre: string) {
    setEv({ ...actual, nombre, slug: slugManual || actual.id ? actual.slug : slugify(nombre) });
  }

  function cambiarTipo(tipo: string) {
    // En un evento nuevo, el tipo sugiere que campos pide el formulario
    setEv({ ...actual, tipo_evento: tipo, campos: actual.id ? actual.campos : camposParaTipo(tipo) });
  }

  function agregarDia() {
    const n = actual.dias.length + 1;
    const nuevo: DiaEvento = { clave: `D${n}`, nombre: `Día ${n}` };
    set('dias', [...actual.dias, nuevo]);
  }

  async function guardar() {
    setMsg(null);
    if (!actual.nombre.trim()) { setMsg({ tipo: 'error', texto: 'Escribe el nombre del evento.' }); return; }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(actual.slug)) {
      setMsg({ tipo: 'error', texto: 'El enlace solo puede tener letras minúsculas, números y guiones (ej: copa-2027).' });
      return;
    }
    if (actual.fecha_inicio && actual.fecha_fin && actual.fecha_fin < actual.fecha_inicio) {
      setMsg({ tipo: 'error', texto: 'La fecha final no puede ser anterior a la inicial.' });
      return;
    }
    setGuardando(true);
    const r = await guardarEvento({ ...actual, nombre: actual.nombre.trim() });
    setGuardando(false);
    if (r.error || !r.id) { setMsg({ tipo: 'error', texto: r.error }); return; }
    if (!actual.id) {
      router.replace(`/admin/evento?id=${r.id}`);
      return;
    }
    setMsg({ tipo: 'ok', texto: 'Evento guardado.' });
  }

  async function borrar() {
    if (!actual.id) return;
    if (!confirm(`¿Eliminar el evento "${actual.nombre}" con todas sus modalidades y categorías? Esta acción no se puede deshacer.`)) return;
    const err = await eliminarEvento(actual.id);
    if (err) { setMsg({ tipo: 'error', texto: err }); return; }
    router.replace('/admin');
  }

  const enlacePublico = typeof window !== 'undefined' ? `${window.location.origin}/e/${actual.slug}` : `/e/${actual.slug}`;

  return (
    <div className="mt-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">{actual.id ? actual.nombre || 'Evento' : 'Nuevo evento'}</h1>
        <div className="flex gap-2">
          <button onClick={() => router.push('/admin')} className={btnSecundario}>Volver</button>
          <button onClick={guardar} disabled={guardando} className={btnPrimario}>{guardando ? 'Guardando...' : 'Guardar evento'}</button>
        </div>
      </div>

      {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}

      <Seccion titulo="1. Datos del evento">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo etiqueta="Nombre del evento">
            <input value={actual.nombre} onChange={(e) => cambiarNombre(e.target.value)} className={inputCls} placeholder="Ej: Media Maratón de la Ciudad 2027" />
          </Campo>
          <Campo etiqueta="Tipo de evento" ayuda={actual.id ? undefined : 'Sugiere qué datos pide el formulario; puedes cambiarlo en la sección 3.'}>
            <select value={actual.tipo_evento} onChange={(e) => cambiarTipo(e.target.value)} className={inputCls}>
              {TIPOS_EVENTO.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Enlace del evento" ayuda={`Dirección pública: ${enlacePublico}`}>
            <input
              value={actual.slug}
              onChange={(e) => { setSlugManual(true); set('slug', slugify(e.target.value)); }}
              className={inputCls}
              placeholder="media-maraton-2027"
            />
          </Campo>
          <Campo etiqueta="Lugar">
            <input value={actual.lugar} onChange={(e) => set('lugar', e.target.value)} className={inputCls} />
          </Campo>
          <Campo etiqueta="Fecha de inicio">
            <input type="date" value={actual.fecha_inicio ?? ''} onChange={(e) => { const f = e.target.value || null; setEv({ ...actual, fecha_inicio: f, anio_competitivo: f ? parseInt(f.slice(0, 4), 10) || actual.anio_competitivo : actual.anio_competitivo }); }} className={inputCls} />
          </Campo>
          <Campo etiqueta="Fecha final" ayuda="Déjala vacía si es de un solo día.">
            <input type="date" value={actual.fecha_fin ?? ''} onChange={(e) => set('fecha_fin', e.target.value || null)} className={inputCls} />
          </Campo>
          <Campo etiqueta="Año competitivo" ayuda="La edad de cada persona = este año − su año de nacimiento.">
            <input type="number" value={actual.anio_competitivo} onChange={(e) => set('anio_competitivo', parseInt(e.target.value, 10) || new Date().getFullYear())} className={inputCls} />
          </Campo>
          <Campo etiqueta="Logo (enlace a la imagen)">
            <input value={actual.logo_url} onChange={(e) => set('logo_url', e.target.value)} className={inputCls} placeholder="https://..." />
          </Campo>
          <Campo etiqueta="Descripción" className="sm:col-span-2">
            <textarea value={actual.descripcion} onChange={(e) => set('descripcion', e.target.value)} rows={3} className={inputCls} />
          </Campo>
          <Campo etiqueta="Términos y condiciones" className="sm:col-span-2" ayuda="Se muestran en el formulario y la persona debe aceptarlos.">
            <textarea value={actual.terminos} onChange={(e) => set('terminos', e.target.value)} rows={5} className={inputCls} />
          </Campo>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Interruptor etiqueta="Publicado" valor={actual.publicado} onChange={(v) => set('publicado', v)} ayuda="Si está apagado, el evento solo lo ves tú." />
          <Interruptor etiqueta="Inscripciones abiertas" valor={actual.abierto} onChange={(v) => set('abierto', v)} ayuda="Interruptor manual para abrir o cerrar." />
          <Campo etiqueta="Cierre automático (opcional)">
            <CampoCierre valor={actual.cierre_at} onChange={(v) => set('cierre_at', v)} />
          </Campo>
        </div>

        <div className="mt-5">
          <h3 className="text-sm font-bold uppercase tracking-wide text-slate-700">Días del evento</h3>
          <p className="text-xs text-slate-500">Para el check-in por día (por ejemplo Sábado y Domingo). Si el evento es de un solo día puedes dejarlo vacío.</p>
          <div className="mt-2 space-y-2">
            {actual.dias.map((d, i) => (
              <div key={d.clave} className="flex items-center gap-2">
                <span className="w-10 text-xs font-mono text-slate-500">{d.clave}</span>
                <input
                  value={d.nombre}
                  onChange={(e) => set('dias', actual.dias.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)))}
                  className={inputCls}
                />
                <button onClick={() => set('dias', actual.dias.filter((_, j) => j !== i))} className={btnPeligro}>Quitar</button>
              </div>
            ))}
          </div>
          <button onClick={agregarDia} className={`${btnSecundario} mt-2`}>+ Agregar día</button>
        </div>
      </Seccion>

      <Seccion titulo="2. Formas de pago" descripcion="Activa las que aceptas en este evento. Cada evento puede usar una cuenta distinta.">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="space-y-3 rounded-xl border border-slate-200 p-4">
            <Interruptor etiqueta="Efectivo" valor={actual.pagos.efectivo.activo} onChange={(v) => setPago('efectivo', { activo: v })} />
            <Campo etiqueta="Instrucciones">
              <textarea value={actual.pagos.efectivo.instrucciones} onChange={(e) => setPago('efectivo', { instrucciones: e.target.value })} rows={3} className={inputCls} placeholder="Ej: Pagar en la entrega de kits." />
            </Campo>
          </div>
          <div className="space-y-3 rounded-xl border border-slate-200 p-4">
            <Interruptor etiqueta="SINPE Móvil" valor={actual.pagos.sinpe.activo} onChange={(v) => setPago('sinpe', { activo: v })} ayuda="La persona sube el comprobante." />
            <Campo etiqueta="Número"><input value={actual.pagos.sinpe.numero} onChange={(e) => setPago('sinpe', { numero: e.target.value })} className={inputCls} placeholder="8888-8888" /></Campo>
            <Campo etiqueta="A nombre de"><input value={actual.pagos.sinpe.nombre} onChange={(e) => setPago('sinpe', { nombre: e.target.value })} className={inputCls} /></Campo>
            <Campo etiqueta="Instrucciones">
              <textarea value={actual.pagos.sinpe.instrucciones} onChange={(e) => setPago('sinpe', { instrucciones: e.target.value })} rows={2} className={inputCls} />
            </Campo>
          </div>
          <div className="space-y-3 rounded-xl border border-slate-200 p-4">
            <Interruptor etiqueta="Tarjeta (enlace de pago)" valor={actual.pagos.tarjeta.activo} onChange={(v) => setPago('tarjeta', { activo: v })} ayuda="El enlace de pago se escribe en cada categoría." />
            <Campo etiqueta="Proveedor"><input value={actual.pagos.tarjeta.proveedor} onChange={(e) => setPago('tarjeta', { proveedor: e.target.value })} className={inputCls} placeholder="Ej: nombre de tu proveedor de pagos" /></Campo>
            <Campo etiqueta="Instrucciones">
              <textarea value={actual.pagos.tarjeta.instrucciones} onChange={(e) => setPago('tarjeta', { instrucciones: e.target.value })} rows={2} className={inputCls} />
            </Campo>
            <Interruptor
              etiqueta="Confirmar al regresar del pago"
              valor={actual.pagos.tarjeta.auto_confirmar}
              onChange={(v) => setPago('tarjeta', { auto_confirmar: v })}
              ayuda="Marca la inscripción como pagada cuando la persona vuelve del enlace. No se verifica con el proveedor; si lo apagas, tú confirmas cada pago."
            />
          </div>
        </div>
      </Seccion>

      <Seccion titulo="3. Datos que pide el formulario" descripcion="Nombre, cédula, correo, celular, fecha de nacimiento y género siempre se piden.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Interruptor etiqueta="Equipo o club" valor={actual.campos.pide_equipo} onChange={(v) => setCampo('pide_equipo', v)} />
          <Interruptor etiqueta="Provincia y cantón (Costa Rica)" valor={actual.campos.pide_ubicacion} onChange={(v) => setCampo('pide_ubicacion', v)} />
          <Interruptor etiqueta="Licencia y UCI ID" valor={actual.campos.pide_licencia} onChange={(v) => setCampo('pide_licencia', v)} ayuda="Para ciclismo y triatlón." />
          <Interruptor etiqueta="Beneficiario / contacto de emergencia" valor={actual.campos.pide_beneficiario} onChange={(v) => setCampo('pide_beneficiario', v)} />
          <Interruptor etiqueta="Datos para factura electrónica" valor={actual.campos.pide_factura} onChange={(v) => setCampo('pide_factura', v)} />
          <Interruptor etiqueta="Talla de camiseta" valor={actual.campos.pide_talla} onChange={(v) => setCampo('pide_talla', v)} />
          {actual.campos.pide_talla && (
            <Campo etiqueta="Tallas disponibles (separadas por coma)">
              <input
                value={actual.campos.tallas.join(', ')}
                onChange={(e) => setCampo('tallas', e.target.value.split(',').map((t) => t.trim()).filter(Boolean))}
                className={inputCls}
              />
            </Campo>
          )}
          <Interruptor
            etiqueta="Mostrar lista pública de inscritos"
            valor={actual.campos.lista_publica !== 'no'}
            onChange={(v) => setCampo('lista_publica', v ? 'todos' : 'no')}
            ayuda="Solo nombre, categoría y equipo; nunca cédula ni contacto."
          />
        </div>
        <button onClick={() => set('campos', { ...CAMPOS_DEFECTO, ...camposParaTipo(actual.tipo_evento) })} className={`${btnSecundario} mt-3`}>
          Restablecer según el tipo de evento
        </button>
      </Seccion>

      <Seccion titulo="4. Modalidades y categorías" descripcion="Se agregan después de guardar el evento.">
        {actual.id ? (
          <ModalidadesCategorias
            evento={actual as Evento}
            modalidades={modalidades}
            categorias={categorias}
            alCambiar={(m, c) => { setModalidades(m); setCategorias(c); }}
          />
        ) : (
          <Aviso tipo="info">Guarda el evento primero y aquí podrás agregar sus modalidades y categorías.</Aviso>
        )}
      </Seccion>

      {actual.id && (
        <Seccion titulo="5. Equipo del evento" descripcion="Quién puede ver y manejar este evento. Cada persona solo ve los eventos a los que está asignada.">
          <EquipoEvento eventoId={actual.id} esAdmin={esAdmin} />
        </Seccion>
      )}

      <div className="flex flex-wrap justify-between gap-3">
        {actual.id && esAdmin ? <button onClick={borrar} className={btnPeligro}>Eliminar evento</button> : <span />}
        <button onClick={guardar} disabled={guardando} className={btnPrimario}>{guardando ? 'Guardando...' : 'Guardar evento'}</button>
      </div>
    </div>
  );
}

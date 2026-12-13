'use client';

import { useState } from 'react';
import {
  eliminarCategoria, eliminarModalidad, guardarCategoria, guardarModalidad,
  importarCategorias, parsearCategorias,
} from '@/lib/ie-datos';
import { GENEROS } from '@/lib/ie-constantes';
import type { Categoria, Evento, GeneroCategoria, Modalidad } from '@/lib/ie-types';
import { Aviso, btnPeligro, btnPrimario, btnSecundario, Campo, inputCls, isoALocal, localAIso } from './ui';

interface Props {
  evento: Evento;
  modalidades: Modalidad[];
  categorias: Categoria[];
  alCambiar: (modalidades: Modalidad[], categorias: Categoria[]) => void;
}

const num = (v: string): number | null => (v.trim() === '' ? null : Math.max(0, parseInt(v, 10) || 0));

// ---------------------------------------------------------------------
// Una categoria (fila editable)
// ---------------------------------------------------------------------
function CategoriaFila({ categoria, evento, alGuardar, alEliminar }: {
  categoria: Categoria;
  evento: Evento;
  alGuardar: (c: Categoria) => void;
  alEliminar: (id: string) => void;
}) {
  const [c, setC] = useState<Categoria>(categoria);
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const cambiado = JSON.stringify(c) !== JSON.stringify(categoria);

  async function guardar() {
    setOcupado(true);
    setMsg('');
    const { id, ...resto } = c;
    const r = await guardarCategoria({ id, ...resto });
    setOcupado(false);
    if (r.error || !r.categoria) { setMsg(r.error); return; }
    alGuardar(r.categoria);
  }

  async function borrar() {
    if (!confirm(`¿Eliminar la categoría "${c.nombre}"?`)) return;
    setOcupado(true);
    const err = await eliminarCategoria(c.id);
    setOcupado(false);
    if (err) { setMsg(err); return; }
    alEliminar(c.id);
  }

  return (
    <div className={`rounded-lg border p-3 ${c.activa ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50 opacity-70'}`}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
        <Campo etiqueta="Nombre" className="col-span-2 sm:col-span-2">
          <input value={c.nombre} onChange={(e) => setC({ ...c, nombre: e.target.value })} className={inputCls} placeholder="Ej: Élite" />
        </Campo>
        <Campo etiqueta="Género">
          <select value={c.genero} onChange={(e) => setC({ ...c, genero: e.target.value as GeneroCategoria })} className={inputCls}>
            {GENEROS.map((g) => <option key={g.valor} value={g.valor}>{g.etiqueta}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Edad mín.">
          <input type="number" min={0} value={c.edad_min ?? ''} onChange={(e) => setC({ ...c, edad_min: num(e.target.value) })} className={inputCls} />
        </Campo>
        <Campo etiqueta="Edad máx.">
          <input type="number" min={0} value={c.edad_max ?? ''} onChange={(e) => setC({ ...c, edad_max: num(e.target.value) })} className={inputCls} />
        </Campo>
        <Campo etiqueta="Precio (₡)">
          <input type="number" min={0} value={c.precio} onChange={(e) => setC({ ...c, precio: num(e.target.value) ?? 0 })} className={inputCls} />
        </Campo>
        {evento.pagos.tarjeta.activo && (
          <Campo etiqueta="Enlace de pago con tarjeta" className="col-span-2 sm:col-span-4">
            <input value={c.link_tarjeta} onChange={(e) => setC({ ...c, link_tarjeta: e.target.value })} className={inputCls} placeholder="https://..." />
          </Campo>
        )}
        <Campo etiqueta="Cupo">
          <input type="number" min={0} value={c.cupo ?? ''} onChange={(e) => setC({ ...c, cupo: num(e.target.value) })} className={inputCls} placeholder="Sin límite" />
        </Campo>
        <Campo etiqueta="Orden">
          <input type="number" value={c.orden} onChange={(e) => setC({ ...c, orden: parseInt(e.target.value, 10) || 0 })} className={inputCls} />
        </Campo>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-700">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={c.activa} onChange={(e) => setC({ ...c, activa: e.target.checked })} /> Activa
        </label>
        <label className="flex items-center gap-2" title="Agrega Femenino o Masculino al nombre guardado">
          <input type="checkbox" checked={c.sufijo_genero} onChange={(e) => setC({ ...c, sufijo_genero: e.target.checked })} /> Agregar género al nombre
        </label>
        <span className="ml-auto flex gap-2">
          <button onClick={guardar} disabled={ocupado || !cambiado || !c.nombre.trim()} className={btnPrimario}>Guardar</button>
          <button onClick={borrar} disabled={ocupado} className={btnPeligro}>Eliminar</button>
        </span>
      </div>
      {msg && <div className="mt-2"><Aviso tipo="error">{msg}</Aviso></div>}
    </div>
  );
}

// ---------------------------------------------------------------------
// Una modalidad con sus categorias
// ---------------------------------------------------------------------
function ModalidadCard({ modalidad, evento, categorias, alCambiarModalidad, alEliminarModalidad, alCambiarCategorias }: {
  modalidad: Modalidad;
  evento: Evento;
  categorias: Categoria[];
  alCambiarModalidad: (m: Modalidad) => void;
  alEliminarModalidad: (id: string) => void;
  alCambiarCategorias: (cats: Categoria[]) => void;
}) {
  const [m, setM] = useState<Modalidad>(modalidad);
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [pegar, setPegar] = useState(false);
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(true);
  const cambiado = JSON.stringify(m) !== JSON.stringify(modalidad);

  async function guardar() {
    setOcupado(true);
    setMsg(null);
    const { id, ...resto } = m;
    const r = await guardarModalidad({ id, ...resto });
    setOcupado(false);
    if (r.error || !r.modalidad) { setMsg({ tipo: 'error', texto: r.error }); return; }
    alCambiarModalidad(r.modalidad);
    setMsg({ tipo: 'ok', texto: 'Modalidad guardada.' });
  }

  async function borrar() {
    if (!confirm(`¿Eliminar la modalidad "${m.nombre}" y todas sus categorías?`)) return;
    setOcupado(true);
    const err = await eliminarModalidad(m.id);
    setOcupado(false);
    if (err) { setMsg({ tipo: 'error', texto: err }); return; }
    alEliminarModalidad(m.id);
  }

  async function agregarCategoria() {
    const orden = categorias.length ? Math.max(...categorias.map((c) => c.orden)) + 1 : 0;
    const r = await guardarCategoria({
      evento_id: evento.id, modalidad_id: m.id, nombre: 'Nueva categoría', genero: 'FM',
      edad_min: null, edad_max: null, precio: 0, link_tarjeta: '', cupo: null, sufijo_genero: true, orden, activa: true,
    });
    if (r.error || !r.categoria) { setMsg({ tipo: 'error', texto: r.error }); return; }
    alCambiarCategorias([...categorias, r.categoria]);
  }

  const { filas, errores } = parsearCategorias(texto);

  async function importar() {
    if (!filas.length) return;
    setOcupado(true);
    const orden = categorias.length ? Math.max(...categorias.map((c) => c.orden)) + 1 : 0;
    const r = await importarCategorias(evento.id, m.id, filas, orden);
    setOcupado(false);
    if (r.error) { setMsg({ tipo: 'error', texto: r.error }); return; }
    alCambiarCategorias([...categorias, ...r.categorias]);
    setTexto('');
    setPegar(false);
    setMsg({ tipo: 'ok', texto: `${r.categorias.length} categorías agregadas.` });
  }

  function alternarDia(clave: string) {
    setM({ ...m, dias: m.dias.includes(clave) ? m.dias.filter((d) => d !== clave) : [...m.dias, clave] });
  }

  return (
    <div className="rounded-2xl border border-slate-300 bg-slate-50 p-4">
      <div className="flex items-center justify-between gap-3">
        <button onClick={() => setAbierto(!abierto)} className="text-left text-base font-bold text-slate-900">
          {abierto ? '▾' : '▸'} {m.nombre || 'Modalidad sin nombre'}{' '}
          <span className="text-sm font-normal text-slate-500">({categorias.length} categorías)</span>
        </button>
        <span className="flex gap-2">
          <button onClick={guardar} disabled={ocupado || !cambiado || !m.nombre.trim()} className={btnPrimario}>Guardar modalidad</button>
          <button onClick={borrar} disabled={ocupado} className={btnPeligro}>Eliminar</button>
        </span>
      </div>

      {msg && <div className="mt-3"><Aviso tipo={msg.tipo}>{msg.texto}</Aviso></div>}

      {abierto && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Campo etiqueta="Nombre" className="col-span-2">
              <input value={m.nombre} onChange={(e) => setM({ ...m, nombre: e.target.value })} className={inputCls} placeholder="Ej: 10K, XCO, Sprint, Copa Kids" />
            </Campo>
            <Campo etiqueta="Cupo total">
              <input type="number" min={0} value={m.cupo ?? ''} onChange={(e) => setM({ ...m, cupo: num(e.target.value) })} className={inputCls} placeholder="Sin límite" />
            </Campo>
            <Campo etiqueta="Orden">
              <input type="number" value={m.orden} onChange={(e) => setM({ ...m, orden: parseInt(e.target.value, 10) || 0 })} className={inputCls} />
            </Campo>
            <Campo etiqueta="Descripción" className="col-span-2 sm:col-span-3">
              <input value={m.descripcion} onChange={(e) => setM({ ...m, descripcion: e.target.value })} className={inputCls} />
            </Campo>
            <Campo etiqueta="Cierre automático" className="col-span-2 sm:col-span-1">
              <input type="datetime-local" value={isoALocal(m.cierre_at)} onChange={(e) => setM({ ...m, cierre_at: localAIso(e.target.value) })} className={inputCls} />
            </Campo>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-700">
            <label className="flex items-center gap-2"><input type="checkbox" checked={m.activa} onChange={(e) => setM({ ...m, activa: e.target.checked })} /> Activa (visible)</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={m.abierta} onChange={(e) => setM({ ...m, abierta: e.target.checked })} /> Inscripciones abiertas</label>
            <label className="flex items-center gap-2" title="Una persona solo puede inscribirse una vez en esta modalidad, aunque cambie de categoría">
              <input type="checkbox" checked={m.una_por_persona} onChange={(e) => setM({ ...m, una_por_persona: e.target.checked })} /> Una inscripción por persona
            </label>
            <label className="flex items-center gap-2" title="Usa el formulario de menores de edad (datos del encargado)">
              <input type="checkbox" checked={m.es_menores} onChange={(e) => setM({ ...m, es_menores: e.target.checked })} /> Formulario de menores
            </label>
          </div>

          {evento.dias.length > 0 && (
            <div className="mt-3 text-sm text-slate-700">
              <span className="mr-3 text-xs font-semibold uppercase tracking-wide text-slate-600">Días en que participa</span>
              {evento.dias.map((d) => (
                <label key={d.clave} className="mr-4 inline-flex items-center gap-2">
                  <input type="checkbox" checked={m.dias.includes(d.clave)} onChange={() => alternarDia(d.clave)} /> {d.nombre}
                </label>
              ))}
            </div>
          )}

          <h3 className="mb-2 mt-5 text-sm font-bold uppercase tracking-wide text-slate-700">Categorías</h3>
          <div className="space-y-3">
            {categorias.length === 0 && <p className="text-sm text-slate-500">Aún no hay categorías. Agrégalas una por una o pega una lista.</p>}
            {categorias.map((c) => (
              <CategoriaFila
                key={c.id}
                categoria={c}
                evento={evento}
                alGuardar={(nueva) => alCambiarCategorias(categorias.map((x) => (x.id === nueva.id ? nueva : x)))}
                alEliminar={(id) => alCambiarCategorias(categorias.filter((x) => x.id !== id))}
              />
            ))}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={agregarCategoria} className={btnSecundario}>+ Agregar categoría</button>
            <button onClick={() => setPegar(!pegar)} className={btnSecundario}>Pegar lista de categorías</button>
          </div>

          {pegar && (
            <div className="mt-3 rounded-lg border border-slate-300 bg-white p-3">
              <p className="text-sm text-slate-600">
                Una categoría por línea. Columnas separadas por tabulador (pegado desde Excel), <code>;</code> o coma:
                <br />
                <code className="text-xs">nombre ; género (F, M o Ambos) ; edad mínima ; edad máxima ; precio ; enlace de pago (opcional)</code>
              </p>
              <textarea
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                rows={6}
                className={`${inputCls} mt-2 font-mono`}
                placeholder={'Élite;Ambos;19;34;15000\nMáster A;M;30;39;15000\nMáster A;F;30;39;15000'}
              />
              {errores.length > 0 && <div className="mt-2"><Aviso tipo="error">{errores.join(' · ')}</Aviso></div>}
              <div className="mt-2 flex items-center gap-3">
                <button onClick={importar} disabled={ocupado || filas.length === 0} className={btnPrimario}>
                  Agregar {filas.length} categoría{filas.length === 1 ? '' : 's'}
                </button>
                <span className="text-xs text-slate-500">Se agregan a las que ya existen.</span>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Lista de modalidades
// ---------------------------------------------------------------------
export default function ModalidadesCategorias({ evento, modalidades, categorias, alCambiar }: Props) {
  const [error, setError] = useState('');

  async function agregarModalidad() {
    setError('');
    const orden = modalidades.length ? Math.max(...modalidades.map((m) => m.orden)) + 1 : 0;
    const r = await guardarModalidad({
      evento_id: evento.id, nombre: `Modalidad ${modalidades.length + 1}`, descripcion: '', orden,
      activa: true, abierta: true, cierre_at: null, cupo: null, dias: [], una_por_persona: false, es_menores: false,
    });
    if (r.error || !r.modalidad) { setError(r.error); return; }
    alCambiar([...modalidades, r.modalidad], categorias);
  }

  return (
    <div className="space-y-4">
      {error && <Aviso tipo="error">{error}</Aviso>}
      {modalidades.length === 0 && (
        <p className="text-sm text-slate-600">
          Una modalidad es cada opción en la que se inscribe la gente (por ejemplo 5K, 10K, Sprint, XCO o Copa Kids). Cada modalidad tiene sus propias categorías y precios.
        </p>
      )}
      {modalidades.map((m) => (
        <ModalidadCard
          key={m.id}
          modalidad={m}
          evento={evento}
          categorias={categorias.filter((c) => c.modalidad_id === m.id)}
          alCambiarModalidad={(nueva) => alCambiar(modalidades.map((x) => (x.id === nueva.id ? nueva : x)), categorias)}
          alEliminarModalidad={(id) => alCambiar(modalidades.filter((x) => x.id !== id), categorias.filter((c) => c.modalidad_id !== id))}
          alCambiarCategorias={(cats) => alCambiar(modalidades, [...categorias.filter((c) => c.modalidad_id !== m.id), ...cats])}
        />
      ))}
      <button onClick={agregarModalidad} className={btnPrimario}>+ Agregar modalidad</button>
    </div>
  );
}

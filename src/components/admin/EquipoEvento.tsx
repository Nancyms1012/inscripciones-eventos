'use client';

import { useCallback, useEffect, useState } from 'react';
import { agregarMiembro, listarEquipo, quitarMiembro, type MiembroEquipo } from '@/lib/ie-datos';
import { Aviso, btnPrimario, btnPeligro, Campo, inputCls } from './ui';

const ETIQUETA: Record<string, string> = { organizador: 'Organizador', operador: 'Operador', juez: 'Juez (solo consulta)' };

export default function EquipoEvento({ eventoId, esAdmin }: { eventoId: string; esAdmin: boolean }) {
  const [miembros, setMiembros] = useState<MiembroEquipo[] | null>(null);
  const [email, setEmail] = useState('');
  const [rol, setRol] = useState('operador');
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    const r = await listarEquipo(eventoId);
    if (r.error) setMsg({ tipo: 'error', texto: r.error });
    setMiembros(r.miembros);
  }, [eventoId]);

  useEffect(() => { cargar(); }, [cargar]);

  async function agregar() {
    if (!email.trim()) { setMsg({ tipo: 'error', texto: 'Escribe el correo de la persona.' }); return; }
    setOcupado(true); setMsg(null);
    const err = await agregarMiembro(eventoId, email, rol);
    setOcupado(false);
    if (err) { setMsg({ tipo: 'error', texto: err }); return; }
    setMsg({ tipo: 'ok', texto: 'Persona agregada al evento.' });
    setEmail('');
    cargar();
  }

  async function quitar(m: MiembroEquipo) {
    if (!window.confirm(`¿Quitar a ${m.email} de este evento? Ya no podrá verlo.`)) return;
    setOcupado(true); setMsg(null);
    const err = await quitarMiembro(eventoId, m.user_id);
    setOcupado(false);
    if (err) { setMsg({ tipo: 'error', texto: err }); return; }
    cargar();
  }

  return (
    <div>
      {msg && <div className="mb-3"><Aviso tipo={msg.tipo}>{msg.texto}</Aviso></div>}
      {miembros === null ? <p className="text-sm text-slate-500">Cargando equipo...</p> : miembros.length === 0 ? (
        <p className="text-sm text-slate-600">Todavía no hay nadie asignado a este evento. Solo la administradora general lo ve.</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {miembros.map((m) => (
            <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
              <span><b>{m.email}</b> <span className="text-slate-500">· {ETIQUETA[m.rol] || m.rol}</span></span>
              {(esAdmin || m.rol !== 'organizador') && <button onClick={() => quitar(m)} disabled={ocupado} className={`${btnPeligro} !px-2 !py-1 text-xs`}>Quitar</button>}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
        <Campo etiqueta="Correo de la persona">
          <input type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="persona@correo.com" />
        </Campo>
        <Campo etiqueta="Rol en este evento">
          <select className={inputCls} value={rol} onChange={(e) => setRol(e.target.value)}>
            {esAdmin && <option value="organizador">Organizador</option>}
            <option value="operador">Operador</option>
            <option value="juez">Juez (solo consulta)</option>
          </select>
        </Campo>
        <button onClick={agregar} disabled={ocupado} className={btnPrimario}>Agregar</button>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        La persona necesita tener un usuario creado (la administradora lo crea en Supabase, sección Authentication, Users). Después de asignarla, solo verá este evento.
        <br />
        <b>Organizador:</b> configura el evento, ve y edita inscripciones, confirma pagos y hace check-in. <b>Operador:</b> ve inscripciones, confirma pagos y hace check-in. <b>Juez:</b> solo consulta.
      </p>
    </div>
  );
}

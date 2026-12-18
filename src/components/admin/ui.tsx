'use client';

import { useState, type ReactNode } from 'react';

export const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100';

export const btnPrimario =
  'inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50';
export const btnSecundario =
  'inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';
export const btnPeligro =
  'inline-flex items-center justify-center rounded-lg border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50';

export function Campo({ etiqueta, ayuda, children, className = '' }: { etiqueta: string; ayuda?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">{etiqueta}</span>
      {children}
      {ayuda && <span className="mt-1 block text-xs text-slate-500">{ayuda}</span>}
    </label>
  );
}

export function Seccion({ titulo, descripcion, children }: { titulo: string; descripcion?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-bold text-slate-900">{titulo}</h2>
      {descripcion && <p className="mt-1 text-sm text-slate-500">{descripcion}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Interruptor({ etiqueta, valor, onChange, ayuda }: { etiqueta: string; valor: boolean; onChange: (v: boolean) => void; ayuda?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
      <input type="checkbox" checked={valor} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600" />
      <span>
        <span className="block text-sm font-medium text-slate-800">{etiqueta}</span>
        {ayuda && <span className="block text-xs text-slate-500">{ayuda}</span>}
      </span>
    </label>
  );
}

export function Aviso({ tipo, children }: { tipo: 'ok' | 'error' | 'info'; children: ReactNode }) {
  const c =
    tipo === 'ok' ? 'border-green-300 bg-green-50 text-green-800'
    : tipo === 'error' ? 'border-red-300 bg-red-50 text-red-800'
    : 'border-blue-300 bg-blue-50 text-blue-800';
  return <div role={tipo === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-4 py-3 text-sm ${c}`}>{children}</div>;
}

// Convierte una fecha ISO (UTC) al valor que espera <input type="datetime-local"> en hora local
export function isoALocal(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function localAIso(valor: string): string | null {
  if (!valor) return null;
  const d = new Date(valor);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * Campo para numeros enteros (precio, edades, cupos). Se puede borrar por completo y no deja ceros a la izquierda.
 * vacio = valor cuando se borra (null = "sin limite"; 0 para precio).
 */
export function CampoNumero({ valor, onChange, vacio = null, placeholder, max = 999999999, className = inputCls }: {
  valor: number | null; onChange: (v: number | null) => void; vacio?: number | null; placeholder?: string; max?: number; className?: string;
}) {
  const mostrar = (v: number | null) => (v === null || (vacio === 0 && v === 0) ? '' : String(v));
  const [texto, setTexto] = useState(mostrar(valor));
  const [previo, setPrevio] = useState(valor);
  // Si el valor cambia desde afuera (por ejemplo al cancelar), se refleja en el campo
  if (valor !== previo) {
    setPrevio(valor);
    const actual = texto === '' ? vacio : Number(texto);
    if (actual !== valor) setTexto(mostrar(valor));
  }
  return (
    <input
      type="text"
      inputMode="numeric"
      value={texto}
      placeholder={placeholder ?? (vacio === 0 ? '0' : '')}
      onChange={(e) => {
        const limpio = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 9);
        const n = limpio === '' ? vacio : Math.min(Number(limpio), max);
        setTexto(limpio === '' ? '' : String(n));
        setPrevio(n);
        onChange(n);
      }}
      className={className}
    />
  );
}

/** Fecha y hora de cierre automatico: con boton para quitarla y aviso cuando ya paso. */
export function CampoCierre({ valor, onChange }: { valor: string | null; onChange: (v: string | null) => void }) {
  const paso = !!valor && new Date(valor).getTime() <= Date.now();
  return (
    <div>
      <div className="flex gap-2">
        <input type="datetime-local" value={isoALocal(valor)} onChange={(e) => { if (e.target.value) onChange(localAIso(e.target.value)); }} className={inputCls} />
        {valor && (
          <button type="button" onClick={() => onChange(null)} className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50">
            Quitar
          </button>
        )}
      </div>
      {!valor && <p className="mt-1 text-xs text-slate-500">Sin fecha de cierre: se cierra solo con el interruptor manual.</p>}
      {valor && !paso && <p className="mt-1 text-xs text-slate-500">Se cerrará solo en esa fecha.</p>}
      {paso && <p className="mt-1 text-xs font-semibold text-red-700">Esta fecha ya pasó, por eso está cerrado. Toca &ldquo;Quitar&rdquo; o elige una fecha futura, y guarda.</p>}
    </div>
  );
}

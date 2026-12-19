'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { etiquetaAcceso, obtenerAcceso, type Acceso } from '@/lib/ie-datos';
import { Aviso, btnPrimario, btnSecundario, inputCls, Campo } from './ui';

function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setEnviando(true);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setEnviando(false);
    if (err) {
      setError(/invalid login/i.test(err.message) ? 'Correo o contraseña incorrectos.' : err.message);
    }
  }

  return (
    <div className="mx-auto mt-16 max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="text-xl font-bold text-slate-900">Administración</h1>
      <p className="mt-1 text-sm text-slate-500">Inicia sesión para configurar tus eventos.</p>
      <form onSubmit={entrar} className="mt-5 space-y-4">
        <Campo etiqueta="Correo">
          <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
        </Campo>
        <Campo etiqueta="Contraseña">
          <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
        </Campo>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <button type="submit" disabled={enviando} className={`${btnPrimario} w-full`}>
          {enviando ? 'Entrando...' : 'Iniciar sesión'}
        </button>
      </form>
    </div>
  );
}

export default function AdminShell({ children, soloAdmin = true }: { children: (acceso: Acceso) => ReactNode; soloAdmin?: boolean }) {
  const [cargando, setCargando] = useState(true);
  const [email, setEmail] = useState<string | null>(null);
  const [acceso, setAcceso] = useState<Acceso | null>(null);

  const cargar = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    const usuario = data.session?.user;
    setEmail(usuario?.email ?? null);
    setAcceso(usuario ? await obtenerAcceso() : null);
    setCargando(false);
  }, []);

  useEffect(() => {
    cargar();
    const { data } = supabase.auth.onAuthStateChange(() => {
      // Se difiere para no llamar a Supabase dentro del propio callback de autenticacion
      setTimeout(() => { cargar(); }, 0);
    });
    return () => data.subscription.unsubscribe();
  }, [cargar]);

  async function salir() {
    await supabase.auth.signOut();
  }

  let contenido: ReactNode;
  if (cargando) {
    contenido = <p className="mt-16 text-center text-sm text-slate-500">Cargando...</p>;
  } else if (!email) {
    contenido = <LoginForm />;
  } else if (!acceso) {
    contenido = (
      <div className="mx-auto mt-16 max-w-md space-y-4">
        <Aviso tipo="error">
          Tu usuario ({email}) todavía no tiene acceso a ningún evento. Pide a la administradora que te asigne a tu evento.
        </Aviso>
        <button onClick={salir} className={btnSecundario}>Cerrar sesión</button>
      </div>
    );
  } else if (soloAdmin && !acceso.admin) {
    contenido = (
      <div className="mx-auto mt-16 max-w-md">
        <Aviso tipo="info">Esta sección es solo para la administradora general.</Aviso>
      </div>
    );
  } else {
    contenido = children(acceso);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 py-4">
        <Link href="/admin" className="text-lg font-bold text-slate-900">Inscripciones · Administración</Link>
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <a href="/guia-crear-evento" target="_blank" rel="noopener noreferrer" className="hover:underline">Guía</a>
          <Link href="/" className="hover:underline">Ver sitio</Link>
          {email && acceso && (
            <>
              <span className="hidden sm:inline">{email} · {etiquetaAcceso(acceso)}</span>
              <button onClick={salir} className={btnSecundario}>Salir</button>
            </>
          )}
        </div>
      </header>
      {contenido}
    </div>
  );
}

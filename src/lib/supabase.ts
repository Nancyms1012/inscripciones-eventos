import { createClient, processLock, SupabaseClient } from '@supabase/supabase-js';

// Proyecto de Supabase (el mismo de La Copa). La llave "anon" es publica por diseno:
// la proteccion real son las politicas RLS de supabase/ie_schema.sql.
// Se puede cambiar con NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ijqalxopeqyqfzwpfmfj.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlqcWFseG9wZXF5cWZ6d3BmbWZqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU2OTk3ODksImV4cCI6MjEwMTI3NTc4OX0.aBusNxkym2JqjXRaKtgHPA-K1cywsb4CqK9NCRvpRw0';

// Cliente para el navegador (conserva la sesion del personal con login)
// Ninguna consulta puede quedar esperando para siempre: se corta a los 25 s y se muestra un error.
const LIMITE_MS = 25000;
function fetchConLimite(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const ctrl = new AbortController();
  const externo = init?.signal;
  if (externo) externo.addEventListener('abort', () => ctrl.abort(), { once: true });
  const t = setTimeout(() => ctrl.abort(), LIMITE_MS);
  return fetch(input, { ...init, signal: ctrl.signal }).finally(() => clearTimeout(t));
}

export const supabase: SupabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    // El candado por defecto (navigator.locks) puede quedar trabado al volver a la pestaña
    // y deja todas las consultas colgadas. processLock es la alternativa que recomienda Supabase.
    lock: processLock,
  },
  global: { fetch: fetchConLimite },
});

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { construirCorreo, nombreRemitente, type DatosCorreo } from '@/lib/ie-correo';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ijqalxopeqyqfzwpfmfj.supabase.co';
const SUPABASE_ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlqcWFseG9wZXF5cWZ6d3BmbWZqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU2OTk3ODksImV4cCI6MjEwMTI3NTc4OX0.aBusNxkym2JqjXRaKtgHPA-K1cywsb4CqK9NCRvpRw0';

// Envia (o reenvia) el correo de confirmacion de una inscripcion.
// - Publico: solo funciona hasta 2 horas despues de inscribirse y no repite si ya se envio (lo controla la base de datos).
// - Personal con sesion (Authorization: Bearer <token>): puede reenviar cuando quiera con "forzar".
export async function POST(request: NextRequest) {
  // Al pegar la clave en Cloudflare a veces quedan espacios, saltos de linea o comillas
  const apiKey = (process.env.RESEND_API_KEY || '').trim().replace(/^["']+|["']+$/g, '').trim();
  if (!apiKey) return NextResponse.json({ error: 'El envío de correos no está configurado.' }, { status: 503 });

  let codigo = ''; let forzar = false;
  try {
    const b = await request.json();
    codigo = String(b?.codigo || '').trim().toUpperCase().slice(0, 40);
    forzar = b?.forzar === true;
  } catch { /* cuerpo invalido */ }
  if (!codigo) return NextResponse.json({ error: 'Falta el código.' }, { status: 400 });

  const auth = request.headers.get('authorization') || '';
  const esPersonal = /^Bearer\s+\S+/.test(auth);
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: esPersonal ? { headers: { Authorization: auth } } : undefined,
  });

  const { data, error } = await supabase.rpc('ie_datos_correo', { p_codigo: codigo });
  if (error || !data) return NextResponse.json({ error: 'No se encontró la inscripción.' }, { status: 404 });
  const d = data as DatosCorreo;
  if (d.email_enviado && !(esPersonal && forzar)) return NextResponse.json({ ok: true, yaEnviado: true });

  const origen = new URL(request.url).origin;
  const { asunto, html } = construirCorreo(d, origen);
  const desde = process.env.EMAIL_FROM || 'inscripciones@raceclubhub.com';

  let resp: Response;
  try {
    resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ from: `${nombreRemitente(d.evento)} <${desde}>`, to: [d.email], subject: asunto, html }),
    });
  } catch {
    return NextResponse.json({ error: 'No se pudo contactar el servicio de correo.' }, { status: 502 });
  }
  if (!resp.ok) {
    const texto = await resp.text().catch(() => '');
    console.error('Resend error', resp.status, texto);
    // El motivo exacto solo se muestra al personal con sesion
    let motivo = '';
    try { motivo = String((JSON.parse(texto) as { message?: string }).message || ''); } catch { motivo = texto.slice(0, 200); }
    return NextResponse.json(
      { error: 'El servicio de correo rechazó el envío.', ...(esPersonal ? { detalle: `Resend ${resp.status}: ${motivo}` } : {}) },
      { status: 502 },
    );
  }
  await supabase.rpc('ie_marcar_email', { p_codigo: codigo, p_ok: true });
  return NextResponse.json({ ok: true });
}

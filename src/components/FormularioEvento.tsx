'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import QRCode from 'react-qr-code';
import { CANTONES_POR_PROVINCIA, getCantones } from '@/lib/cantones';
import {
  cargarEventoPublico, categoriasElegibles, edadCompetitiva, enviarInscripcion, formatoColones, nombreCategoria,
  NACIONALIDADES, PARENTESCOS, pedirCorreoConfirmacion, subirComprobante, TIPOS_IDENTIFICACION, TIPOS_LICENCIA,
  type EstadoCorreo, type EventoPublico, type ResultadoInscripcion,
} from '@/lib/ie-publico';
import { pareceCorreo, sanitizeApellido, sanitizeCedulaSmart, sanitizeNombre } from '@/lib/sanitize';
import { Campo, inputCls, Seccion } from '@/components/admin/ui';

type Metodo = 'Tarjeta' | 'Sinpe' | 'Efectivo';

const VACIO = {
  modalidad_id: '', categoria_id: '', nacionalidad: 'Nacional', tipo_identificacion: 'Cédula física', numero_identificacion: '',
  nombre: '', primer_apellido: '', segundo_apellido: '', celular: '', email: '', email2: '', fecha_nacimiento: '', genero: '',
  provincia: '', canton: '', equipo: '', tipo_licencia: '', uci_id: '', talla_camiseta: '',
  beneficiario_nombre: '', beneficiario_cedula: '', beneficiario_telefono: '', beneficiario_parentesco: '',
  requiere_factura: false, factura_nombre: '', factura_cedula: '', factura_email: '',
};

function fechasTexto(ini: string | null, fin: string | null): string {
  if (!ini) return '';
  const f = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString('es-CR', { day: 'numeric', month: 'long', year: 'numeric' });
  return fin && fin !== ini ? `${f(ini)} al ${f(fin)}` : f(ini);
}

export default function FormularioEvento({ slug }: { slug: string }) {
  const [datos, setDatos] = useState<EventoPublico | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState('');
  const [f, setF] = useState(VACIO);
  const [metodo, setMetodo] = useState<Metodo | ''>('');
  const [comprobante, setComprobante] = useState<File | null>(null);
  const [acepta, setAcepta] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const subido = useRef<{ archivo: File; ruta: string } | null>(null);
  const [error, setError] = useState('');
  const [listo, setListo] = useState<{ r: ResultadoInscripcion; metodo: Metodo; link: string } | null>(null);
  const [correo, setCorreo] = useState<EstadoCorreo>('enviando');
  const set = <K extends keyof typeof VACIO>(k: K, v: (typeof VACIO)[K]) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    (async () => {
      const r = await cargarEventoPublico(slug);
      setDatos(r.datos); setErrorCarga(r.error); setCargando(false);
    })();
  }, [slug]);

  const ev = datos?.evento;
  const mods = useMemo(() => {
    if (!datos) return [];
    const ahora = Date.now();
    return datos.modalidades.map((m) => {
      const lleno = m.cupo !== null && (datos.cupos.modalidades[m.id] || 0) >= m.cupo;
      const cerrada = !m.abierta || (m.cierre_at !== null && new Date(m.cierre_at).getTime() <= ahora);
      return { m, lleno, cerrada };
    });
  }, [datos]);

  if (cargando) return <Contenedor><p className="text-sm text-slate-500">Cargando...</p></Contenedor>;
  if (errorCarga) return <Contenedor><p className="text-red-700">{errorCarga}</p></Contenedor>;
  if (!datos || !ev) {
    return (
      <Contenedor>
        <h1 className="text-2xl font-bold text-slate-900">Evento no encontrado</h1>
        <p className="mt-2 text-slate-600">El enlace no corresponde a ningún evento con inscripciones disponibles.</p>
        <Link href="/" className="mt-4 inline-block text-sm font-semibold text-blue-700 underline">Ver eventos</Link>
      </Contenedor>
    );
  }

  const cerradoEvento = !ev.abierto || (ev.cierre_at !== null && new Date(ev.cierre_at).getTime() <= Date.now());
  const c = ev.campos;
  const mod = datos.modalidades.find((m) => m.id === f.modalidad_id) || null;
  const edad = f.fecha_nacimiento ? edadCompetitiva(f.fecha_nacimiento, ev.anio_competitivo) : null;
  const elegibles = mod && f.genero && f.fecha_nacimiento ? categoriasElegibles(datos.categorias, mod.id, f.genero, edad) : [];
  const catSel = datos.categorias.find((x) => x.id === f.categoria_id) || null;
  const catSelValida = !!catSel && elegibles.some((x) => x.id === catSel.id);
  const pagos = ev.pagos;
  const necesitaResponsable = c.pide_beneficiario || !!mod?.es_menores;
  const esNacional = f.nacionalidad === 'Nacional';
  const metodosActivos: Metodo[] = [
    ...(pagos.efectivo.activo ? (['Efectivo'] as Metodo[]) : []),
    ...(pagos.sinpe.activo ? (['Sinpe'] as Metodo[]) : []),
    ...(pagos.tarjeta.activo && catSel?.link_tarjeta ? (['Tarjeta'] as Metodo[]) : []),
  ];

  if (listo) return <Confirmacion ev={ev} r={listo.r} metodo={listo.metodo} link={listo.link} correo={correo} email={f.email} />;

  function validar(): string {
    if (!mod) return 'Elige una modalidad.';
    if (!f.nombre.trim() || !f.primer_apellido.trim()) return 'Escribe tu nombre y primer apellido.';
    if (!f.numero_identificacion.trim()) return 'Escribe tu número de identificación.';
    if (esNacional && f.tipo_identificacion === 'Cédula física' && f.numero_identificacion.length !== 9) return 'La cédula física debe tener 9 dígitos.';
    if (esNacional && f.tipo_identificacion === 'Cédula jurídica' && f.numero_identificacion.length !== 10) return 'La cédula jurídica debe tener 10 dígitos.';
    if (!pareceCorreo(f.email)) return 'Escribe un correo electrónico válido.';
    if (f.email.trim().toLowerCase() !== f.email2.trim().toLowerCase()) return 'Los dos correos no coinciden.';
    if (f.celular.replace(/\D/g, '').length < 8) return 'Escribe un número de celular válido.';
    if (!f.fecha_nacimiento) return 'Escribe tu fecha de nacimiento.';
    if (!f.genero) return 'Elige tu género.';
    if (c.pide_ubicacion && esNacional && (!f.provincia || !f.canton)) return 'Elige provincia y cantón.';
    if (c.pide_licencia && !f.tipo_licencia) return 'Elige el tipo de licencia.';
    if (c.pide_licencia && f.tipo_licencia === 'Anual' && !f.uci_id.trim()) return 'Escribe tu UCI ID.';
    if (c.pide_talla && !f.talla_camiseta) return 'Elige la talla de camiseta.';
    if (necesitaResponsable) {
      if (!f.beneficiario_nombre.trim() || !f.beneficiario_telefono.trim() || !f.beneficiario_parentesco) {
        return mod?.es_menores ? 'Completa los datos de la persona responsable.' : 'Completa los datos de contacto de emergencia.';
      }
      if (pareceCorreo(f.beneficiario_cedula)) return 'En la cédula del contacto escribe solo el número, no un correo.';
      if (mod?.es_menores && !f.beneficiario_cedula.trim()) return 'Escribe la cédula de la persona responsable.';
      const mismaCedula = (a: string, b: string) => a.trim() !== '' && a.trim().toUpperCase() === b.trim().toUpperCase();
      if (mismaCedula(f.beneficiario_cedula, f.numero_identificacion)) {
        return mod?.es_menores
          ? 'La cédula de la persona responsable no puede ser la misma que la del participante.'
          : 'La cédula del contacto de emergencia no puede ser la misma que la tuya. Escribe la de otra persona.';
      }
      if (f.beneficiario_telefono.replace(/\D/g, '') !== '' && f.beneficiario_telefono.replace(/\D/g, '') === f.celular.replace(/\D/g, '')) {
        return 'El teléfono del contacto de emergencia no puede ser el mismo que tu celular. Escribe el de otra persona.';
      }
    }
    if (!catSel || !catSelValida) return 'Elige una categoría.';
    if (f.requiere_factura && (!f.factura_nombre.trim() || !f.factura_cedula.trim() || !pareceCorreo(f.factura_email))) return 'Completa los datos de factura.';
    if (!metodo) return 'Elige una forma de pago.';
    if (metodo === 'Sinpe' && !comprobante) return 'Adjunta el comprobante de SINPE.';
    if (!acepta) return 'Debes aceptar los términos y condiciones.';
    return '';
  }

  async function enviar() {
    setError('');
    const msg = validar();
    if (msg) { setError(msg); return; }
    if (!ev || !mod || !catSel || !metodo) return;
    setEnviando(true);
    try {
      let comprobanteRuta = '';
      if (metodo === 'Sinpe' && comprobante) {
        if (subido.current && subido.current.archivo === comprobante) {
          comprobanteRuta = subido.current.ruta; // ya se subio en un intento anterior
        } else {
          const up = await subirComprobante(ev.slug, comprobante);
          if (up.error) { setError(up.error); return; }
          comprobanteRuta = up.ruta;
          subido.current = { archivo: comprobante, ruta: up.ruta };
        }
      }
      const payload: Record<string, unknown> = {
        evento_id: ev.id, modalidad_id: mod.id, categoria_id: catSel.id, categoria_nombre: nombreCategoria(catSel, f.genero),
        nacionalidad: f.nacionalidad, tipo_identificacion: f.tipo_identificacion, numero_identificacion: f.numero_identificacion.trim(),
        nombre: f.nombre.trim(), primer_apellido: f.primer_apellido.trim(), segundo_apellido: f.segundo_apellido.trim(),
        celular: f.celular.trim(), email: f.email.trim(), fecha_nacimiento: f.fecha_nacimiento, genero: f.genero,
        provincia: f.provincia, canton: f.canton, equipo: f.equipo.trim(), tipo_licencia: f.tipo_licencia, uci_id: f.uci_id.trim(),
        talla_camiseta: f.talla_camiseta, beneficiario_nombre: f.beneficiario_nombre.trim(), beneficiario_cedula: f.beneficiario_cedula.trim(),
        beneficiario_telefono: f.beneficiario_telefono.trim(), beneficiario_parentesco: f.beneficiario_parentesco,
        metodo_pago: metodo, comprobante_url: comprobanteRuta,
        requiere_factura: f.requiere_factura, factura_nombre: f.factura_nombre.trim(), factura_cedula: f.factura_cedula.trim(), factura_email: f.factura_email.trim(),
      };
      // Tarjeta con confirmacion automatica: se paga primero y se inscribe al volver (/pago-exitoso)
      if (metodo === 'Tarjeta' && pagos.tarjeta.auto_confirmar) {
        sessionStorage.setItem('ie_pendiente', JSON.stringify({ slug: ev.slug, payload }));
        window.location.href = catSel.link_tarjeta;
        return;
      }
      const r = await enviarInscripcion(payload);
      if (r.error || !r.ok) { setError(r.error); return; }
      setListo({ r: r.ok, metodo, link: metodo === 'Tarjeta' ? catSel.link_tarjeta : '' });
      setCorreo('enviando');
      pedirCorreoConfirmacion(r.ok.codigo).then(setCorreo);
      window.scrollTo({ top: 0 });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Contenedor>
      <header className="mb-6">
        <div className="flex items-start gap-4">
          {ev.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={ev.logo_url} alt="" className="h-20 w-20 rounded-lg object-contain" />
          )}
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{ev.nombre}</h1>
            <p className="text-sm text-slate-600">{[ev.tipo_evento, fechasTexto(ev.fecha_inicio, ev.fecha_fin), ev.lugar].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
        {ev.descripcion && <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{ev.descripcion}</p>}
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold">
          {ev.campos.lista_publica !== 'no' && <Link href={`/e/${ev.slug}/inscritos`} className="text-blue-700 underline">Ver quiénes ya se inscribieron</Link>}
          <Link href="/mi-inscripcion" className="text-blue-700 underline">¿Ya te inscribiste? Consulta tu inscripción</Link>
        </div>
      </header>

      {cerradoEvento ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900">Las inscripciones de este evento están cerradas.</div>
      ) : (
        <form className="space-y-5" onChange={() => { if (error) setError(''); }} onSubmit={(e) => { e.preventDefault(); enviar(); }}>
          <Seccion titulo="1. Modalidad">
            {mods.length === 0 && <p className="text-sm text-slate-600">Este evento todavía no tiene modalidades disponibles.</p>}
            <div className="space-y-2">
              {mods.map(({ m, lleno, cerrada }) => {
                const bloqueada = lleno || cerrada;
                return (
                  <label key={m.id} className={`flex items-start gap-3 rounded-lg border p-3 ${f.modalidad_id === m.id ? 'border-blue-500 bg-blue-50' : 'border-slate-200'} ${bloqueada ? 'opacity-60' : 'cursor-pointer'}`}>
                    <input type="radio" name="modalidad" disabled={bloqueada} checked={f.modalidad_id === m.id}
                      onChange={() => setF((p) => ({ ...p, modalidad_id: m.id, categoria_id: '' }))} className="mt-1" />
                    <span>
                      <span className="block font-semibold text-slate-900">{m.nombre}</span>
                      {m.descripcion && <span className="block text-sm text-slate-600">{m.descripcion}</span>}
                      {lleno && <span className="block text-xs font-semibold text-red-700">Cupo lleno</span>}
                      {!lleno && cerrada && <span className="block text-xs font-semibold text-amber-800">Inscripciones cerradas</span>}
                    </span>
                  </label>
                );
              })}
            </div>
            {mod?.es_menores && <p className="mt-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-900">Esta modalidad es para menores de edad. Más abajo vas a poner los datos de la persona responsable.</p>}
          </Seccion>

          {mod && (
            <>
              <Seccion titulo="2. Datos personales">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Campo etiqueta="Nacionalidad *">
                    <select className={inputCls} value={f.nacionalidad} onChange={(e) => setF((p) => ({ ...p, nacionalidad: e.target.value, numero_identificacion: '', tipo_identificacion: e.target.value === 'Nacional' ? 'Cédula física' : 'Pasaporte' }))}>
                      {NACIONALIDADES.map((n) => <option key={n}>{n}</option>)}
                    </select>
                  </Campo>
                  <Campo etiqueta="Tipo de identificación *">
                    <select className={inputCls} value={f.tipo_identificacion} onChange={(e) => setF((p) => ({ ...p, tipo_identificacion: e.target.value, numero_identificacion: '' }))}>
                      {TIPOS_IDENTIFICACION.map((t) => <option key={t}>{t}</option>)}
                    </select>
                  </Campo>
                  <Campo etiqueta="Número de identificación *" ayuda={esNacional && f.tipo_identificacion === 'Cédula física' ? '9 dígitos, sin guiones' : esNacional && f.tipo_identificacion === 'Cédula jurídica' ? '10 dígitos' : 'Letras y números'}>
                    <input className={inputCls} value={f.numero_identificacion} inputMode={esNacional ? 'numeric' : 'text'}
                      maxLength={esNacional ? (f.tipo_identificacion === 'Cédula jurídica' ? 10 : 9) : 20}
                      onChange={(e) => set('numero_identificacion', esNacional ? e.target.value.replace(/\D/g, '') : e.target.value.replace(/[^A-Za-z0-9]/g, ''))} />
                  </Campo>
                  <Campo etiqueta="Fecha de nacimiento *">
                    <input type="date" className={inputCls} value={f.fecha_nacimiento} onChange={(e) => setF((p) => ({ ...p, fecha_nacimiento: e.target.value, categoria_id: '' }))} />
                  </Campo>
                  <Campo etiqueta="Nombre *"><input className={inputCls} value={f.nombre} onChange={(e) => set('nombre', sanitizeNombre(e.target.value))} /></Campo>
                  <Campo etiqueta="Primer apellido *"><input className={inputCls} value={f.primer_apellido} onChange={(e) => set('primer_apellido', sanitizeApellido(e.target.value))} /></Campo>
                  <Campo etiqueta="Segundo apellido"><input className={inputCls} value={f.segundo_apellido} onChange={(e) => set('segundo_apellido', sanitizeApellido(e.target.value))} /></Campo>
                  <Campo etiqueta="Género *">
                    <select className={inputCls} value={f.genero} onChange={(e) => setF((p) => ({ ...p, genero: e.target.value, categoria_id: '' }))}>
                      <option value="">Seleccionar...</option><option value="M">Masculino</option><option value="F">Femenino</option>
                    </select>
                  </Campo>
                  <Campo etiqueta="Correo electrónico *"><input type="email" className={inputCls} value={f.email} onChange={(e) => set('email', e.target.value.trim())} /></Campo>
                  <Campo etiqueta="Confirmar correo *"><input type="email" className={inputCls} value={f.email2} onChange={(e) => set('email2', e.target.value.trim())} /></Campo>
                  <Campo etiqueta="Celular *"><input type="tel" className={inputCls} value={f.celular} onChange={(e) => set('celular', e.target.value.replace(/[^\d+\-\s]/g, '').slice(0, 20))} /></Campo>
                  {c.pide_equipo && <Campo etiqueta="Equipo o club"><input className={inputCls} value={f.equipo} maxLength={60} onChange={(e) => set('equipo', e.target.value)} /></Campo>}
                  {c.pide_ubicacion && esNacional && (
                    <>
                      <Campo etiqueta="Provincia *">
                        <select className={inputCls} value={f.provincia} onChange={(e) => setF((p) => ({ ...p, provincia: e.target.value, canton: '' }))}>
                          <option value="">Seleccionar...</option>
                          {Object.keys(CANTONES_POR_PROVINCIA).map((p) => <option key={p}>{p}</option>)}
                        </select>
                      </Campo>
                      <Campo etiqueta="Cantón *">
                        <select className={inputCls} value={f.canton} disabled={!f.provincia} onChange={(e) => set('canton', e.target.value)}>
                          <option value="">Seleccionar...</option>
                          {getCantones(f.provincia).map((k) => <option key={k}>{k}</option>)}
                        </select>
                      </Campo>
                    </>
                  )}
                  {c.pide_licencia && (
                    <>
                      <Campo etiqueta="Tipo de licencia *">
                        <select className={inputCls} value={f.tipo_licencia} onChange={(e) => setF((p) => ({ ...p, tipo_licencia: e.target.value, uci_id: '' }))}>
                          <option value="">Seleccionar...</option>
                          {TIPOS_LICENCIA.map((t) => <option key={t}>{t}</option>)}
                        </select>
                      </Campo>
                      {f.tipo_licencia === 'Anual' && (
                        <Campo etiqueta="UCI ID *"><input className={inputCls} inputMode="numeric" value={f.uci_id} onChange={(e) => set('uci_id', e.target.value.replace(/\D/g, '').slice(0, 11))} /></Campo>
                      )}
                    </>
                  )}
                  {c.pide_talla && (
                    <Campo etiqueta="Talla de camiseta *">
                      <select className={inputCls} value={f.talla_camiseta} onChange={(e) => set('talla_camiseta', e.target.value)}>
                        <option value="">Seleccionar...</option>
                        {c.tallas.map((t) => <option key={t}>{t}</option>)}
                      </select>
                    </Campo>
                  )}
                </div>
              </Seccion>

              {necesitaResponsable && (
                <Seccion titulo={mod.es_menores ? '3. Persona responsable' : '3. Contacto de emergencia'}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Campo etiqueta="Nombre completo *"><input className={inputCls} value={f.beneficiario_nombre} maxLength={60} onChange={(e) => set('beneficiario_nombre', e.target.value)} /></Campo>
                    <Campo etiqueta={mod.es_menores ? 'Cédula *' : 'Cédula'}><input className={inputCls} value={f.beneficiario_cedula} onChange={(e) => set('beneficiario_cedula', sanitizeCedulaSmart(e.target.value))} /></Campo>
                    <Campo etiqueta="Teléfono *"><input type="tel" className={inputCls} value={f.beneficiario_telefono} onChange={(e) => set('beneficiario_telefono', e.target.value.replace(/[^\d+\-\s]/g, '').slice(0, 20))} /></Campo>
                    <Campo etiqueta="Parentesco *">
                      <select className={inputCls} value={f.beneficiario_parentesco} onChange={(e) => set('beneficiario_parentesco', e.target.value)}>
                        <option value="">Seleccionar...</option>
                        {PARENTESCOS.map((p) => <option key={p}>{p}</option>)}
                      </select>
                    </Campo>
                  </div>
                </Seccion>
              )}

              <Seccion titulo={`${necesitaResponsable ? 4 : 3}. Categoría`}>
                {!f.genero || !f.fecha_nacimiento ? (
                  <p className="text-sm text-slate-600">Completa tu género y fecha de nacimiento para ver las categorías que te corresponden.</p>
                ) : elegibles.length === 0 ? (
                  <p className="text-sm text-red-700">No hay categorías disponibles para tu edad y género en esta modalidad.</p>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-slate-500">Edad competitiva: {edad} años (año {ev.anio_competitivo} menos tu año de nacimiento).</p>
                    {elegibles.map((x) => {
                      const lleno = x.cupo !== null && (datos.cupos.categorias[x.id] || 0) >= x.cupo;
                      return (
                        <label key={x.id} className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${f.categoria_id === x.id ? 'border-blue-500 bg-blue-50' : 'border-slate-200'} ${lleno ? 'opacity-60' : 'cursor-pointer'}`}>
                          <span className="flex items-center gap-3">
                            <input type="radio" name="categoria" disabled={lleno} checked={f.categoria_id === x.id} onChange={() => { set('categoria_id', x.id); setMetodo(''); }} />
                            <span>
                              <span className="block font-semibold text-slate-900">{nombreCategoria(x, f.genero)}</span>
                              {(x.edad_min !== null || x.edad_max !== null) && <span className="block text-xs text-slate-500">{x.edad_min ?? 0} a {x.edad_max ?? '+'} años</span>}
                              {lleno && <span className="block text-xs font-semibold text-red-700">Cupo lleno</span>}
                            </span>
                          </span>
                          <span className="font-bold text-slate-900">{formatoColones(x.precio)}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </Seccion>

              {catSelValida && (
                <>
                  {c.pide_factura && (
                    <Seccion titulo={`${necesitaResponsable ? 5 : 4}. Factura electrónica`}>
                      <label className="flex items-center gap-2 text-sm text-slate-800">
                        <input type="checkbox" checked={f.requiere_factura} onChange={(e) => set('requiere_factura', e.target.checked)} /> Necesito factura electrónica
                      </label>
                      {f.requiere_factura && (
                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                          <Campo etiqueta="Nombre o razón social *"><input className={inputCls} value={f.factura_nombre} maxLength={80} onChange={(e) => set('factura_nombre', e.target.value)} /></Campo>
                          <Campo etiqueta="Cédula *"><input className={inputCls} value={f.factura_cedula} onChange={(e) => set('factura_cedula', sanitizeCedulaSmart(e.target.value))} /></Campo>
                          <Campo etiqueta="Correo para la factura *"><input type="email" className={inputCls} value={f.factura_email} onChange={(e) => set('factura_email', e.target.value.trim())} /></Campo>
                        </div>
                      )}
                    </Seccion>
                  )}

                  <Seccion titulo={`${5 + (necesitaResponsable ? 1 : 0) - (c.pide_factura ? 0 : 1)}. Pago`} descripcion={`Total a pagar: ${formatoColones(catSel!.precio)}`}>
                    {metodosActivos.length === 0 ? (
                      <p className="text-sm text-red-700">Este evento no tiene formas de pago disponibles para esta categoría. Contacta a la organización.</p>
                    ) : (
                      <div className="space-y-2">
                        {metodosActivos.map((m) => (
                          <label key={m} className={`flex items-start gap-3 rounded-lg border p-3 ${metodo === m ? 'border-blue-500 bg-blue-50' : 'border-slate-200'} cursor-pointer`}>
                            <input type="radio" name="metodo" className="mt-1" checked={metodo === m} onChange={() => setMetodo(m)} />
                            <span>
                              <span className="block font-semibold text-slate-900">{m === 'Sinpe' ? 'SINPE Móvil' : m === 'Tarjeta' ? 'Tarjeta' : 'Efectivo'}</span>
                              <InstruccionesPago ev={ev} m={m} />
                            </span>
                          </label>
                        ))}
                      </div>
                    )}
                    {metodo === 'Sinpe' && (
                      <div className="mt-4">
                        <Campo etiqueta="Comprobante de SINPE *" ayuda="Imagen o PDF, máximo 5 MB.">
                          <input type="file" accept="image/*,application/pdf" className={inputCls} onChange={(e) => setComprobante(e.target.files?.[0] || null)} />
                        </Campo>
                      </div>
                    )}
                  </Seccion>

                  <Seccion titulo="Términos y condiciones">
                    {ev.terminos && <div className="max-h-48 overflow-y-auto whitespace-pre-line rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">{ev.terminos}</div>}
                    <label className="mt-3 flex items-start gap-2 text-sm font-medium text-slate-800">
                      <input type="checkbox" className="mt-1" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} />
                      <span>{ev.terminos ? 'He leído y acepto los términos y condiciones.' : 'Confirmo que los datos son correctos y acepto participar bajo mi responsabilidad.'}</span>
                    </label>
                  </Seccion>
                </>
              )}
            </>
          )}

          {error && <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
          {mod && (
            <button type="submit" disabled={enviando} className="w-full rounded-xl bg-blue-600 px-4 py-3 text-base font-bold text-white hover:bg-blue-700 disabled:opacity-50">
              {enviando ? 'Enviando...' : metodo === 'Tarjeta' && pagos.tarjeta.auto_confirmar ? 'Continuar al pago' : 'Inscribirme'}
            </button>
          )}
        </form>
      )}
    </Contenedor>
  );
}

function Contenedor({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto max-w-3xl px-4 py-8">{children}</main>;
}

function InstruccionesPago({ ev, m }: { ev: NonNullable<EventoPublico['evento']>; m: Metodo }) {
  const p = ev.pagos;
  if (m === 'Sinpe') {
    return (
      <span className="block text-sm text-slate-600">
        Número: <b>{p.sinpe.numero}</b>{p.sinpe.nombre ? ` a nombre de ${p.sinpe.nombre}` : ''}. {p.sinpe.instrucciones}
      </span>
    );
  }
  if (m === 'Efectivo') return <span className="block text-sm text-slate-600">{p.efectivo.instrucciones || 'Pagas en efectivo según indique la organización.'}</span>;
  return <span className="block text-sm text-slate-600">{p.tarjeta.instrucciones || 'Pagas con tarjeta en un enlace seguro.'}</span>;
}

export function Confirmacion({ ev, r, metodo, link, correo, email }: { ev: EventoPublico['evento']; r: ResultadoInscripcion; metodo: Metodo; link: string; correo?: EstadoCorreo; email?: string }) {
  const p = ev.pagos;
  return (
    <Contenedor>
      <div className="rounded-2xl border border-green-300 bg-green-50 p-6">
        <h1 className="text-2xl font-bold text-green-900">¡Inscripción registrada!</h1>
        <p className="mt-1 text-sm text-green-900">{ev.nombre}</p>
        <div className="mt-4 rounded-xl bg-white p-4 text-center">
          <p className="text-xs uppercase tracking-wide text-slate-500">Tu código</p>
          <p className="text-3xl font-bold tracking-wider text-slate-900">{r.codigo}</p>
          <div className="mx-auto mt-3 w-fit rounded-lg bg-white p-2"><QRCode value={r.codigo} size={150} /></div>
          <p className="mt-1 text-sm text-slate-600">Guárdalo o toma captura de pantalla: este código QR lo escanean en el check-in del evento.</p>
        </div>
        <p className="mt-4 text-sm text-slate-800">Monto: <b>{formatoColones(r.monto)}</b> · Estado del pago: <b>{r.estado_pago === 'confirmado' ? 'Confirmado' : 'Pendiente de confirmar'}</b></p>
        {r.estado_pago !== 'confirmado' && (
          <div className="mt-3 rounded-lg bg-white p-3 text-sm text-slate-700">
            {metodo === 'Sinpe' && <>Recibimos tu comprobante. La organización confirmará tu pago. SINPE: <b>{p.sinpe.numero}</b>.</>}
            {metodo === 'Efectivo' && <>{p.efectivo.instrucciones || 'Paga en efectivo según indique la organización.'} Tu inscripción queda pendiente hasta que se confirme el pago.</>}
            {metodo === 'Tarjeta' && link && (
              <>
                Tu inscripción quedó pendiente hasta completar el pago.
                <a href={link} target="_blank" rel="noopener noreferrer" className="mt-3 block rounded-lg bg-blue-600 px-4 py-2 text-center font-semibold text-white">Pagar con tarjeta</a>
              </>
            )}
          </div>
        )}
        {correo === 'enviando' && <p className="mt-3 text-sm text-slate-600">Enviando la confirmación a tu correo...</p>}
        {correo === 'ok' && <p className="mt-3 text-sm text-green-800">Te enviamos la confirmación a {email || 'tu correo'}. Si no la ves, revisa la carpeta de spam.</p>}
        {correo === 'fallo' && <p className="mt-3 text-sm text-amber-800">No pudimos enviar el correo ahora. No te preocupes: tu inscripción está registrada. Guarda tu código.</p>}
        <div className="mt-4 flex flex-wrap gap-4 text-sm">
          <Link href={`/mi-inscripcion?codigo=${encodeURIComponent(r.codigo)}`} className="font-semibold text-blue-700 underline">Ver mi inscripción</Link>
          {ev.campos.lista_publica !== 'no' && <Link href={`/e/${ev.slug}/inscritos`} className="font-semibold text-blue-700 underline">Ver lista de inscritos</Link>}
        </div>
        <Link href="/" className="mt-5 inline-block text-sm font-semibold text-blue-700 underline">Volver al inicio</Link>
      </div>
    </Contenedor>
  );
}

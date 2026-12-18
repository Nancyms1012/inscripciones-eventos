# inscripciones-eventos (Nancy / Nancyms1012)

Al empezar una sesion sobre este proyecto, leer primero `HANDOFF.md` y `README.md`.

- App Next.js (con servidor) para inscripciones a cualquier evento; datos en el Supabase de La Copa con tablas `ie_*` y RLS.
- NO tocar `formulario-inscripciones` (La Copa, en produccion). Este repo es la version generica.
- Todo lo especifico de un evento (categorias, precios, pagos, textos) debe ser configurable desde el admin, nunca escrito en el codigo.
- Pagos configurables por evento: efectivo, SINPE y tarjeta (enlaces de la cuenta que se configure).
- UI en español. Nancy no instala software; recarga con Ctrl+Shift+R.
- Seguridad: el publico solo usa la funcion `ie_inscribir` y lecturas publicas; el personal entra con login y rol (`ie_admins`).
- El SQL lo corre Nancy a mano en el SQL Editor; guardarlo en `supabase/`.

## Estado (dic 2026)
- Produccion: https://inscripciones-eventos.nancy-ms10.workers.dev (Cloudflare Worker con OpenNext; build `npx opennextjs-cloudflare build`, deploy `npx opennextjs-cloudflare deploy`). Si los push dejan de publicar: Settings > Build > Disconnect y reconectar el repo (asi se arreglo). Verificar con curl a /mi-inscripcion (200).
- Hecho: admin de eventos, modalidades y categorias; formulario publico /e/[slug] (categoria por edad y genero, validaciones de cedula/telefono del contacto); pagos efectivo, SINPE con comprobante y tarjeta por enlace; admin de inscritos (filtros, edicion, confirmar pago, CSV, resumen, mapa); check-in con QR; correo con Resend; /mi-inscripcion; lista publica.
- Decisiones de Nancy: SIN boxes, DNS ni jueces. Personal de recepcion entra con login (rol operador en ie_admins).
- Pendiente: confirmar que el correo llegue (secreto RESEND_API_KEY ya esta; si falla, el admin muestra el motivo de Resend); probar la camara del check-in en un celular real; subdominio propio; consolidado entre fechas e historico; borrar referencia-lacopa/.
- Trampas: fechas de cierre automatico vencidas cierran el evento (usar Quitar en el editor); pruebas visuales con navegador local en /inner_container/opt/playwright (ver HANDOFF); mover src/app/api antes de `EXPORT_ESTATICO=1`.

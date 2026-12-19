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
- Probado de punta a punta con datos reales (dic 2026): inscripcion, correo (Resend), pago, check-in (camara incluida, Nancy lo hizo manual la primera vez) y Mi inscripcion por codigo y por cedula. Subdominio: https://inscripciones-eventos.raceclubhub.com
- Pendiente opcional: borrar referencia-lacopa/, crear el primer evento real, dar de alta operadores de recepcion, consolidado entre fechas.
- Si el correo falla: el admin (Ver inscritos > detalle > Enviar correo) muestra el motivo de Resend. Una vez fue clave invalida; se arreglo creando una clave nueva (Sending access, dominio raceclubhub.com) y cargandola como Secret RESEND_API_KEY.
- Trampas: fechas de cierre automatico vencidas cierran el evento (usar Quitar en el editor); pruebas visuales con navegador local en /inner_container/opt/playwright (ver HANDOFF); mover src/app/api antes de `EXPORT_ESTATICO=1`.

## Permisos por evento (dic 2026)
- Cada organizador/operador/juez ve SOLO los eventos que la administradora le asigna (tabla ie_evento_staff, seccion "5. Equipo del evento" del editor). Solo la administradora (ie_admins.rol = admin) crea y borra eventos. Ver HANDOFF.md, seccion "Permisos por evento".
- Para activar en la base real hay que ejecutar de nuevo supabase/ie_schema.sql.

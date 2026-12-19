# HANDOFF - inscripciones-eventos

Usuaria: Nancy (Nancyms1012). UI en español, no instala software, publica por git push / dashboards.
Repo: Nancyms1012/inscripciones-eventos (rama main). Proyecto de Supabase: `ijqalxopeqyqfzwpfmfj` (el de La Copa).

## Objetivo (pedido de Nancy)
Copia de `formulario-inscripciones` (La Copa) que funcione igual pero **para cualquier evento**:
- Sin la cuenta de Tilopay de La Copa: los pagos son **configurables por evento** (efectivo, SINPE, tarjeta con enlaces de la cuenta que se configure).
- Se agrega **tipo de evento**. En el admin se carga el evento y ahí se agregan sus categorías.
- Debe incluir: formulario completo, check-in y admin.
- Datos en el mismo Supabase de La Copa, sin mezclar (tablas `ie_*`).
- La app de La Copa (`formulario-inscripciones`, inscripciones.raceclubhub.com) NO se toca; sigue en producción.

## Diseño de datos (supabase/ie_schema.sql)
`ie_eventos` (slug, tipo_evento, fechas, anio_competitivo, publicado, abierto, cierre_at, `pagos` jsonb, `campos` jsonb, terminos, `dias` jsonb) ->
`ie_modalidades` (nombre, cupo, abierta, dias[], una_por_persona, es_menores) -> `ie_categorias` (genero M/F/FM, edad_min/max, precio, link_tarjeta, cupo, sufijo_genero) ->
`ie_inscripciones` (+ `ie_checkins` por dia). Personal: `ie_admins` (rol admin / operador / juez).
- RLS activo. El publico (anon) solo lee eventos publicados y se inscribe con la funcion `ie_inscribir(jsonb)` (valida cierre, cupos, duplicados y calcula el monto en el servidor). Otras funciones publicas: `ie_cupos`, `ie_mi_inscripcion`, `ie_lista_publica`, `ie_datos_correo`, `ie_marcar_email`.
- Nadie con la llave publica puede leer cedulas/correos. El personal entra con login (Supabase Auth) y su rol en `ie_admins`.
- Comprobantes SINPE: bucket privado `ie-comprobantes` (sube el publico, ve el personal).
- El esquema se probo en un Postgres local (pglite) con roles simulados: reglas de seguridad, cupos, duplicados, cierre y precio no manipulable.
- Nancy corre el SQL a mano en el SQL Editor y crea su usuario en Authentication > Users (Auto Confirm), luego lo agrega a `ie_admins`.

## Avance
- [x] Repo creado y esquema SQL validado.
- [x] Admin: login, lista de eventos, editor de evento (datos, dias, pagos, campos del formulario), modalidades y categorias (incluye pegar lista desde Excel).
- [x] Formulario publico `/e/[slug]` (src/components/FormularioEvento.tsx, src/lib/ie-publico.ts): modalidad, datos, categoria por edad/genero (anio_competitivo), responsable si modalidad de menores, factura, terminos. Probado con Supabase simulado (Chromium local: ver pgtest/run_form.js).
- [x] Pago: efectivo, SINPE con comprobante (bucket ie-comprobantes, se guarda la ruta), tarjeta por enlace de la categoria (si no hay enlace, no se ofrece). Con auto_confirmar el retorno es /pago-exitoso (el proveedor debe redirigir ahi; no se verifica el pago). Falta probar contra la BD real.
- [x] Correo de confirmacion: `src/app/api/email/route.ts` + `src/lib/ie-correo.ts` (Resend; QR con api.qrserver.com; instrucciones de pago segun metodo; enlaces a mi-inscripcion y lista). Se envia solo al inscribirse; no repite si ya se envio (`email_enviado`); el personal puede reenviar (por persona y en lote, 600 ms entre envios). Variables en Cloudflare: **RESEND_API_KEY** (secreto, obligatoria) y EMAIL_FROM (opcional, defecto inscripciones@raceclubhub.com; dominio raceclubhub.com ya verificado en Resend). Requiere haber re-ejecutado supabase/ie_schema.sql (ie_datos_correo ahora devuelve email_enviado).
- [x] `/mi-inscripcion?codigo=` (consulta publica con QR) y `/e/[slug]/inscritos` (lista publica: solo nombre, categoria y equipo; se oculta si campos.lista_publica = 'no').
- NOTA pruebas visuales: `EXPORT_ESTATICO=1 npm run build` falla con la ruta /api/email; mover `src/app/api` fuera antes y devolverla despues.
- [x] Admin de inscripciones `/admin/inscritos?id=<evento>` (InscritosAdmin, DetalleInscripcion, ResumenInscritos, CantonesInscritos): tarjetas de totales, busqueda sin tildes, filtros (modalidad, categoria, pago, forma de pago, factura), confirmar/revertir pago, detalle con edicion (incluye cambio de categoria), comprobante SINPE por enlace temporal, eliminar (solo admin), exportar CSV (;, BOM), resumen por categoria con cobrado/por cobrar, mapa y cantones. Roles: admin todo; operador edita y confirma; juez solo lee. Probado con Supabase simulado (pgtest/run_insc.js). FALTA: reenviar correos (depende de M3b correo).
- [x] Check-in `/admin/checkin?id=<evento>` (CheckinAdmin.tsx): por dia del evento (respeta los dias de cada modalidad), escaner QR con camara (html5-qrcode) o codigo escrito, busqueda por nombre/identificacion/dorsal, avance por categoria, deshacer, confirmar pago desde recepcion, refresco cada 30 s, convive con otros dispositivos (unique inscripcion+dia). Requiere login (admin u operador; juez solo consulta). La confirmacion de inscripcion muestra un QR con el codigo. DECISION DE NANCY: NO se construyen boxes, DNS ni jueces. La camara NO se ha probado en un celular real.
- [ ] Consolidado entre fechas e historico automatico (pendiente heredado de La Copa).
- [x] Publicado en Cloudflare Workers: https://inscripciones-eventos.nancy-ms10.workers.dev (build `npx opennextjs-cloudflare build`, deploy `npx opennextjs-cloudflare deploy`, Next 16.5). Pendiente: subdominio propio y RESEND_API_KEY.

## Decisiones tomadas
- Tipo de evento: lista (Ciclismo de montaña/ruta, Atletismo, Triatlon, Natacion, Otro). Solo sugiere los datos que pide el formulario al crear el evento; todo es editable.
- Categorias: el admin las agrega por evento (una por una o pegando una lista). Una persona ve las categorias cuya edad y genero le corresponden (para "subir de categoria" se traslapan los rangos).
- Pago con tarjeta: no hay verificacion con el proveedor. Opcion por evento "confirmar al regresar del pago" (como La Copa) o confirmacion manual.

## Trampas
- Next.js 16 con servidor: NO usar `output: export` en produccion (rutas API de correo). `EXPORT_ESTATICO=1` solo para pruebas visuales.
- `referencia-lacopa/` esta excluida de `tsconfig.json`; borrar cuando todo este portado.
- node: `source /root/.nvm/nvm.sh`. El token del sandbox no crea repos (403).
- Pruebas visuales: build estatico (`EXPORT_ESTATICO=1 npm run build` -> `out/`), subir `out/` a una rama temporal y servirlo con jsDelivr + `page.route` de Playwright (ver HANDOFF del cronometro).

## Despliegue en Cloudflare (nota)
- Worker `inscripciones-eventos` con Workers Builds conectado a GitHub (rama main). Build `npx opennextjs-cloudflare build`, deploy `npx opennextjs-cloudflare deploy`.
- Problema conocido (dic 2026): tras el primer build, los push a main dejaron de disparar builds sin mostrar error. Se intento reconectar el repo en Settings > Build. Alternativa probada en otros proyectos de Nancy: desplegar por CLI con un token "Edit Cloudflare Workers" (no guardarlo).
- Verificar publicacion: `curl -o /dev/null -w '%{http_code}' https://inscripciones-eventos.nancy-ms10.workers.dev/mi-inscripcion` debe dar 200.

## Consulta por cedula (dic 2026)
- `/mi-inscripcion` tiene dos pestanas: "Con mi codigo" y "Con mi cedula" (SOLO cedula, decision de Nancy; funcion `ie_mis_inscripciones(p_cedula text)` en supabase/ie_schema.sql; devuelve hasta 20 inscripciones y ningun dato sensible). Se propuso pedir tambien la fecha de nacimiento por seguridad y Nancy prefirio solo cedula: cualquiera que sepa una cedula puede ver el nombre, categoria, dorsal, estado de pago y QR de esa persona. Si hiciera falta endurecerlo, agregar la fecha de nacimiento. Requiere re-ejecutar ie_schema.sql en Supabase (borra la version anterior de dos parametros).
- Subdominio: https://inscripciones-eventos.raceclubhub.com (Cloudflare > Workers > Domains).

## Permisos por evento (dic 2026)
- Requisito de Nancy: "el organizador debe ver solo su evento". Modelo: `ie_admins` (rol admin) = administradora general, ve y maneja todo y es la unica que crea/borra eventos; `ie_evento_staff(evento_id, user_id, rol)` = personal de UN evento con rol organizador / operador / juez. Los roles viejos 'operador'/'juez' de ie_admins ya no dan acceso.
- SQL (supabase/ie_schema.sql, repetible): funciones `ie_rol_evento`, `ie_puede_ver/operar/gestionar`, `ie_mi_acceso`, `ie_mis_eventos`, `ie_staff_evento`, `ie_agregar_staff`, `ie_quitar_staff`; politicas RLS de eventos, modalidades, categorias, inscripciones, checkins y comprobantes (storage, por prefijo de slug) ahora dependen del evento. ie_datos_correo/ie_marcar_email usan ie_puede_operar. Probado en supabase/prueba-esquema.mjs (pglite): 0 fallas, incluye intentos de A sobre B.
- Organizador: configura su evento, ve/edita inscripciones, confirma pagos, borra inscripciones, check-in, agrega operadores/jueces. Operador: ve, edita, confirma pagos, check-in. Juez: solo lee. Solo la administradora nombra organizadores. El usuario debe existir antes (se crea en Supabase Authentication).
- UI: AdminShell usa `obtenerAcceso()` (RPC ie_mi_acceso; si la funcion no existe, cae al comportamiento anterior); `ListaEventos` usa `ie_mis_eventos`; seccion "5. Equipo del evento" en EventoEditor (EquipoEvento.tsx); paginas de inscritos, check-in y evento validan el rol con `rolEn`.
- PARA ACTIVARLO: ejecutar de nuevo supabase/ie_schema.sql en el SQL Editor (repetible, no borra datos). La app nueva funciona con la base vieja (modo anterior) y con la nueva.
- Pendiente menor: /api/email acepta `forzar` con cualquier sesion; la base limita los datos a eventos operables o inscripciones de menos de 2 h.

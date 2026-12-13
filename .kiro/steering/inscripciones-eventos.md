# inscripciones-eventos (Nancy / Nancyms1012)

Al empezar una sesion sobre este proyecto, leer primero `HANDOFF.md` y `README.md`.

- App Next.js (con servidor) para inscripciones a cualquier evento; datos en el Supabase de La Copa con tablas `ie_*` y RLS.
- NO tocar `formulario-inscripciones` (La Copa, en produccion). Este repo es la version generica.
- Todo lo especifico de un evento (categorias, precios, pagos, textos) debe ser configurable desde el admin, nunca escrito en el codigo.
- Pagos configurables por evento: efectivo, SINPE y tarjeta (enlaces de la cuenta que se configure).
- UI en español. Nancy no instala software; recarga con Ctrl+Shift+R.
- Seguridad: el publico solo usa la funcion `ie_inscribir` y lecturas publicas; el personal entra con login y rol (`ie_admins`).
- El SQL lo corre Nancy a mano en el SQL Editor; guardarlo en `supabase/`.

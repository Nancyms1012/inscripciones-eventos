# Inscripciones a eventos

App web para recibir inscripciones a **cualquier evento deportivo** (ciclismo, atletismo, triatlón, natación...).
Cada evento se configura desde el panel de administración: datos, formas de pago, datos que pide el formulario,
modalidades y categorías con sus precios. Nació como copia generalizada del formulario de La Copa
(`formulario-inscripciones`), que sigue funcionando por separado.

- Datos: Supabase (mismo proyecto de La Copa, tablas propias con prefijo `ie_`, seguridad RLS y login para el personal).
- Pagos configurables por evento: efectivo, SINPE Móvil y tarjeta (enlaces de pago de la cuenta que se configure).
- Contexto, decisiones y avance: [HANDOFF.md](./HANDOFF.md).

## Estado

Fase 1 en curso. Ya está el **panel de administración** (login, eventos, modalidades, categorías, pagos y campos del formulario)
y el esquema de base de datos. Falta el formulario público, mi-inscripción, correos, check-in y demás
(ver HANDOFF.md).

## Puesta en marcha

1. En Supabase > SQL Editor ejecutar `supabase/ie_schema.sql` (una vez).
2. En Authentication > Users crear tu usuario y darle permiso (el SQL del final de `ie_schema.sql`).
3. `npm install` y `npm run dev` (o publicar en Cloudflare).
4. Entrar a `/admin` con ese usuario.

## Estructura

- `src/app/admin`, `src/components/admin` - panel de administración.
- `src/lib/ie-*.ts` - tipos, constantes y acceso a datos.
- `supabase/ie_schema.sql` - tablas, seguridad y funciones.
- `referencia-lacopa/` - código original de La Copa que se va portando (no se compila).

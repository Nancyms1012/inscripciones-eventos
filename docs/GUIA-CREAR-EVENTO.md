# Guía: abrir las inscripciones de un evento

Direcciones que vas a usar:
- Administración: https://inscripciones-eventos.raceclubhub.com/admin
- Página pública (lista de eventos): https://inscripciones-eventos.raceclubhub.com/
- Supabase, usuarios: https://supabase.com/dashboard/project/ijqalxopeqyqfzwpfmfj/auth/users
- Supabase, SQL Editor: https://supabase.com/dashboard/project/ijqalxopeqyqfzwpfmfj/sql/new
- Resend, claves de correo: https://resend.com/api-keys

Siempre que algo se vea viejo, recargá con **Ctrl+Shift+R**.

## ¿Puedo tener varios eventos a la vez?

Sí, todos los que quieras abiertos al mismo tiempo. Cada evento es independiente:
- Tiene su propio enlace (`/e/nombre-del-evento`), fechas, formas de pago, datos que pide el formulario, modalidades, categorías, precios y cupos.
- La página de inicio muestra todos los eventos publicados, ordenados por fecha. Cada uno tiene su botón "Inscribirme".
- Los inscritos, el resumen, el check-in y el CSV se ven por evento.
- Una misma persona puede inscribirse en varios eventos. Dentro de un evento, el sistema bloquea que se inscriba dos veces en la misma categoría (o dos veces en la misma modalidad, si en esa modalidad marcaste **Una inscripción por persona**).
- Los correos salen con el nombre de cada evento y los códigos llevan las primeras letras del enlace (por ejemplo `MED-ABC234`).
- "Mi inscripción" con la cédula muestra todos los eventos en que esa persona está inscrita.

**Cada organizador ve solo su evento.** La administradora general (vos) ve y maneja todos los eventos y es la única que los crea y los borra. Cada persona del equipo ve únicamente los eventos a los que vos la asignás (ver "Dar acceso a un organizador" más abajo). Si una persona intenta abrir un evento que no es suyo, el sistema no le muestra nada.

## Paso 0. Antes de empezar (una sola vez)

1. Entrá a https://inscripciones-eventos.raceclubhub.com/admin con tu correo y contraseña.
2. Si todavía está el evento de pruebas ("Prueba"), abrilo con **Configurar** y apagá **Publicado**, para que no aparezca en la página de inicio. No lo borres si tiene inscripciones de prueba (el sistema lo protege).

## Paso 1. Crear el evento

1. En `/admin`, tocá **+ Nuevo evento**.
2. **Sección 1. Datos del evento**:
   - **Nombre del evento**: el que va a ver la gente. Ej: Media Maratón de la Ciudad 2027.
   - **Tipo de evento**: sugiere qué datos pide el formulario (licencia para ciclismo, talla para atletismo, etc.). Después lo podés ajustar en la sección 3.
   - **Enlace del evento**: se arma solo a partir del nombre (ej. `media-maraton-ciudad-2027`). Es la dirección pública y no se puede repetir. Revisalo antes de compartirlo, porque cambiarlo después rompe los enlaces que ya enviaste.
   - **Lugar**, **Fecha de inicio** y **Fecha final** (dejala vacía si es de un solo día).
   - **Año competitivo**: la edad de cada persona se calcula como este año menos su año de nacimiento. Se completa solo con el año de la fecha de inicio. Cambialo solo si las categorías se definen con otro año.
   - **Logo**: el enlace a una imagen (opcional).
   - **Descripción** y **Términos y condiciones**: se muestran en el formulario y la persona debe aceptarlos.
   - **Publicado**: déjalo **apagado** hasta terminar de configurar.
   - **Inscripciones abiertas**: encendido.
   - **Cierre automático**: opcional. Si ponés una fecha, las inscripciones se cierran solas. Cuando pase, usá el botón **Quitar** para volver a abrir.
   - **Días del evento** (opcional): agregalos con **+ Agregar día** si el check-in es por día (por ejemplo Sábado y Domingo).
3. **Sección 2. Formas de pago**: activá las que aceptás.
   - **Efectivo**: escribí las instrucciones (por ejemplo "Pagar en la entrega de kits").
   - **SINPE Móvil**: el número, a nombre de quién y las instrucciones. La persona sube el comprobante.
   - **Tarjeta (enlace de pago)**: el enlace de pago se pone en cada categoría. Podés usar la cuenta que quieras (no depende de Tilopay).
4. **Sección 3. Datos que pide el formulario**: nombre, cédula, correo, celular, fecha de nacimiento y género siempre se piden. Activá o apagá: equipo o club, provincia y cantón, licencia y UCI ID, contacto de emergencia, datos para factura, talla de camiseta (con sus tallas) y si se muestra la lista pública de inscritos.
5. Tocá **Guardar evento**. Hasta que guardés, no aparece la sección 4.

## Paso 2. Agregar modalidades y categorías

Una **modalidad** es cada opción en la que se inscribe la gente (5K, 10K, Sprint, Copa Kids). Cada modalidad tiene sus **categorías** con precio.

1. En la **sección 4**, tocá **+ Agregar modalidad**. Completá:
   - **Nombre** (ej. 10K) y **Cupo total** (vacío = sin límite).
   - **Descripción** y **Cierre automático** (opcionales).
   - Casillas: **Activa (visible)**, **Inscripciones abiertas**, **Una inscripción por persona** (aunque cambie de categoría) y **Formulario de menores** (pide los datos de la persona responsable).
   - Si el evento tiene días, marcá en qué días corre esa modalidad.
   - Tocá **Guardar modalidad**.
2. Dentro de la modalidad, agregá las categorías de una de estas dos formas:
   - **+ Agregar categoría**, una por una. Completá nombre, género (Ambos, Masculino o Femenino), edad mínima y máxima, precio en colones, cupo y, si usás tarjeta, el enlace de pago. Tocá **Guardar** en cada una.
   - **Pegar lista de categorías**, para cargarlas todas juntas desde Excel. Una por línea, con este orden: `nombre ; género ; edad mínima ; edad máxima ; precio ; enlace de pago (opcional)`. Ejemplo:
     ```
     Élite;Ambos;19;34;15000
     Máster A;M;30;39;15000
     Máster A;F;30;39;15000
     ```
3. Cada persona verá solo las categorías que le corresponden según su género y su edad. Si querés una categoría sin límite de edad, dejá las edades vacías.
4. La casilla **Agregar género al nombre** hace que la categoría se guarde como "Máster A Femenino" o "Máster A Masculino".

## Paso 3. Probar antes de abrir

1. Encendé **Publicado** en el evento y tocá **Guardar evento**.
2. Abrí el enlace público: `https://inscripciones-eventos.raceclubhub.com/e/` seguido del enlace de tu evento.
3. Inscribite con tus datos. Revisá que lleguen el correo y el código QR.
4. En `/admin` > **Ver inscritos**, abrí tu inscripción, probá **Confirmar pago**, y después **Eliminar inscripción** para borrar la de prueba (solo la puede borrar un administrador).

## Paso 4. Abrir y compartir

1. Con **Publicado** e **Inscripciones abiertas** encendidos, el evento ya aparece en la página de inicio y su enlace funciona.
2. Compartí el enlace del evento, o la página de inicio si querés que la gente vea todos los eventos.
3. Podés cerrar cuando quieras con el interruptor **Inscripciones abiertas** o con el **Cierre automático**.

## Paso 5. Durante las inscripciones

En `/admin`, tocá **Ver inscritos** en tu evento:
- **Buscar** por nombre, cédula (con o sin guiones), código, correo, equipo o dorsal. También hay filtros.
- **Confirmar el pago**: en las inscripciones con SINPE, abrí la inscripción y tocá **Ver comprobante** antes de **Confirmar pago**.
- **Editar** los datos de una persona, o cambiarla de categoría.
- **Enviar correo** o **Enviar correos pendientes**, si a alguien no le llegó.
- **Resumen** (por categoría, cobrado y por cobrar) y **Provincias y cantones** (mapa).
- **Exportar CSV (Excel)**, que respeta los filtros.
- Si alguien perdió su código, puede entrar a https://inscripciones-eventos.raceclubhub.com/mi-inscripcion y buscarse con su cédula.

## Dar acceso a un organizador (o a otra persona del equipo)

Solo la administradora general puede nombrar organizadores. Se hace en dos pasos:

1. **Crear el usuario** de la persona, una sola vez, en Supabase: https://supabase.com/dashboard/project/ijqalxopeqyqfzwpfmfj/auth/users > **Add user** > **Create new user**. Escribí su correo y una contraseña, y marcá **Auto Confirm User**. Después le pasás el correo y la contraseña, y le sugerís que la cambie.
2. **Asignarla a su evento**: en `/admin`, abrí el evento con **Configurar**, bajá hasta **5. Equipo del evento**, escribí su correo, elegí el rol y tocá **Agregar**.

Los roles son por evento:
- **Organizador**: configura el evento (datos, pagos, modalidades y categorías), ve y edita inscripciones, confirma pagos, borra inscripciones, envía correos, hace check-in y puede agregar operadores y jueces a su evento. No puede crear ni borrar eventos.
- **Operador**: ve inscripciones, confirma pagos, edita datos y hace check-in. No configura el evento.
- **Juez**: solo consulta.

Cuando la persona entra a `/admin`, solo ve **Mis eventos** con los que tiene asignados. Para quitarle el acceso, tocá **Quitar** en la misma sección.

## Paso 6. El día del evento: check-in

1. Quien atiende la recepción necesita un usuario con rol **Operador** en este evento. Se crea y se asigna como se explica en "Dar acceso a un organizador": usuario en Supabase y después **5. Equipo del evento** con rol Operador. El organizador del evento también puede agregar operadores por su cuenta, siempre que el usuario ya exista.
2. La persona entra a `/admin`, toca **Check-in** en el evento y elige el día si hay varios.
3. **Escanear QR con la cámara** (o escribir el código, o buscar por nombre o cédula). Si el pago está confirmado, el check-in se hace solo. Si está pendiente, la pantalla ofrece **Confirmar pago y hacer check-in**.
4. Si se marca a alguien por error, **Deshacer check-in**.

## Paso 7. Después del evento

- Apagá **Inscripciones abiertas** (o dejá que el cierre automático lo haga).
- Descargá el **CSV** con todos los inscritos como respaldo.
- Podés despublicar el evento para que salga de la página de inicio. No se puede borrar un evento que tiene inscripciones: el sistema lo protege para no perder datos.

## Si algo falla

- **Dice que las inscripciones están cerradas**: revisá el **Cierre automático** del evento y de la modalidad, y el interruptor **Inscripciones abiertas**.
- **No aparece ninguna categoría**: la edad o el género de la persona no entra en ninguna categoría de esa modalidad.
- **No llega el correo**: abrí la inscripción y tocá **Enviar correo**. El aviso en rojo dice el motivo.
- **"Guardar" no responde**: recargá con Ctrl+Shift+R e intentá de nuevo.

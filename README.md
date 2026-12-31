# Parky Films

Sistema de cine de extremo a extremo: cartelera, compra de entradas con selección de asientos, bar, puntos y recompensas, y un panel de administración con alertas, auditoría y configuración. Incluye la web y una [app para Android](mobile/README.md).

Proyecto académico de 5.º semestre (Tecnologías Web), hecho en Machala, Ecuador.

## Qué incluye

**Para el cliente**
- Cartelera con filtros por fecha, horario, formato, idioma y clasificación; etiquetas «Pre-venta» y «Estreno»; búsqueda y detalle con tráiler y reseñas de quien ya vio la película.
- Compra de entradas: función, asientos (con zona VIP) y tipo de entrada (adulto, niño, tercera edad o persona con discapacidad). Los asientos quedan apartados 10 minutos, con un contador a la vista.
- Pago en modo demo: tarjetas de prueba (aprobada, rechazada y sin respuesta) o una ventana que simula PayPal. Nadie escribe un número de tarjeta ni una contraseña.
- Bar con combos, tamaños y extras; carrito único para entradas y productos.
- Puntos por compra, que se descuentan del total al pagar, y catálogo de recompensas.
- Cancelación hasta 60 minutos antes de la función, con el reembolso a la vista antes de confirmar. Si el cine cancela una función se devuelve todo; si la mueve, el cliente acepta el nuevo horario o pide el reembolso.
- Perfil, favoritas, historial de actividad, historial de compras y de puntos, sugerencias.
- Código QR en cada compra: con entradas, vale una sola vez en la puerta y también retira los snacks de esa compra. La próxima función aparece como un boleto en la barra y abre «Tus entradas» en el perfil, donde se puede descargar como imagen.
- Retiro en el bar: el personal lee el QR de la compra desde la app, o cada quien escanea el QR de la pantalla, y el pedido entra en preparación.
- Datos personales, tarjetas de prueba y datos de facturación. El comprobante es simulado: no es una factura del SRI.
- Privacidad: términos y política con versión, permisos apagados por defecto, soporte y eliminar la cuenta.
- Niveles por visitas al año, con regalo de puntos en la semana del cumpleaños.
- Comprobante de compra y recuperación de contraseña por correo.

**En el teléfono** ([`mobile/`](mobile/README.md))
- App nativa para Android con la misma cuenta y las mismas compras: cartelera, asientos, snacks, pago de prueba, entrada con QR sin conexión, retiro en el bar, puntos, reseñas y un modo empleado para la puerta, el bar y las recompensas.

**Para el empleado** (`/empleado`)
- Validador de entradas con la cámara o escribiendo el código, con la clasificación para saber cuándo pedir la cédula.
- Pedidos del bar y pantalla con el QR, que cambia cada 30 segundos.

**Para el administrador** (`/admin`)
- Resumen con métricas y alertas generadas por triggers de la base de datos (por ejemplo, un cliente que supera cierto monto de compras).
- Gestión de películas, estrenos, funciones, bar, recompensas y usuarios (con el rol empleado).
- Funciones sin cruces en la sala, contando la limpieza; tarifas por formato y día; existencias del bar.
- Ocupación de las salas y solicitudes de soporte.
- Configuración real: impuesto, cargo por servicio, multiplicador VIP, tipos de entrada, tiempo de reserva, límite para cancelar, puntos y umbrales de alertas. Los cambios se aplican en toda la app.
- Registros de errores y auditoría.

## Tecnologías

| Capa | Tecnología |
|---|---|
| Frontend | Angular 22, TypeScript, Bootstrap 5 |
| App Android | Kotlin, Jetpack Compose, Hilt, Retrofit, Room |
| Backend | Node.js, Express, JWT, Passport (Google), Nodemailer |
| Base de datos | PostgreSQL 17 en Docker |
| Pagos | Tarjetas de prueba, PayPal simulado y, si se activa, PayPal oficial en modo de pruebas (Orders v2 y JavaScript SDK v6) |
| Correo | Nodemailer con Gmail |

## Probarlo en tu computador

Necesitas **Node.js 22.22.3 o superior** (también sirven la 24, desde la 24.15, y la 26) y **Docker Desktop** abierto. Todos los comandos se ejecutan desde la raíz del proyecto.

### 1. Descargar e instalar

```bash
git clone https://github.com/JoelVelasqueZz/Sistema-Web-Cine-Full-Stack.git
cd Sistema-Web-Cine-Full-Stack
npm run install:all   # instala el frontend y el backend
```

### 2. Configurar

Copia la plantilla de configuración:

```bash
cp backend/.env.localdb.example backend/.env.localdb        # en Windows (cmd): copy backend\.env.localdb.example backend\.env.localdb
```

En `backend/.env.localdb` cambia estos tres valores, que en la plantilla dicen `cambiar`:

- `DB_PASSWORD`: la contraseña que tendrá tu base local. Elígela antes de crearla.
- `JWT_SECRET` y `SESSION_SECRET`: dos claves largas y distintas. Genera cada una con:

  ```bash
  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
  ```

Si falta alguna de las dos claves, el backend no arranca e indica cuál completar.

### 3. Crear la base de datos

```bash
npm run db:up       # levanta PostgreSQL en Docker (puerto 5442)
npm run db:setup    # crea las tablas y los datos de prueba
```

`db:setup` carga usuarios, cartelera con funciones para 14 días, bar, recompensas y compras de ejemplo. Repetirlo no borra nada.

Cuando se acaben las funciones, renueva la cartelera con `npm run db:cartelera`. **Reemplaza las películas, las funciones, las compras y los puntos**; los usuarios se conservan.

Los usuarios de prueba (administrador, empleado y cliente) están en el arreglo `USERS` de `backend/db/seed.js`.

### 4. Arrancar

Abre dos terminales:

```bash
npm run backend     # terminal 1: API en http://localhost:3100
npm start           # terminal 2: aplicación en http://localhost:4200
```

Abre <http://localhost:4200>. Para detener la base sin perder los datos: `npm run db:down`.

Si ya tenías el proyecto y descargas una versión nueva, ejecuta `npm run install:all` y `npm run migrate`. La migración no borra datos.

Más detalles de la base, las migraciones y los scripts en [`backend/db/README.md`](backend/db/README.md).

## Cómo se protege una compra

- **Precios:** el servidor calcula subtotal, cargo, impuestos, descuentos y puntos desde la base. El navegador solo manda qué se compra.
- **Asientos:** se apartan todos o ninguno, con la hora de PostgreSQL. Una clave única en la base impide que un asiento esté en dos reservas o en dos entradas, aunque dos personas paguen a la vez.
- **Cobros:** cada intento lleva una clave propia. Repetirla devuelve el mismo resultado sin cobrar otra vez, y tras un corte de conexión se puede consultar qué pasó.
- **Puntos:** se apartan al pagar y vuelven si el pago falla. Solo se ganan cuando la compra se completa.
- **Correos:** salen después de guardar la compra. Si fallan, la compra sigue siendo válida.

## Pruebas y compilación

```bash
npx --prefix frontend playwright install chromium   # solo la primera vez: navegador de las pruebas de Angular
npm run test:ci             # pruebas de Angular
npm --prefix backend test   # pruebas del backend
npm run test:api            # pruebas de la API (necesita Docker; usa una base temporal)
npm run lint                # ESLint y formato del frontend (`npm run format` lo corrige)
npm run build               # compilación optimizada
```

## Correos

Los envía el backend con Nodemailer: el **comprobante de compra** y la **recuperación de contraseña**. No viene configurado en el repositorio.

- Sin configurar: la compra funciona sin comprobante, y el enlace de "Olvidé mi contraseña" aparece en la terminal del backend, nunca en la pantalla (solo con `NODE_ENV=development`).
- Para enviar correos reales con Gmail: activa la verificación en dos pasos, crea una [contraseña de aplicación](https://myaccount.google.com/apppasswords), añade esto en `backend/.env.localdb` y reinicia el backend:
  ```
  EMAIL_SERVICE=gmail
  EMAIL_USER=tu-correo@gmail.com
  EMAIL_PASSWORD=la-contraseña-de-aplicación
  ```

## PayPal

La opción *PayPal (simulado)* siempre está: abre una ventana que imita el recorrido, sin pedir cuenta ni salir a internet.

La integración oficial es opcional y viene apagada, porque quien paga necesita una cuenta de prueba de PayPal. El código solo conoce el entorno de pruebas (*sandbox*): no puede cobrar dinero real.

1. En [developer.paypal.com](https://developer.paypal.com), entra en *Apps & Credentials* con *Sandbox* activado y crea una aplicación.
2. Copia *Client ID* y *Secret* en `PAYPAL_CLIENT_ID` y `PAYPAL_CLIENT_SECRET` de `backend/.env.localdb`, pon `PAYPAL_OFICIAL=true` y reinicia el backend.
3. Para pagar, elige *PayPal oficial (sandbox)* y usa la cuenta de comprador de *Testing Tools > Sandbox Accounts*.

## Limitaciones

- La sesión se cierra tras 2 horas sin actividad (12 como máximo). Con "Mantener la sesión iniciada" dura 30 días.
- El inicio de sesión con Google es opcional: sin credenciales, el botón no aparece y todo lo demás funciona. Para activarlo:
  1. En [Google Cloud](https://console.cloud.google.com), configura la pantalla de consentimiento y crea un ID de cliente OAuth de tipo *Aplicación web*.
  2. Añade `http://localhost:3100/api/auth/google/callback` como URI de redireccionamiento autorizado.
  3. Copia los valores en `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` de `backend/.env.localdb` y reinicia el backend.
- Los pagos no cobran dinero real: las tarjetas y PayPal son simulados, y el PayPal oficial usa su entorno de pruebas.
- La cámara del navegador solo funciona en `localhost` o con HTTPS. Desde otro equipo de la red, el código se escribe.
- La edad se declara, no se comprueba: en la sala se pide la cédula.
- Los textos legales son de un proyecto académico y no sustituyen a un abogado.

## Estructura

```
frontend/                    Aplicación Angular (componentes independientes, signals, sin zone.js)
  src/app/core/              Sesión, interceptor, guards, errores de la API y barra y pie
  src/app/shared/            Avisos, directivas, fechas y exportación a PDF
  src/app/features/          Una carpeta por función: home, movies, booking, bar, rewards,
                             account, auth, comments, staff, legal, support y admin
  src/styles.css             Sistema de diseño (colores, tipografía, piezas compartidas)
backend/
  server.js                  Arranque de Express
  src/modules/<nombre>/      Rutas, controlador, reglas, consultas y validación de cada módulo
  src/shared/                Configuración, base de datos, correos, errores y middleware
  db/                        Esquema, migraciones, datos de prueba y scripts (ver su README)
  public/assets/             Imágenes del catálogo, servidas por la API en /assets
mobile/                      App para Android (Kotlin y Compose; ver su README)
compose.yaml                 Base de datos de desarrollo (Docker)
package.json                 Comandos para las dos partes, desde la raíz
```

Cada carpeta de `features/` guarda junto a sus pantallas los servicios y los tipos que usan. La pantalla principal de cada ruta se carga aparte, y el panel de administración solo se descarga al entrar en él.

## La API

Todas las rutas cuelgan de `/api` y responden con la misma forma:

| Caso | Respuesta |
|---|---|
| Correcto | `{ "data": ... }`, y `"pagination"` en las listas paginadas |
| Fallo | `{ "code": "...", "error": "..." }`, y `"fields"` si falla la validación |

Los campos van en camelCase, los precios y conteos como números, y las fechas como `2027-01-07` (la hora, `18:30`; los instantes, en ISO con zona).

## Seguridad

- `backend/.env.localdb` está en `.gitignore`: no se suben credenciales.
- Los usuarios y contraseñas de `backend/db/seed.js` son de prueba. No los uses en un servidor real.

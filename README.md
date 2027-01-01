# Parky Films: un cine completo, de la cartelera a la puerta

Compra tu entrada en la web o en el teléfono, elige asiento y snacks, paga con una tarjeta de prueba y entra con un QR que el personal valida una sola vez.

**Angular 22 · Kotlin y Jetpack Compose · Node.js y Express · PostgreSQL 17**

![Compra completa: función, asientos, combo con descuento, pago, entrada con QR y validación en la puerta](docs/img/compra.gif)

*La compra se hace en la web y la entrada se valida en la app, contra el mismo servidor. Los clientes y las ventas de las imágenes son ficticios.*

[Qué hace](#qué-hace) · [Capturas](#capturas) · [Instalar la app](#instalar-la-app) · [Arquitectura](#arquitectura) · [Decisiones técnicas](#decisiones-técnicas) · [Cómo ejecutarlo](#cómo-ejecutarlo) · [Real, simulado y pendiente](#qué-es-real-qué-es-simulado-y-qué-falta) · [Mi rol](#mi-rol-y-créditos)

## In English

Parky Films is a full movie theater system: an Angular web app, a native Android app and a Node.js API sharing one PostgreSQL database. Customers pick seats and snacks, pay with a test card and get a QR ticket; staff scan it at the door; admins manage showtimes, prices and stock.

What I would look at first: seats that cannot be sold twice even under concurrent payments, idempotent checkout, server-side pricing with promotions that never cost the customer more than their reduced fare, tickets that open offline, and an end-to-end test that buys a ticket and validates it at the door on every pull request. Payments are simulated and there is no public deployment; it runs locally with Docker, and an offline Android demo (customer side only) is available in [Releases](https://github.com/JoelVelasqueZz/Parky-Films/releases). The interface and the rest of this document are in Spanish.

## Qué hace

**Cliente, en la web y en la app**
- Cartelera con preventas y funciones diarias en 2D, 3D, IMAX y 4DX; fichas con tráiler y reseñas de quien ya vio la película.
- Mapa de la sala con zona VIP y tarifas de adulto, niño, tercera edad y discapacidad. Los asientos quedan apartados 10 minutos.
- Bar con tamaños, extras y combos, en la misma compra o aparte.
- Seis promociones que se aplican solas y se ven línea por línea antes de pagar.
- Puntos por cada compra, para pagar menos o canjear entre 14 recompensas.
- Entrada con QR, que en la app abre sin conexión; cancelación con el reembolso a la vista y aviso si el cine mueve una función.

**Empleado**
- Valida entradas con la cámara o escribiendo el código: cuántas personas pasan y qué documento pedir.
- Prepara y entrega los pedidos del bar y las recompensas.

**Administrador, en la web**
- Resumen con ventas y alertas, películas, funciones sin cruces de sala, bar, recompensas, promociones y usuarios.
- Impuesto, cargos, tarifas, puntos y límites configurables; soporte, auditoría y registro de errores.

## Capturas

| | |
|---|---|
| ![Portada con la cartelera](docs/img/portada.webp) | ![Mapa de la sala con dos asientos elegidos](docs/img/asientos.webp) |
| **Portada.** Los horarios de hoy, a un clic. | **Sala.** Libres, ocupados, VIP y los tuyos. |
| ![Carrito con dos promociones aplicadas](docs/img/carrito.webp) | ![Entrada con su código QR](docs/img/entrada.webp) |
| **Carrito.** Qué promoción se aplicó y cuánto ahorra. | **Entrada.** Un QR para la puerta y para el bar. |
| ![Bar con combos](docs/img/bar.webp) | ![Catálogo de recompensas](docs/img/recompensas.webp) |
| **Bar.** Combos, canguil, bebidas, comida y dulces. | **Recompensas.** Qué alcanza con tus puntos. |
| ![Resumen del panel de administración](docs/img/panel.webp) | ![Funciones en el panel](docs/img/panel-funciones.webp) |
| **Panel.** Alertas y ventas del día. | **Funciones.** Mover, cancelar o editar. |

**App para Android:** cartelera, asientos, pago, entrada y validación en la puerta.

![Cinco pantallas de la app: cartelera, asientos, pago, entrada con QR y validación en la puerta](docs/img/app.webp)

## Instalar la app

La demo para Android se prueba sin servidor, sin internet y sin crear una cuenta. Sirve desde Android 8.

1. En el teléfono, abre [Releases](https://github.com/JoelVelasqueZz/Parky-Films/releases) y descarga `parky-films-demo-1.0.apk`.
2. Abre el archivo. Android avisará de que no viene de Google Play y pedirá permitir la instalación desde el navegador.
3. Toca **Instalar** y abre **Parky Films Demo**. Entras directo con una clienta ficticia.

| Funciona en la demo | Solo en la versión completa |
|---|---|
| Cartelera, estrenos, búsqueda y fichas | **Modo empleado**: puerta, bar y canjes |
| Asientos, snacks, promociones y pago de prueba, aprobado o rechazado | Crear cuenta, Google y contraseñas |
| Entrada con QR, recordatorio, historial y cancelación con reembolso | Correos, soporte y eliminar la cuenta |
| Puntos, recompensas, favoritas y reseñas | Compras compartidas con la web y cambios de horario |

Un aviso amarillo recuerda siempre que es una demo. Nada sale del teléfono: la app no tiene permiso de internet. Lo que hagas se guarda ahí y se borra al desinstalarla. Solo el tráiler se abre aparte, en YouTube. No se actualiza sola.

**El modo empleado está en la versión completa**, porque validar una entrada exige un servidor que sepa si ya se usó. Para probarlo, [ejecuta el proyecto](#cómo-ejecutarlo) y entra en la app con la cuenta de empleado.

![Modo empleado en la versión completa: puerta con las funciones de hoy, entrada válida, entrada ya usada y cola del bar](docs/img/empleado.webp)

## Arquitectura

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/arquitectura-oscuro.png">
  <img alt="La web en Angular y la app en Kotlin usan la misma API en Node.js, que guarda en PostgreSQL. Google, PayPal y el correo son opcionales. En cada pull request, GitHub Actions comprueba la web, la API, la compra completa y la app." src="docs/img/arquitectura-claro.png">
</picture>

La web y la app no deciden precios, asientos ni permisos: preguntan a la API. La base impone las reglas que no pueden fallar, como que un asiento no se venda dos veces.

| Parte | Tecnología |
|---|---|
| Web | Angular 22 (signals, sin zone.js), TypeScript, Bootstrap 5 |
| App | Kotlin, Jetpack Compose, Hilt, Retrofit, Room |
| API | Node.js, Express, JWT, Nodemailer |
| Base de datos | PostgreSQL 17 en Docker, con migraciones |
| Pruebas | Vitest, Jest, Playwright, axe-core y pruebas de Compose en emulador |

## Decisiones técnicas

- **Un asiento no se vende dos veces.** Se apartan todos o ninguno, con la hora de PostgreSQL, y una clave única lo impide aunque dos personas paguen a la vez.
- **Un pago repetido no cobra dos veces.** Cada intento lleva su propia clave. Si se corta la conexión, la app o la web preguntan con ella qué pasó.
- **El precio lo calcula el servidor.** El cliente solo manda qué compra. Subtotal, promociones, cargo, impuesto y puntos salen de la base.
- **Las promociones nunca perjudican.** Cada entrada o producto lleva un solo descuento, el que más ahorra. Las tarifas de tercera edad y discapacidad se comparan con la promoción y no se pierden.
- **Los correos salen después de guardar.** Si el envío falla, la compra sigue siendo válida y el servidor lo reintenta.
- **La app aguanta sin red.** La entrada se guarda en el teléfono. La clave de pago se escribe antes de enviarlo, así sobrevive a un cierre inesperado.
- **Accesibilidad comprobada.** La prueba de compra revisa cada paso con axe-core, y la app pasa la revisión de Android (contraste, tamaño táctil y nombres).

## Cómo ejecutarlo

Necesitas **Node.js 22.22.3 o superior** (también sirven la 24, desde la 24.15, y la 26) y **Docker Desktop** abierto. Todos los comandos van desde la raíz.

**1. Descargar e instalar**

```bash
git clone https://github.com/JoelVelasqueZz/Parky-Films.git
cd Parky-Films
npm run install:all
```

**2. Configurar**

```bash
cp backend/.env.localdb.example backend/.env.localdb
```

En ese archivo cambia los tres valores que dicen `cambiar`: `DB_PASSWORD` (la que tendrá tu base local; elígela antes de crearla), `JWT_SECRET` y `SESSION_SECRET`. Para las dos claves, ejecuta esto dos veces y usa un resultado en cada una:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

**3. Crear la base** (PostgreSQL en el puerto 5442, con cartelera, bar y compras de ejemplo)

```bash
npm run db:up
npm run db:setup
```

**4. Arrancar**, en dos terminales

```bash
npm run backend     # API en http://localhost:3100
npm start           # web en http://localhost:4200
```

Abre <http://localhost:4200>. Hay una cuenta de administrador, una de empleado y una de cliente; sus correos y contraseñas están en el arreglo `USERS` de [`backend/db/seed.js`](backend/db/seed.js). **Son solo para tu equipo:** no las uses en un servidor público.

La app completa se instala con los pasos de [`mobile/README.md`](mobile/README.md). Para verla sin servidor está la [demo](#instalar-la-app).

### Otros comandos

| Comando | Para qué |
|---|---|
| `npm run db:cartelera` | Renovar la cartelera cuando se acaben las funciones. **Reemplaza películas, funciones, compras y puntos**; conserva los usuarios. |
| `npm run migrate` | Poner al día una base que ya existía, sin borrar datos. Antes, `npm run install:all`. |
| `npm run db:down` | Detener la base sin perder los datos. |
| `npx --prefix frontend playwright install chromium` | Una sola vez, antes de las pruebas de la web y de la compra. |
| `npm run test:ci` | Pruebas de la web. |
| `npm --prefix backend test` | Pruebas unitarias del backend. |
| `npm run test:api` | Pruebas de la API contra PostgreSQL. Usa Docker y una base temporal. |
| `npm run test:e2e` | Compra completa en un navegador, hasta validar la entrada. Usa los puertos 3100 y 4200 y la misma base temporal: no la ejecutes a la vez que `test:api`. |
| `npm run lint` y `npm run build` | Estilo del código y compilación optimizada. |

[GitHub Actions](.github/workflows) ejecuta todas en cada *pull request* y en `main`, junto con las de la app que no necesitan emulador. Los scripts de la base están explicados en [`backend/db/README.md`](backend/db/README.md).

### Servicios opcionales

Sin ellos todo lo demás funciona. Se configuran en `backend/.env.localdb` y hay que reiniciar la API.

<details>
<summary><b>Correo:</b> comprobante de compra y recuperar la contraseña</summary>

Sin configurarlo, la compra funciona sin comprobante y el enlace para recuperar la contraseña aparece en la terminal de la API (solo con `NODE_ENV=development`).

Para enviar correos con Gmail, activa la verificación en dos pasos, crea una [contraseña de aplicación](https://myaccount.google.com/apppasswords) y añade:

```
EMAIL_SERVICE=gmail
EMAIL_USER=tu-correo@gmail.com
EMAIL_PASSWORD=la-contraseña-de-aplicación
```

</details>

<details>
<summary><b>Google:</b> iniciar sesión</summary>

1. En [Google Cloud](https://console.cloud.google.com), configura la pantalla de consentimiento y crea un ID de cliente OAuth de tipo *Aplicación web*.
2. Añade `http://localhost:3100/api/auth/google/callback` como URI de redireccionamiento autorizado.
3. Copia los valores en `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`. Sin ellos, el botón no aparece.

</details>

<details>
<summary><b>PayPal oficial:</b> en su entorno de pruebas</summary>

*PayPal (simulado)* siempre está y no sale a internet. La integración oficial viene apagada y solo conoce el entorno de pruebas (*sandbox*): no puede cobrar dinero real.

1. En [developer.paypal.com](https://developer.paypal.com), entra en *Apps & Credentials* con *Sandbox* activado y crea una aplicación.
2. Copia *Client ID* y *Secret* en `PAYPAL_CLIENT_ID` y `PAYPAL_CLIENT_SECRET`, y pon `PAYPAL_OFICIAL=true`.
3. Paga con la cuenta de comprador de *Testing Tools > Sandbox Accounts*.

</details>

## Qué es real, qué es simulado y qué falta

| Real | Simulado | Falta |
|---|---|---|
| Reservas, precios, promociones, puntos, reembolsos y QR, con sus reglas en el servidor | Los pagos: tarjetas de prueba y PayPal simulado. Nadie escribe un número de tarjeta | Una versión publicada: hoy se ejecuta en tu equipo |
| Cuentas, roles, sesiones y permisos | La factura: no es un comprobante del SRI | La app completa publicada: necesita una API con HTTPS. La [demo](#instalar-la-app) funciona sin ella |
| Correos, Google y PayPal *sandbox*, si se configuran | El cine, los horarios, los clientes y las ventas | Avisos por internet en el teléfono: un cambio de horario se ve al abrir la app |

Otros límites: la edad se declara y se comprueba con un documento en la puerta; la cámara del navegador necesita `localhost` o HTTPS; los textos legales son de un proyecto académico.

## Cómo está organizado

```
frontend/        Web en Angular: una carpeta por función en src/app/features
backend/         API: rutas, reglas y consultas de cada módulo en src/modules
backend/db/      Esquema, migraciones y datos de ejemplo
mobile/          App para Android
docs/img/        Imágenes de este documento
```

La API responde siempre `{ "data": … }`, o `{ "code": …, "error": … }` si algo falla.

## Mi rol y créditos

Proyecto académico de 5.º semestre (Tecnologías Web), hecho en Machala, Ecuador, por [Joel](https://github.com/JoelVelasqueZz). Me encargué del diseño, la web, la API, la base de datos, la app y las pruebas.

- Se desarrolló con asistencia de Claude Code.
- Las fotos del bar y de las recompensas se generaron con la IA de Canva.
- Los pósters, títulos y tráilers pertenecen a sus estudios. Se usan solo como ejemplo en un proyecto sin fines comerciales. Parky Films no tiene relación con ellos.
- Tipografía [Archivo](mobile/licenses/Archivo-OFL.txt) (OFL) e iconos de Font Awesome Free.

## Licencia

El código tiene licencia [MIT](LICENSE). No incluye los pósters ni las marcas de terceros.

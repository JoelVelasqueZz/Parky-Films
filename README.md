# Parky Films

Sistema web de cine de extremo a extremo: cartelera, compra de entradas con selección de asientos, bar, puntos y recompensas, y un panel de administración con alertas, auditoría y configuración.

Proyecto académico de 5.º semestre (Tecnologías Web), hecho en Machala, Ecuador.

## Qué incluye

**Para el cliente**
- Cartelera, estrenos, búsqueda y detalle de película con tráiler y reseñas.
- Compra de entradas: elegir función, asientos (con zona VIP) y pagar con tarjeta o PayPal (los dos pagos son simulados).
- Bar con combos, tamaños y extras; carrito único para entradas y productos.
- Puntos por compra y catálogo de recompensas.
- Perfil, favoritas, historial de actividad, historial de compras y de puntos, sugerencias.
- Recuperación de contraseña por correo.

**Para el administrador** (`/admin`)
- Resumen con métricas y alertas generadas por triggers de la base de datos (por ejemplo, un cliente que supera cierto monto de compras).
- Gestión de películas, estrenos, funciones, bar, recompensas y usuarios.
- Configuración real: impuesto, cargo por servicio, multiplicador VIP, puntos por dólar, puntos de bienvenida y umbrales de alertas. Los cambios se aplican en toda la app.
- Registros de errores y auditoría.

## Tecnologías

| Capa | Tecnología |
|---|---|
| Frontend | Angular 22, TypeScript, Bootstrap 5 |
| Backend | Node.js, Express, JWT, Passport (Google), Nodemailer |
| Base de datos | PostgreSQL 17 en Docker |
| Correo | Gmail/SMTP (recuperación de contraseña) y EmailJS (confirmación de compra) |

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

Los usuarios de prueba (administrador y cliente) están en el arreglo `USERS` de `backend/db/seed.js`.

### 4. Arrancar

Abre dos terminales:

```bash
npm run backend     # terminal 1: API en http://localhost:3100
npm start           # terminal 2: aplicación en http://localhost:4200
```

Abre <http://localhost:4200>. Para detener la base sin perder los datos: `npm run db:down`.

Si ya tenías el proyecto y descargas una versión nueva, ejecuta `npm run install:all` y `npm run migrate`. La migración no borra datos.

Más detalles de la base, las migraciones y los scripts en [`backend/db/README.md`](backend/db/README.md).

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

El proyecto envía correos en dos lugares y **ninguno viene configurado en el repositorio**. Así, quien lo descargue no usa las cuentas de nadie más.

**Recuperación de contraseña** (backend, Nodemailer)
- Sin configurar: al pedir "Olvidé mi contraseña" el enlace aparece en la terminal del backend (`npm run backend`), nunca en la pantalla. Solo ocurre con `NODE_ENV=development`. Todo el flujo se puede probar sin correo.
- Para enviar correos reales con Gmail: activa la verificación en dos pasos, crea una *contraseña de aplicación* y añade en `backend/.env.localdb`:
  ```
  EMAIL_SERVICE=gmail
  EMAIL_USER=tu-correo@gmail.com
  EMAIL_PASSWORD=la-contraseña-de-aplicación
  ```

**Confirmación de compra** (frontend, EmailJS)
- Sin configurar: la compra funciona y simplemente no se envía el correo.
- Para activarlo necesitas tu propia cuenta gratuita de EmailJS:
  1. Crea una cuenta en [emailjs.com](https://www.emailjs.com) y conecta un servicio de correo (por ejemplo Gmail).
  2. Crea una plantilla. Los parámetros que usa están en `frontend/src/app/features/booking/ticket-email.ts` (`to_email`, `to_name`, `order_id`, `total_amount`, `movies_details`, etc.).
  3. Copia tu *Public Key*, el *Service ID* y el *Template ID*.
  4. Pégalos en `emailjs` dentro de `frontend/src/environments/environment.ts`. No subas ese archivo con tus claves a un repositorio público.

## Limitaciones

- La sesión se cierra tras 2 horas sin actividad (12 como máximo). Con "Mantener la sesión iniciada" dura 30 días.
- El inicio de sesión con Google es opcional: sin credenciales, el botón no aparece y todo lo demás funciona. Para activarlo:
  1. En [Google Cloud](https://console.cloud.google.com), configura la pantalla de consentimiento y crea un ID de cliente OAuth de tipo *Aplicación web*.
  2. Añade `http://localhost:3100/api/auth/google/callback` como URI de redireccionamiento autorizado.
  3. Copia los valores en `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` de `backend/.env.localdb` y reinicia el backend.
- Los pagos no cobran dinero real: la tarjeta no se envía a ningún banco y PayPal abre una ventana simulada.

## Estructura

```
frontend/                    Aplicación Angular (componentes independientes, signals, sin zone.js)
  src/app/core/              Sesión, interceptor, guards, errores de la API y barra y pie
  src/app/shared/            Avisos, directivas, fechas y exportación a PDF
  src/app/features/          Una carpeta por función: home, movies, booking, bar, rewards,
                             account, auth, comments y admin
  src/styles.css             Sistema de diseño (colores, tipografía, piezas compartidas)
backend/
  server.js                  Arranque de Express
  src/modules/<nombre>/      Rutas, controlador, reglas, consultas y validación de cada módulo
  src/shared/                Configuración, base de datos, errores y middleware
  db/                        Esquema, migraciones, datos de prueba y scripts (ver su README)
  public/assets/             Imágenes del catálogo, servidas por la API en /assets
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

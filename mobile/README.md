# Parky Films para Android

App nativa del cine en Kotlin y Jetpack Compose. Usa la misma API y la misma base de datos que la web: lo que se compra en una se ve en la otra, y el empleado puede validar entradas desde cualquiera de las dos.

Los precios, los asientos y las reglas los decide el servidor. La app solo pregunta y muestra.

![Cartelera, asientos, pago, entrada con QR y validación en la puerta](../docs/img/app.webp)

## Qué hace

- **Cartelera** con los horarios de hoy a la vista, próximos estrenos, búsqueda y ficha con días y formatos. Sin conexión muestra la última que cargó. Debajo, las promociones y «Elegidas para ti» según tus gustos.
- **Compra** de entradas y snacks: mapa de la sala con zoom, tipos de entrada, tiempo para pagar, desglose con el ahorro de cada promoción, puntos, factura y tarjetas de prueba, que se pueden guardar.
- **Entrada** con QR y código escrito, que abre sin conexión, y un aviso antes de la función.
- **Mis compras**: entradas y snacks, cancelar viendo antes el reembolso, y aceptar o rechazar un cambio de horario.
- **Retiro en el bar**: se muestra el QR de la compra, también sin conexión, o se escanea el de la pantalla del bar. Se ve cuándo está listo.
- **Puntos**: saldo, nivel, regalo de cumpleaños, recompensas y sus códigos, que se ven sin conexión.
- **Favoritas y reseñas**, con respuestas y me gusta. Solo reseña quien fue a la función.
- **Cuenta**: registro, correo o Google, datos personales, contraseña, gustos y permisos, recordatorios, soporte, preguntas frecuentes y eliminar la cuenta.

### Modo empleado

Aparece en el perfil solo con el rol de empleado o administrador, y el servidor comprueba ese permiso en cada acción:

- **Puerta**: valida entradas y dice si pueden pasar, cuántas personas son y qué documento pedir.
- **Bar**: se lee el QR de una compra para prepararla o entregarla, y la cola de pedidos, de «por preparar» a «entregado».
- **Canjes**: lee el código de una recompensa y dice cuál entregar.

Validar y entregar necesitan conexión. Si se corta después de enviar, la app no adivina: dice que no sabe si quedó registrado.

La pantalla con el QR del bar, el panel de administración, los filtros de funciones y el pago con PayPal de prueba están solo en la web. Las decisiones de diseño están en [`DESIGN.md`](DESIGN.md).

## Abrirla en tu computador

Necesitas la API en marcha en el puerto 3100 (pasos 1 a 4 del [README principal](../README.md#cómo-ejecutarlo)) y Android Studio con la plataforma **Android 37.1**. El proyecto usa el Java 21 que trae Studio.

1. Abre la carpeta `mobile/` en Android Studio. Él crea `local.properties` con la ruta del SDK.
2. Arranca un emulador o conecta un teléfono con Android 8 o posterior.
3. Lleva el puerto de la API al dispositivo. Hay que repetirlo cada vez que se reinicia:
   ```bash
   adb reverse tcp:3100 tcp:3100
   ```
4. Ejecuta `app`, o desde la terminal: `./gradlew installDebug`.

Si tu base es de una versión anterior, ejecuta antes `npm run migrate` en la raíz.

La versión de depuración solo admite HTTP sin cifrar hacia `localhost`. La versión `release` todavía apunta a esa misma dirección y no lo admite: publicarla exige una API con HTTPS.

### La demo, sin servidor

La variante `demo` cambia la API por una que vive en el teléfono ([`core/demo`](core/demo)). Tiene otro identificador, así que se instala junto a la normal, y no lleva el permiso de internet. Qué incluye está en el [README principal](../README.md#instalar-la-app).

```bash
./gradlew installDemo -Pparky.firma=/ruta/fuera/del/repositorio/firma.properties
```

El archivo tiene `storeFile` (una ruta relativa a él), `storePassword`, `keyAlias` y `keyPassword`. Sin esa propiedad, `assembleDemo` genera un APK sin firmar, que no se puede instalar.

Los precios, las promociones y los puntos siguen las reglas del servidor: `PricingTest` los compara con compras hechas en la API real. Si cambian las reglas o el catálogo, `node core/demo/exportar.mjs http://localhost:3100/api` vuelve a generar los datos. **Hace compras de prueba:** úsalo solo con una base temporal.

### Entrar con Google (opcional)

El botón aparece cuando la API tiene sus credenciales de Google. Además, en el mismo proyecto de Google Cloud:

1. Crea un cliente OAuth de tipo **Android** con el paquete `com.parkyfilms.app` y la huella SHA-1 de tu clave de depuración, que muestra `./gradlew signingReport`.
2. Si la pantalla de consentimiento está en pruebas, añade tu cuenta como usuario de prueba.

La app no guarda ningún identificador: se lo entrega la API.

## Pruebas

```bash
./gradlew test                      # lógica, almacenamiento y API simulada; sin emulador
./gradlew lint                      # revisión de Android
./gradlew connectedDebugAndroidTest # pantallas y accesibilidad; necesita un emulador
```

Las de pantalla incluyen la revisión de accesibilidad de Android (contraste, tamaño táctil y nombres) y leen el QR dibujado con un lector de verdad. Al terminar, Gradle desinstala la app del emulador.

## Cómo está hecha

```
app/                 Navegación y pantallas, una carpeta por función
core/model/          Tipos de la API y reglas sin Android
core/data/           Red, sesión, caché, reserva, carrito, pago y entradas
core/designsystem/   Colores, tipografía y componentes
core/demo/           API de la demo, con datos de ejemplo
```

Cada pantalla tiene un `ViewModel` con un solo estado. Todo lo que habla con el servidor pasa por la interfaz `ParkyApi`, y las pruebas la reemplazan por un doble.

| Pieza | Librería |
|---|---|
| Pantallas | Compose con Material 3, Navigation 3, Coil |
| Datos | Retrofit, OkHttp, kotlinx.serialization, Room, DataStore |
| Dependencias | Hilt |
| Google y QR | Credential Manager, ZXing para dibujar, Google Code Scanner para leer |

Las versiones están en `gradle/libs.versions.toml`.

### Decisiones que conviene conocer

- **Pago.** La clave de cada intento se guarda en el teléfono antes de enviarlo. Si se corta la red o se cierra la app, al volver pregunta con esa clave si se cobró. Los envíos nunca se repiten solos; las consultas, sí.
- **Cámara.** La abre Google Play, así que la app no pide ese permiso. Sin Google Play o si se cancela, se escribe el código.
- **Repeticiones.** Un doble toque o leer dos veces el mismo QR envía una sola petición, y el servidor registra cada entrada, pedido y código una vez.
- **Tiempo.** El contador usa la hora del servidor y el reloj interno del teléfono: cambiar la hora no lo altera.
- **Sesión.** El token se cifra con Android Keystore y queda fuera de las copias de seguridad. Al cerrar sesión se borran las entradas y los avisos.
- **Recordatorio.** Se programa en el teléfono y consulta la API antes de avisar. No pide el permiso de alarma exacta: puede llegar unos minutos tarde, o más si el teléfono está en reposo profundo.
- **Cambios del cine.** No hay avisos por internet. Un cambio de horario se ve al abrir la app o cuando llega el recordatorio.

## Si la ruta de tu usuario tiene espacios (Windows)

- `Unable to establish loopback connection`: añade a `JAVA_TOOL_OPTIONS` una carpeta corta que exista, `-Djdk.net.unixdomain.tmpdir=C:\ruta\corta`.
- Las pruebas no encuentran los archivos de Robolectric: añade también `-Dmaven.repo.local=` con la ruta corta de tu carpeta `.m2\repository` (la muestra `dir /x`).

La tipografía Archivo se incluye con su [licencia OFL](licenses/Archivo-OFL.txt).

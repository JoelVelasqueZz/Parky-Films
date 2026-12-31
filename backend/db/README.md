# Base de datos local

`schema.sql` es el esquema completo (PostgreSQL 17). Ya incluye las migraciones `migrations/001` a `011`, que sirven para poner al día una base creada antes de ellas:

- 001: columnas y tablas que el código usa y el esquema antiguo no tenía.
- 002: `alertas_sistema`, `auditoria_sistema` y sus funciones/triggers (auditoría, alertas, validación de órdenes, métricas del resumen). Sin esto el panel de administración da error al cargar alertas.
- 003: umbrales de alertas configurables (ver abajo) y alerta de cliente con compras acumuladas altas.
- 004: corrige tres vistas de reportes que inflaban las cifras (gasto por cliente, películas y productos más vendidos).
- 005: tabla `sesiones`, que permite cerrar sesiones desde el servidor, y una sola cuenta por usuario de Google. Sin ella el backend no arranca.
- 006: compra fiable. Tablas `reservas`, `reserva_asientos`, `pagos` y `entradas`; puntos usados y reembolso en los pedidos; saldo de puntos nunca negativo; ajustes de entradas y reservas. Crea las entradas de los pedidos anteriores y retira las recompensas de descuento. Sin ella el backend no arranca.
- 007: cine real. Rol empleado, datos del perfil y privacidad, clasificación e idioma, cambios de función, uso de entradas, pedidos del bar, existencias y soporte. Sin ella el backend no arranca.
- 008: géneros y formato favoritos en `usuarios`. Solo agrega dos columnas. Sin ella el backend no arranca.
- 009: cambia las rutas de imagen que dejaron de existir por las fotos del bar y de las recompensas.
- 010: promociones. Tabla con cuáles están activas y el ahorro guardado en cada compra. Sin ella el backend no arranca. Si antes creaste a mano funciones 2D para el día barato, revisa su precio: el panel guardaba el ya rebajado y ahora el descuento se aplica al pagar.
- 011: el comprobante de compra también queda como correo pendiente y se reintenta si falla. Sin ella el backend no arranca.

`003` hace que las alertas dependan de la tabla `configuracion_sistema` (claves `alerta_orden_monto`, `alerta_cliente_monto`, `alerta_cliente_dias`): el administrador cambia los umbrales desde Configuración y el trigger los lee en cada orden.

## Uso

Los comandos se ejecutan desde la raíz del proyecto y usan `backend/.env.localdb` (ver el README principal).

| Comando | Qué hace |
|---|---|
| `npm run db:up` | Levanta PostgreSQL 17 en Docker, en `127.0.0.1` y el puerto de `DB_PORT` (5442). |
| `npm run db:setup` | Crea la base si no existe, aplica el esquema y carga los datos de prueba. En una base nueva carga también la cartelera completa. Se puede repetir sin perder datos. |
| `npm run db:cartelera` | Renueva la cartelera con fechas desde hoy. **Reemplaza** películas, funciones, compras, puntos y reseñas; conserva los usuarios. |
| `npm run db:bar` | Pone el bar y las recompensas de ejemplo en una base que ya existe. Oculta los demás productos y recompensas; no toca compras ni canjes. |
| `npm run migrate` | Aplica solo las migraciones, sin tocar los datos. Para una base que ya existe. |
| `npm run db:down` | Detiene PostgreSQL. Los datos quedan en el volumen de Docker. |

- `npm --prefix backend run db:setup -- --sin-demo` no carga las compras y alertas de ejemplo.
- Cambiar `DB_PASSWORD` después de crear la base no cambia la contraseña guardada en el volumen: PostgreSQL la toma solo la primera vez.

## Archivos

- `seed.js`: 3 usuarios de prueba (arreglo `USERS`) y películas mínimas.
- `bar.js` y `actualizar-bar.js`: productos, tamaños, combos y recompensas de ejemplo.
- `actualizar-catalogo.js` y `catalogo.js`: cartelera completa, preventas, estrenos, funciones para 14 días, reseñas y compras de los usuarios que ya existan. Solo acepta una base local.
- `datos-demo-admin.sql`: compras, alertas y auditoría de ejemplo para el panel de administración.

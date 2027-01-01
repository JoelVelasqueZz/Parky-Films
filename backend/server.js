// La configuración sale siempre de backend/.env.localdb y se carga antes que el resto
require('dotenv').config({ path: require('path').join(__dirname, '.env.localdb') });

const { checkSecrets } = require('./src/shared/config/secrets');

try {
  checkSecrets();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const { createApp } = require('./src/app');
const { connectDB, query } = require('./src/shared/db');
const { reconcile } = require('./src/modules/checkout/payments.service');
const { retryRefunds, refundCancelled } = require('./src/modules/orders/cancellation.service');
const notices = require('./src/modules/orders/notices.service');
const barOrders = require('./src/modules/bar-orders/bar-orders.service');

const PORT = process.env.PORT || 3100;

/** Termina lo que quedó a medias, al arrancar y cada minuto: cobros, reembolsos y correos */
async function finishPending() {
  for (const task of [reconcile, () => refundCancelled(), retryRefunds, () => notices.sendPending(), barOrders.expire]) {
    await task().catch((error) => console.error('Error al revisar tareas pendientes:', error.message));
  }
  setTimeout(finishPending, 60 * 1000);
}

async function startServer() {
  try {
    await connectDB();
    const { rows } = await query(
      `SELECT to_regclass('public.pedidos_bar') IS NOT NULL
          AND to_regclass('public.promociones') IS NOT NULL
          AND EXISTS (SELECT 1 FROM pg_constraint
                       WHERE conname = 'avisos_pendientes_tipo_check' AND pg_get_constraintdef(oid) LIKE '%compra%')
          AND EXISTS (SELECT 1 FROM information_schema.columns
                       WHERE table_schema = 'public' AND table_name = 'usuarios' AND column_name = 'formato_favorito') AS al_dia`
    );
    if (!rows[0].al_dia) throw new Error('falta una migración de la base. Ejecuta: npm run migrate');
    createApp().listen(PORT, () => console.log(`Parky Films API en http://localhost:${PORT}/api`));
    finishPending();
  } catch (error) {
    console.error('No se pudo iniciar el servidor:', error.message);
    process.exit(1);
  }
}

process.on('SIGTERM', () => process.exit(0));
process.on('SIGINT', () => process.exit(0));

startServer();

// Pone el bar y las recompensas de ejemplo en una base LOCAL que ya existe:  npm run db:bar
// Los productos y recompensas que no están en db/bar.js se ocultan. Las compras y los canjes no se tocan.
// Todo va en una sola transacción: si algo falla, la base queda como estaba. Haz un respaldo antes.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env.localdb') });
const { Client } = require('pg');
const { cargarBar } = require('./bar');

const HOST = process.env.DB_HOST || 'localhost';
if (!['localhost', '127.0.0.1', '::1'].includes(HOST)) {
  console.error(`Este script solo corre contra una base local (DB_HOST es "${HOST}").`);
  process.exit(1);
}

(async () => {
  const db = new Client({
    host: HOST, port: +(process.env.DB_PORT || 5442), user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || undefined, database: process.env.DB_NAME || 'cine_local'
  });
  await db.connect();
  try {
    await db.query('BEGIN');
    const resumen = await cargarBar(db, { retirar: true });
    await db.query('COMMIT');
    console.log('Bar al día:', resumen);
  } catch (error) {
    await db.query('ROLLBACK').catch(() => {});
    console.error('No se cambió nada. Error:', error.message);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
})();

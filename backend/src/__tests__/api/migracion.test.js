/** La migración 005 sobre una base que ya tiene datos */
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const { crearEntorno } = require('./entorno');

describe('Migración 005', () => {
  test('se puede repetir y conserva los datos; avisa si hay cuentas de Google repetidas', async () => {
    const e = await crearEntorno();
    const sql = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'db', 'migrations', '005_sesiones.sql'), 'utf8');
    const db = new Client({ host: process.env.DB_HOST, port: +process.env.DB_PORT, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME });
    await db.connect();
    const contar = async () => (await db.query('SELECT (SELECT COUNT(*) FROM usuarios) AS u, (SELECT COUNT(*) FROM sesiones) AS s')).rows[0];
    try {
      const antes = await contar();
      await db.query(sql);
      expect(await contar()).toEqual(antes);

      // Como estaba la base antes de la migración
      await db.query('DROP TABLE sesiones; DROP INDEX idx_usuarios_oauth');
      await db.query("UPDATE usuarios SET oauth_provider = 'google', oauth_provider_id = 'repetido' WHERE role = 'cliente'");
      await expect(db.query(sql)).rejects.toThrow('mismo usuario de Google');
      await db.query("UPDATE usuarios SET oauth_provider_id = id::text WHERE oauth_provider = 'google'");
      await db.query(sql);
      expect(await contar()).toEqual({ ...antes, s: '0' });
    } finally {
      await db.end();
      await e.cerrar();
    }
  });
});

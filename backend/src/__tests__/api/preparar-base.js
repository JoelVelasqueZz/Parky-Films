// Crea una sola vez la base con el esquema. Cada archivo de pruebas trabaja sobre su propia copia.
const fs = require('fs');
const path = require('path');
const { PLANTILLA, conBase } = require('./base');

module.exports = async () => {
  await conBase('postgres', async (db) => {
    await db.query(`DROP DATABASE IF EXISTS ${PLANTILLA}`);
    await db.query(`CREATE DATABASE ${PLANTILLA}`);
  });
  const esquema = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'db', 'schema.sql'), 'utf8');
  await conBase(PLANTILLA, async (db) => {
    await db.query(esquema);
    // Dependen del día de la semana: cada prueba enciende las que necesita
    await db.query('UPDATE promociones SET activa = false');
  });
};

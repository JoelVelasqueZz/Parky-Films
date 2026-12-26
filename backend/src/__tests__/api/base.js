// Conexión a la base temporal de compose.test.yaml. Los datos son fijos a propósito:
// las pruebas no leen backend/.env.localdb, así que no pueden tocar la base de desarrollo.
const { Client } = require('pg');

const CONEXION = { host: '127.0.0.1', port: 5452, user: 'postgres', password: 'prueba' };
const PLANTILLA = 'plantilla';

async function conBase(database, accion) {
  const cliente = new Client({ ...CONEXION, database });
  await cliente.connect();
  try {
    return await accion(cliente);
  } finally {
    await cliente.end();
  }
}

module.exports = { CONEXION, PLANTILLA, conBase };

const { inspect } = require('util');
const { Pool, DatabaseError } = require('pg');

// Un error de PostgreSQL trae los datos que lo causaron (correos, textos escritos por el usuario).
// En los registros solo quedan el código, el mensaje sin esos valores y el lugar del error.
const mensajeSinDatos = (error) =>
  // Los errores de clase 22 (datos con formato inválido) citan el valor recibido entre comillas
  error.code?.startsWith('22') ? error.message.replace(/"[\s\S]*"/, '"…"') : error.message;

DatabaseError.prototype[inspect.custom] = function () {
  const pila = (this.stack || '').split('\n').filter((linea) => linea.startsWith('    at ')).join('\n');
  return `Error de PostgreSQL ${this.code}: ${mensajeSinDatos(this)}\n${pila}`;
};

// Configuración de la conexión a PostgreSQL
const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5442,
  database: process.env.DB_NAME || 'cine_local',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000
});

// Función para conectar a la base de datos
const connectDB = async () => {
  try {
    const { rows } = await pool.query('SELECT current_database() AS base');
    console.log(`Conectado a PostgreSQL (base ${rows[0].base})`);
    return pool;
  } catch (error) {
    console.error('Error conectando a PostgreSQL:', error.message);
    throw error;
  }
};

// Función para ejecutar queries
const query = async (text, params) => {
  try {
    return await pool.query(text, params);
  } catch (error) {
    // Sin los parámetros: pueden llevar datos personales
    console.error('Error en query:', mensajeSinDatos(error));
    console.error('Query:', text);
    throw error;
  }
};

// Función para transacciones
const transaction = async (callback) => {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

// Función para cerrar la conexión (útil para tests)
const closeDB = async () => {
  await pool.end();
};

pool.on('error', (err) => {
  console.error('💥 Error inesperado en el pool de PostgreSQL:', err);
  process.exit(-1);
});

module.exports = {
  pool,
  query,
  connectDB,
  transaction,
  closeDB
};
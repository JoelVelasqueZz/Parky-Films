const { inspect } = require('util');
const { Pool, DatabaseError, types } = require('pg');

// Los tipos se convierten aquí, una sola vez: PostgreSQL entrega importes (numeric) y conteos (bigint) como texto
types.setTypeParser(types.builtins.NUMERIC, Number);
types.setTypeParser(types.builtins.INT8, Number);
// Las fechas sin hora salen como «2027-01-07» y las horas como «18:30», sin pasar por la zona horaria
types.setTypeParser(types.builtins.DATE, (value) => value);
types.setTypeParser(types.builtins.TIME, (value) => value.slice(0, 5));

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
  // El cine está en Ecuador: «hoy» y «ahora» no dependen de cómo esté configurada la base
  options: '-c timezone=America/Guayaquil',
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

// Los nombres de columna salen en camelCase, también dentro de lo que arma json_build_object
const camelName = (name) => name.replace(/_([a-z0-9])/g, (_, letter) => letter.toUpperCase());

const camelCase = (value) => {
  if (Array.isArray(value)) return value.map(camelCase);
  if (value === null || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [camelName(key), camelCase(item)]));
};

/** Todas las filas, en camelCase. `db` permite usar la conexión de una transacción */
const many = async (text, params, db) => {
  const { rows } = db ? await db.query(text, params) : await query(text, params);
  return rows.map(camelCase);
};

/** La primera fila, o undefined */
const one = async (text, params, db) => (await many(text, params, db))[0];

// Función para transacciones
const transaction = async (callback) => {
  const client = await pool.connect();
  // Si la conexión se corta a mitad, falla la consulta en curso y no todo el servidor
  let broken;
  const onError = (error) => (broken = error);
  client.on('error', onError);

  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError) => (broken = rollbackError));
    throw error;
  } finally {
    client.off('error', onError);
    client.release(broken); // una conexión rota no vuelve al grupo
  }
};

// Función para cerrar la conexión (útil para tests)
const closeDB = async () => {
  await pool.end();
};

// PostgreSQL cortó una conexión en reposo: el grupo abre otra con la siguiente consulta
pool.on('error', (error) => console.error('Se cortó una conexión con PostgreSQL:', error.message));

module.exports = {
  pool,
  query,
  one,
  many,
  camelCase,
  connectDB,
  transaction,
  closeDB
};
// Prepara una copia de la base, datos mínimos y la app para un archivo de pruebas.
const { randomUUID } = require('crypto');
const bcrypt = require('bcryptjs');
const { CONEXION, PLANTILLA, conBase } = require('./base');

const CLAVE = 'clave-de-prueba';

async function crearEntorno(variables = {}) {
  const nombre = `prueba_${randomUUID().replace(/-/g, '')}`;
  await conBase('postgres', (db) => db.query(`CREATE DATABASE ${nombre} TEMPLATE ${PLANTILLA}`));

  Object.assign(process.env, {
    NODE_ENV: 'test',
    DB_HOST: CONEXION.host,
    DB_PORT: String(CONEXION.port),
    DB_USER: CONEXION.user,
    DB_PASSWORD: CONEXION.password,
    DB_NAME: nombre,
    JWT_SECRET: 'jwt-de-prueba',
    SESSION_SECRET: 'sesion-de-prueba',
    GOOGLE_CLIENT_ID: 'google-de-prueba',
    GOOGLE_CLIENT_SECRET: 'google-de-prueba',
    FRONTEND_URL: 'http://localhost:4200',
    BACKEND_URL: 'http://localhost:3100',
    EMAIL_USER: '',
    EMAIL_PASSWORD: '',
    ...variables
  });

  const request = require('supertest');
  const { createApp } = require('../../app');
  const { query, closeDB } = require('../../shared/db');
  const sessions = require('../../modules/auth/sessions.service');
  const { VERSION } = require('../../modules/legal/legal.texts');
  const app = createApp();

  const fila = async (sql, params) => (await query(sql, params)).rows[0];
  const hash = await bcrypt.hash(CLAVE, 4);
  const usuarios = {};
  for (const [clave, role] of [['admin', 'admin'], ['admin2', 'admin'], ['cliente', 'cliente'], ['otro', 'cliente'], ['temporal', 'cliente'], ['empleado', 'empleado']]) {
    usuarios[clave] = await fila(
      'INSERT INTO usuarios (nombre, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING *',
      [`Usuario ${clave}`, `${clave}@cine.test`, hash, role]
    );
    usuarios[clave].token = await sessions.open(usuarios[clave].id);
    // Ya aceptaron los términos vigentes: sin eso no podrían comprar
    await query('INSERT INTO aceptaciones (usuario_id, version, mayor_de_15) VALUES ($1, $2, true)', [usuarios[clave].id, VERSION]);
  }

  const ids = {};
  ids.pelicula = (await fila(
    `INSERT INTO peliculas (titulo, sinopsis, fecha_estreno, genero, anio, director)
     VALUES ('Película de prueba', 'Sinopsis', CURRENT_DATE, 'Drama', 2026, 'Directora') RETURNING id`)).id;
  ids.funcion = (await fila(
    `INSERT INTO funciones_cine (pelicula_id, fecha, hora, sala, precio, asientos_disponibles)
     VALUES ($1, CURRENT_DATE + 3, '20:00', 'Sala 1', 5, 20) RETURNING id`, [ids.pelicula])).id;
  ids.asiento = (await fila(
    `INSERT INTO asientos (funcion_id, fila, numero, precio, esta_ocupado) VALUES ($1, 'A', 1, 5, true) RETURNING id`, [ids.funcion])).id;
  await query(`INSERT INTO asientos (funcion_id, fila, numero, precio) VALUES ($1, 'A', 2, 5)`, [ids.funcion]);
  ids.producto = (await fila(
    `INSERT INTO productos_bar (nombre, descripcion, precio, categoria) VALUES ('Nachos', 'Con queso', 4, 'Snacks') RETURNING id`)).id;
  ids.recompensa = (await fila(
    `INSERT INTO recompensas (nombre, descripcion, categoria, puntos_requeridos, tipo, stock)
     VALUES ('Combo', 'Combo de prueba', 'bar', 10, 'producto', 5) RETURNING id`)).id;

  const crearOrden = async (dueno, estado = 'pendiente') => (await fila(
    `INSERT INTO ordenes (usuario_id, total, subtotal, metodo_pago, estado) VALUES ($1, 10, 9, 'PayPal', $2) RETURNING id`,
    [usuarios[dueno].id, estado])).id;
  const crearCanje = async (dueno, codigo) => {
    await query(
      `INSERT INTO canjes_recompensas (usuario_id, recompensa_id, codigo_canje, puntos_usados, fecha_expiracion)
       VALUES ($1, $2, $3, 10, CURRENT_TIMESTAMP + INTERVAL '30 days')`, [usuarios[dueno].id, ids.recompensa, codigo]);
    return codigo;
  };
  const crearComentario = async (dueno, estado = 'activo') => (await fila(
    `INSERT INTO comentarios (usuario_id, tipo, titulo, contenido, estado)
     VALUES ($1, 'sugerencia', 'Un título', 'Un contenido de prueba', $2) RETURNING id`, [usuarios[dueno].id, estado])).id;

  /** Una compra de una función que ya pasó: lo que hace falta para poder reseñar la película */
  const irAlCine = async (dueno, peliculaId) => {
    const funcionId = (await fila(
      `INSERT INTO funciones_cine (pelicula_id, fecha, hora, sala, precio) VALUES ($1, CURRENT_DATE - 1, '20:00', 'Sala 5', 5) RETURNING id`,
      [peliculaId])).id;
    await query(
      'INSERT INTO orden_items_peliculas (orden_id, funcion_id, cantidad, precio_unitario, subtotal) VALUES ($1, $2, 1, 5, 5)',
      [await crearOrden(dueno, 'completada'), funcionId]);
  };

  // pedir('put', '/movies/1', 'cliente', { ... }): sin usuario, la petición va sin sesión
  const pedir = (metodo, ruta, usuario, cuerpo) => {
    const peticion = request(app)[metodo](`/api${ruta}`);
    if (usuario) peticion.set('Authorization', `Bearer ${usuarios[usuario].token}`);
    return cuerpo === undefined ? peticion : peticion.send(cuerpo);
  };

  const cerrar = async () => {
    await closeDB();
    await conBase('postgres', (db) => db.query(`DROP DATABASE IF EXISTS ${nombre} WITH (FORCE)`));
  };

  return { app, request, pedir, query, usuarios, ids, crearOrden, crearCanje, crearComentario, irAlCine, cerrar, CLAVE };
}

module.exports = { crearEntorno };

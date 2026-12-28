const { query, one, many } = require('../../shared/db');

const listByUser = (userId) =>
  many(
    `SELECT f.id, f.pelicula_id, f.fecha_agregada,
            p.titulo, p.poster, p.genero, p.anio, p.rating, p.director, p.duracion
       FROM favoritas f
       JOIN peliculas p ON f.pelicula_id = p.id
      WHERE f.usuario_id = $1 AND p.activo = true
      ORDER BY f.fecha_agregada DESC`,
    [userId]
  );

const find = (userId, movieId) => one('SELECT id FROM favoritas WHERE usuario_id = $1 AND pelicula_id = $2', [userId, movieId]);

const add = (userId, movieId) =>
  one(
    `INSERT INTO favoritas (usuario_id, pelicula_id, fecha_agregada)
     VALUES ($1, $2, CURRENT_TIMESTAMP)
     RETURNING id, usuario_id, pelicula_id, fecha_agregada`,
    [userId, movieId]
  );

const remove = (userId, movieId) =>
  one('DELETE FROM favoritas WHERE usuario_id = $1 AND pelicula_id = $2 RETURNING id, pelicula_id', [userId, movieId]);

const removeAll = async (userId) => (await query('DELETE FROM favoritas WHERE usuario_id = $1', [userId])).rowCount;

module.exports = { listByUser, find, add, remove, removeAll };

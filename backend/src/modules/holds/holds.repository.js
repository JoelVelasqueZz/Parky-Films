const { one, many } = require('../../shared/db');

// Sigue valiendo mientras no venza o mientras se está cobrando
const IN_FORCE = "(r.estado = 'en_pago' OR (r.estado = 'activa' AND r.vence > now()))";

/** Las operaciones de una misma persona van de una en una */
const lockUser = (userId, db) => db.query('SELECT 1 FROM usuarios WHERE id = $1 FOR NO KEY UPDATE', [userId]);

/** La reserva sin terminar de una persona, aunque ya haya vencido */
const findUnfinished = (userId, db) =>
  one(
    `SELECT r.id, r.funcion_id, r.estado, r.vence, ${IN_FORCE} AS vigente
       FROM reservas r WHERE r.usuario_id = $1 AND r.estado IN ('activa', 'en_pago')`,
    [userId],
    db
  );

const findById = (id, db) =>
  one(
    `SELECT r.id, r.usuario_id, r.funcion_id, r.estado, r.vence, ${IN_FORCE} AS vigente FROM reservas r WHERE r.id = $1
     ${db ? 'FOR UPDATE' : ''}`,
    [id],
    db
  );

const findSeats = (showtimeId, seatIds, db) =>
  many(
    `SELECT id, fila || numero AS asiento, esta_ocupado, esta_deshabilitado FROM asientos
      WHERE funcion_id = $1 AND id = ANY($2) ORDER BY id FOR UPDATE`,
    [showtimeId, seatIds],
    db
  );

/** De estos asientos, los que tiene apartados otra persona */
const findHeldByOthers = (seatIds, userId, db) =>
  many(
    `SELECT ra.asiento_id FROM reserva_asientos ra JOIN reservas r ON r.id = ra.reserva_id
      WHERE ra.asiento_id = ANY($1) AND r.usuario_id <> $2 AND ${IN_FORCE}`,
    [seatIds, userId],
    db
  );

/** Quita los asientos de reservas vencidas para poder apartarlos otra vez */
const clearSeats = (seatIds, db) => db.query('DELETE FROM reserva_asientos WHERE asiento_id = ANY($1)', [seatIds]);

const create = (userId, showtimeId, minutes, db) =>
  one(
    `INSERT INTO reservas (usuario_id, funcion_id, vence) VALUES ($1, $2, now() + make_interval(mins => $3)) RETURNING id`,
    [userId, showtimeId, minutes],
    db
  );

const replaceSeats = async (holdId, seats, db) => {
  await db.query('DELETE FROM reserva_asientos WHERE reserva_id = $1', [holdId]);
  await db.query(
    `INSERT INTO reserva_asientos (asiento_id, reserva_id, tipo_entrada)
     SELECT s.id, $1, s.tipo FROM jsonb_to_recordset($2) AS s(id int, tipo text)`,
    [holdId, JSON.stringify(seats.map((seat) => ({ id: seat.asientoId, tipo: seat.tipoEntrada })))]
  );
};

const setState = (holdId, state, db) => db.query('UPDATE reservas SET estado = $2 WHERE id = $1', [holdId, state]);

/** Termina una reserva y suelta sus asientos */
const finish = async (holdId, state, db) => {
  await db.query('DELETE FROM reserva_asientos WHERE reserva_id = $1', [holdId]);
  await setState(holdId, state, db);
};

/** La reserva con su función y sus asientos, con el precio que tienen ahora */
const findDetail = (holdId, db) =>
  one(
    `SELECT r.id, r.usuario_id, r.estado, r.vence, now() AS hora_servidor, ${IN_FORCE} AS vigente,
            json_build_object(
              'id', f.id, 'fecha', f.fecha, 'hora', to_char(f.hora, 'HH24:MI'), 'sala', f.sala, 'formato', f.formato,
              'precio', f.precio, 'pelicula_id', p.id, 'pelicula_titulo', p.titulo, 'pelicula_poster', p.poster,
              'idioma', f.idioma, 'clasificacion', p.clasificacion,
              'a_la_venta', f.activo AND f.estado = 'programada' AND p.activo AND f.fecha + f.hora > LOCALTIMESTAMP
            ) AS funcion,
            COALESCE((
              SELECT json_agg(json_build_object(
                       'asiento_id', a.id, 'asiento', a.fila || a.numero, 'es_vip', a.es_vip,
                       'tipo_entrada', ra.tipo_entrada, 'precio_asiento', a.precio
                     ) ORDER BY a.fila, a.numero)
                FROM reserva_asientos ra JOIN asientos a ON a.id = ra.asiento_id WHERE ra.reserva_id = r.id
            ), '[]') AS asientos
       FROM reservas r JOIN funciones_cine f ON f.id = r.funcion_id JOIN peliculas p ON p.id = f.pelicula_id
      WHERE r.id = $1`,
    [holdId],
    db
  );

module.exports = {
  lockUser, findUnfinished, findById, findSeats, findHeldByOthers, clearSeats, create, replaceSeats, setState, finish, findDetail
};

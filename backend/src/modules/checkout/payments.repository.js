const { one, many } = require('../../shared/db');

const COLUMNS = `p.id, p.usuario_id, p.clave, p.huella, p.reserva_id, p.metodo, p.estado, p.total, p.puntos, p.compra, p.motivo,
  p.paypal_orden_id, p.paypal_captura_id, p.orden_id, p.fecha_creacion, p.fecha_actualizacion,
  p.fecha_actualizacion < now() - interval '1 minute' AS atascado`;

const findByKey = (userId, key, db) =>
  one(`SELECT ${COLUMNS} FROM pagos p WHERE p.usuario_id = $1 AND p.clave = $2`, [userId, key], db);

/** El pago aprobado de una compra, con su desglose */
const findByOrder = (orderId) => one(`SELECT ${COLUMNS} FROM pagos p WHERE p.orden_id = $1`, [orderId]);

/** El intento, bloqueado hasta el final de la transacción */
const lock = (id, db) => one(`SELECT ${COLUMNS} FROM pagos p WHERE p.id = $1 FOR UPDATE`, [id], db);

const create = ({ userId, key, fingerprint, holdId, method, state, total, points, purchase }, db) =>
  one(
    `INSERT INTO pagos (usuario_id, clave, huella, reserva_id, metodo, estado, total, puntos, compra)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    [userId, key, fingerprint, holdId, method, state, total, points, JSON.stringify(purchase)],
    db
  );

const COLUMN = {
  state: 'estado',
  reason: 'motivo',
  paypalOrderId: 'paypal_orden_id',
  paypalCaptureId: 'paypal_captura_id',
  orderId: 'orden_id'
};

/** Cambia solo lo que llega */
const update = (id, changes, db) => {
  const names = Object.keys(changes);
  return one(
    `UPDATE pagos SET ${names.map((name, i) => `${COLUMN[name]} = $${i + 2}`).join(', ')}, fecha_actualizacion = now()
      WHERE id = $1 RETURNING id`,
    [id, ...names.map((name) => changes[name])],
    db
  );
};

/** Cobros que llevan más de un minuto sin resolverse: el servidor se detuvo o PayPal no contestó */
const findStuck = () =>
  many(
    `SELECT ${COLUMNS} FROM pagos p
      WHERE p.estado = 'en_proceso' AND p.fecha_actualizacion < now() - interval '1 minute' ORDER BY p.fecha_actualizacion LIMIT 50`
  );

module.exports = { findByKey, findByOrder, lock, create, update, findStuck };

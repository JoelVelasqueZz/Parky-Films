const { one, many } = require('../../shared/db');

const COLUMNS = 'id, nombre, correo, motivo, mensaje, estado, respuesta, fecha_creacion, fecha_atencion';

const insert = ({ userId, nombre, correo, motivo, mensaje }) =>
  one(
    `INSERT INTO solicitudes_soporte (usuario_id, nombre, correo, motivo, mensaje) VALUES ($1, $2, $3, $4, $5)
     RETURNING id, fecha_creacion`,
    [userId, nombre, correo, motivo, mensaje]
  );

/** Las pendientes primero, de la más antigua a la más nueva: hay un plazo para responderlas */
const findAll = () =>
  many(`SELECT ${COLUMNS} FROM solicitudes_soporte
         ORDER BY estado = 'atendida', CASE WHEN estado = 'pendiente' THEN fecha_creacion END, fecha_creacion DESC LIMIT 200`);

const findByUser = (userId) =>
  many(`SELECT ${COLUMNS} FROM solicitudes_soporte WHERE usuario_id = $1 ORDER BY fecha_creacion DESC LIMIT 50`, [userId]);

const attend = (id, respuesta) =>
  one(
    `UPDATE solicitudes_soporte SET estado = 'atendida', respuesta = $2, fecha_atencion = now() WHERE id = $1
     RETURNING ${COLUMNS}`,
    [id, respuesta]
  );

module.exports = { insert, findAll, findByUser, attend };

const { one, many } = require('../../shared/db');

/** Con el combo que lleva el descuento, si todavía se vende */
const findAll = (db) =>
  many(
    `SELECT pr.clave, pr.activa, pr.producto_id, pb.nombre AS producto_nombre, pb.imagen AS producto_imagen,
            COALESCE(pb.disponible AND pb.es_combo AND NOT pb.eliminado, false) AS producto_disponible
       FROM promociones pr LEFT JOIN productos_bar pb ON pb.id = pr.producto_id`,
    [],
    db
  );

const update = (key, { activa, productoId }) =>
  one(
    `UPDATE promociones SET activa = COALESCE($2, activa), producto_id = CASE WHEN $3 THEN $4::int ELSE producto_id END
      WHERE clave = $1 RETURNING clave`,
    [key, activa ?? null, productoId !== undefined, productoId ?? null]
  );

module.exports = { findAll, update };

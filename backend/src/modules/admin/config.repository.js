const { query, one, many } = require('../../shared/db');

const COLUMNS = 'id, clave, valor, descripcion, tipo, fecha_actualizacion';

const findAll = () => many(`SELECT ${COLUMNS} FROM configuracion_sistema ORDER BY id`);

const findType = async (key) => (await one('SELECT tipo FROM configuracion_sistema WHERE clave = $1', [key]))?.tipo;

const update = (key, value) =>
  one(
    `UPDATE configuracion_sistema SET valor = $1, fecha_actualizacion = CURRENT_TIMESTAMP
     WHERE clave = $2 RETURNING ${COLUMNS}`,
    [value, key]
  );

/**
 * El multiplicador VIP se guarda en el precio de cada asiento al generarlo: se actualizan los asientos VIP libres
 * de funciones que aún no pasaron. Los ya vendidos conservan el precio que pagó el cliente
 */
const repriceFreeVipSeats = async (multiplier) => {
  const { rowCount } = await query(
    `UPDATE asientos a
        SET precio = ROUND(f.precio * $1::numeric, 2)
       FROM funciones_cine f
      WHERE a.funcion_id = f.id AND a.es_vip = true AND a.esta_ocupado = false AND f.fecha >= CURRENT_DATE`,
    [multiplier]
  );
  return rowCount;
};

module.exports = { findAll, findType, update, repriceFreeVipSeats };

// Las compras anteriores al código de entrada, con una función que todavía no empieza, también necesitan su QR.
// Se ejecuta después de las migraciones. Repetirlo no cambia los códigos que ya existen.
const { newCode } = require('../src/shared/ticket-code');

async function completarCodigos(db) {
  const { rows } = await db.query(
    `SELECT DISTINCT o.id FROM ordenes o
       JOIN orden_items_peliculas i ON i.orden_id = o.id
       JOIN funciones_cine f ON f.id = i.funcion_id
      WHERE o.estado = 'completada' AND o.codigo_entrada IS NULL AND f.fecha + f.hora > LOCALTIMESTAMP`
  );
  for (const { id } of rows) {
    await db.query('UPDATE ordenes SET codigo_entrada = $2 WHERE id = $1 AND codigo_entrada IS NULL', [id, newCode()]);
  }
  return rows.length;
}

module.exports = { completarCodigos };

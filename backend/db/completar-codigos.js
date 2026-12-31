// Las compras anteriores al código, con una función que no empieza o snacks por retirar, también necesitan su QR.
// Se ejecuta después de las migraciones. Repetirlo no cambia los códigos que ya existen.
const { newCode } = require('../src/shared/ticket-code');

async function completarCodigos(db) {
  const { rows } = await db.query(
    `SELECT o.id FROM ordenes o
      WHERE o.estado = 'completada' AND o.codigo_entrada IS NULL
        AND (EXISTS (SELECT 1 FROM orden_items_peliculas i JOIN funciones_cine f ON f.id = i.funcion_id
                      WHERE i.orden_id = o.id AND f.fecha + f.hora > LOCALTIMESTAMP)
          OR EXISTS (SELECT 1 FROM pedidos_bar WHERE orden_id = o.id AND estado IN ('pagado', 'preparando', 'listo')))`
  );
  for (const { id } of rows) {
    await db.query('UPDATE ordenes SET codigo_entrada = $2 WHERE id = $1 AND codigo_entrada IS NULL', [id, newCode()]);
  }
  return rows.length;
}

module.exports = { completarCodigos };

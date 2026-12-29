const { one, many, transaction } = require('../../shared/db');

// Cada lista sale de su propia consulta: unir las tres tablas a la vez repetía sus filas
const lista = (tabla, columnas, orden) => `
  COALESCE((SELECT json_agg(json_build_object(${columnas}) ORDER BY ${orden}) FROM ${tabla} t WHERE t.producto_id = pb.id), '[]')`;

const SELECT = `
  SELECT pb.*,
         ${lista('producto_tamanos', "'id', t.id, 'nombre', t.nombre, 'precio', t.precio", 't.precio, t.id')} AS tamanos,
         ${lista('producto_extras', "'id', t.id, 'nombre', t.nombre, 'precio', t.precio", 't.precio, t.id')} AS extras,
         ${lista('combo_items', "'id', t.id, 'item_nombre', t.item_nombre", 't.id')} AS combo_items
    FROM productos_bar pb
   WHERE pb.eliminado = false`;

const findAll = () => many(`${SELECT} ORDER BY pb.categoria, pb.nombre`);

const findMany = (ids, db) => many(`${SELECT} AND pb.id = ANY($1)`, [ids], db);

const findById = async (id, db) => (await findMany([id], db))[0];

const categories = () =>
  many(`
    SELECT categoria, COUNT(*) AS total_productos
      FROM productos_bar
     WHERE eliminado = false
     GROUP BY categoria
     ORDER BY categoria`);

// ==================== ESCRITURA ====================

const addSizes = async (db, productId, sizes = []) => {
  for (const { nombre, precio } of sizes) {
    await db.query('INSERT INTO producto_tamanos (producto_id, nombre, precio) VALUES ($1, $2, $3)', [productId, nombre, precio]);
  }
};

const addExtras = async (db, productId, extras = []) => {
  for (const { nombre, precio } of extras) {
    await db.query('INSERT INTO producto_extras (producto_id, nombre, precio) VALUES ($1, $2, $3)', [productId, nombre, precio]);
  }
};

const addComboItems = async (db, productId, items = []) => {
  for (const { itemNombre } of items) {
    await db.query('INSERT INTO combo_items (producto_id, item_nombre) VALUES ($1, $2)', [productId, itemNombre]);
  }
};

/** El producto y sus listas se guardan juntos o no se guarda nada */
const create = (data) => transaction(async (db) => {
  const { id } = await one(
    `INSERT INTO productos_bar (nombre, descripcion, precio, categoria, imagen, disponible, es_combo, descuento, existencias, eliminado)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, false)
     RETURNING id`,
    [
      data.nombre,
      data.descripcion || null,
      data.precio,
      data.categoria,
      data.imagen || null,
      data.disponible !== false,
      data.esCombo || false,
      data.descuento || 0,
      data.existencias ?? null
    ],
    db
  );
  await addSizes(db, id, data.tamanos ?? []);
  await addExtras(db, id, data.extras ?? []);
  if (data.esCombo) await addComboItems(db, id, data.comboItems ?? []);
  return findById(id, db);
});

/** Lo que no llega se conserva; una lista que llega sustituye a la anterior */
const update = (id, data) => transaction(async (db) => {
  const updated = await one(
    `UPDATE productos_bar SET
        nombre = COALESCE($1, nombre),
        descripcion = COALESCE($2, descripcion),
        precio = COALESCE($3, precio),
        categoria = COALESCE($4, categoria),
        imagen = COALESCE($5, imagen),
        disponible = COALESCE($6, disponible),
        es_combo = COALESCE($7, es_combo),
        descuento = COALESCE($8, descuento),
        existencias = CASE WHEN $10::boolean THEN $11::int ELSE existencias END,
        fecha_actualizacion = CURRENT_TIMESTAMP
      WHERE id = $9 AND eliminado = false
      RETURNING id`,
    [
      data.nombre || null,
      data.descripcion || null,
      data.precio || null,
      data.categoria || null,
      data.imagen || null,
      data.disponible ?? null,
      data.esCombo ?? null,
      data.descuento ?? null,
      id,
      // Vacío significa sin límite: solo cambia si llega
      data.existencias !== undefined,
      data.existencias ?? null
    ],
    db
  );
  if (!updated) return undefined;

  if (data.tamanos !== undefined) {
    await db.query('DELETE FROM producto_tamanos WHERE producto_id = $1', [id]);
    await addSizes(db, id, data.tamanos);
  }
  if (data.extras !== undefined) {
    await db.query('DELETE FROM producto_extras WHERE producto_id = $1', [id]);
    await addExtras(db, id, data.extras);
  }
  if (data.comboItems !== undefined) {
    await db.query('DELETE FROM combo_items WHERE producto_id = $1', [id]);
    if (data.esCombo) await addComboItems(db, id, data.comboItems);
  }
  return findById(id, db);
});

/** Aparta unidades al cobrar. Devuelve false si ya no alcanzan; sin límite, siempre alcanzan */
const takeStock = async (productId, quantity, db) =>
  Boolean(
    await one(
      `UPDATE productos_bar SET existencias = existencias - $2::int
        WHERE id = $1 AND (existencias IS NULL OR existencias >= $2::int) RETURNING id`,
      [productId, quantity],
      db
    )
  );

/** El cobro no se hizo: las unidades vuelven */
const returnStock = (productId, quantity, db) =>
  db.query('UPDATE productos_bar SET existencias = existencias + $2 WHERE id = $1 AND existencias IS NOT NULL', [productId, quantity]);

const toggleAvailability = (id) =>
  one(
    `UPDATE productos_bar SET disponible = NOT disponible, fecha_actualizacion = CURRENT_TIMESTAMP
      WHERE id = $1 AND eliminado = false
      RETURNING *`,
    [id]
  );

/** El producto no se borra: queda marcado como eliminado */
const remove = (id) =>
  one(
    `UPDATE productos_bar SET eliminado = true, fecha_actualizacion = CURRENT_TIMESTAMP
      WHERE id = $1 AND eliminado = false
      RETURNING *`,
    [id]
  );

module.exports = { findAll, findMany, findById, categories, create, update, takeStock, returnStock, toggleAvailability, remove };

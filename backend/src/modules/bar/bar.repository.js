const { query, one, many } = require('../../shared/db');

// Lista de una tabla hija dentro de cada producto
const lista = (alias, campo) => `
  COALESCE(
    json_agg(json_build_object('id', ${alias}.id, ${campo})) FILTER (WHERE ${alias}.id IS NOT NULL),
    '[]'
  )`;

const findAll = () =>
  many(`
    SELECT pb.*,
           ${lista('pt', "'nombre', pt.nombre, 'precio', pt.precio")} AS tamanos,
           ${lista('pe', "'nombre', pe.nombre, 'precio', pe.precio")} AS extras,
           ${lista('ci', "'item_nombre', ci.item_nombre")} AS combo_items
      FROM productos_bar pb
      LEFT JOIN producto_tamanos pt ON pb.id = pt.producto_id
      LEFT JOIN producto_extras pe ON pb.id = pe.producto_id
      LEFT JOIN combo_items ci ON pb.id = ci.producto_id
     WHERE pb.eliminado = false
     GROUP BY pb.id
     ORDER BY pb.categoria, pb.nombre`);

const findById = async (id) => {
  const product = await one('SELECT * FROM productos_bar WHERE id = $1 AND eliminado = false', [id]);
  if (!product) return undefined;

  const [tamanos, extras, comboItems] = await Promise.all([
    many('SELECT DISTINCT id, nombre, precio FROM producto_tamanos WHERE producto_id = $1 ORDER BY precio ASC', [id]),
    many('SELECT DISTINCT id, nombre, precio FROM producto_extras WHERE producto_id = $1 ORDER BY precio ASC', [id]),
    many('SELECT DISTINCT id, item_nombre FROM combo_items WHERE producto_id = $1 ORDER BY id ASC', [id])
  ]);
  return { ...product, tamanos, extras, comboItems };
};

const categories = () =>
  many(`
    SELECT categoria, COUNT(*) AS total_productos
      FROM productos_bar
     WHERE eliminado = false
     GROUP BY categoria
     ORDER BY categoria`);

// ==================== ESCRITURA ====================

const addSizes = async (productId, sizes = []) => {
  for (const { nombre, precio } of sizes) {
    await query('INSERT INTO producto_tamanos (producto_id, nombre, precio) VALUES ($1, $2, $3)', [productId, nombre, precio]);
  }
};

const addExtras = async (productId, extras = []) => {
  for (const { nombre, precio } of extras) {
    await query('INSERT INTO producto_extras (producto_id, nombre, precio) VALUES ($1, $2, $3)', [productId, nombre, precio]);
  }
};

const addComboItems = async (productId, items = []) => {
  for (const { itemNombre } of items) {
    await query('INSERT INTO combo_items (producto_id, item_nombre) VALUES ($1, $2)', [productId, itemNombre]);
  }
};

const create = async (data) => {
  const { id } = await one(
    `INSERT INTO productos_bar (nombre, descripcion, precio, categoria, imagen, disponible, es_combo, descuento, eliminado)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, false)
     RETURNING id`,
    [
      data.nombre,
      data.descripcion || null,
      data.precio,
      data.categoria,
      data.imagen || null,
      data.disponible !== false,
      data.esCombo || false,
      data.descuento || 0
    ]
  );
  await addSizes(id, data.tamanos ?? []);
  await addExtras(id, data.extras ?? []);
  if (data.esCombo) await addComboItems(id, data.comboItems ?? []);
  return findById(id);
};

/** Lo que no llega se conserva; una lista que llega sustituye a la anterior */
const update = async (id, data) => {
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
      id
    ]
  );
  if (!updated) return undefined;

  if (data.tamanos !== undefined) {
    await query('DELETE FROM producto_tamanos WHERE producto_id = $1', [id]);
    await addSizes(id, data.tamanos);
  }
  if (data.extras !== undefined) {
    await query('DELETE FROM producto_extras WHERE producto_id = $1', [id]);
    await addExtras(id, data.extras);
  }
  if (data.comboItems !== undefined) {
    await query('DELETE FROM combo_items WHERE producto_id = $1', [id]);
    if (data.esCombo) await addComboItems(id, data.comboItems);
  }
  return findById(id);
};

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

module.exports = { findAll, findById, categories, create, update, toggleAvailability, remove };

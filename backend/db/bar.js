// El bar y las recompensas de ejemplo. No hay marcas reales; las fotos se hicieron con Canva para este proyecto

// El precio de un producto con tamaños es el del más pequeño
const canguil = (extra = 0) => [['Pequeño', 3 + extra], ['Mediano', 4 + extra], ['Grande', 5 + extra], ['Gigante', 6 + extra]];
const vaso = (extra = 0) => [['Mediano, 16 oz', 2.5 + extra], ['Grande, 22 oz', 3 + extra], ['Gigante, 32 oz', 3.75 + extra]];
const CON_CANGUIL = [['Mantequilla extra', 0.5], ['Caramelo', 0.75], ['Queso en polvo', 0.5]];

// nombre, foto, categoría, precio o tamaños, descripción, y lo que además lleve
const BAR = [
  ['Combo clásico', 'combo-clasico', 'Combos', 8.5, 'Lo de siempre, para una persona.', { incluye: ['Canguil mediano', 'Bebida grande', 'Barra de chocolate'] }],
  ['Combo para dos', 'combo-para-dos', 'Combos', 9.5, 'Un canguil para compartir y una bebida para cada uno.', { incluye: ['Canguil grande', '2 bebidas grandes'] }],
  ['Combo familiar', 'combo-familiar', 'Combos', 14, 'Alcanza para tres o cuatro.', { descuento: 1.5, incluye: ['Canguil gigante', '2 bebidas grandes', 'Gomitas', 'Barra de chocolate'] }],
  ['Combo infantil', 'combo-infantil', 'Combos', 6.5, 'En tamaño para manos pequeñas.', { incluye: ['Canguil pequeño', 'Bebida mediana', 'Gomitas'] }],
  ['Combo nachos', 'combo-nachos', 'Combos', 6, 'Nachos con su queso y algo frío.', { incluye: ['Nachos con queso', 'Bebida grande'] }],
  ['Combo hot dog', 'combo-hot-dog', 'Combos', 7.5, 'Una comida completa antes de la función.', { incluye: ['Hot dog', 'Papas fritas', 'Bebida grande'] }],
  ['Combo hamburguesa', 'combo-hamburguesa', 'Combos', 9, 'Para llegar directo de la oficina.', { incluye: ['Hamburguesa', 'Papas fritas', 'Bebida grande'] }],
  ['Combo dulce', 'combo-dulce', 'Combos', 7, 'Todo el postre de una vez.', { incluye: ['Helado de dos sabores', 'Brownie', 'Gomitas'] }],
  ['Café y brownie', 'cafe-y-brownie', 'Combos', 3.75, 'Para la función de la noche.', { incluye: ['Café', 'Brownie'] }],

  ['Canguil clásico', 'canguil-clasico', 'Canguil', canguil(), 'Recién reventado, con sal y mantequilla.', { extras: CON_CANGUIL }],
  ['Canguil dulce', 'canguil-dulce', 'Canguil', canguil(0.5), 'Bañado en caramelo crujiente.', { extras: CON_CANGUIL }],
  ['Canguil con queso', 'canguil-queso', 'Canguil', canguil(0.5), 'Cubierto de queso cheddar.', { extras: CON_CANGUIL }],
  ['Canguil con chocolate', 'canguil-chocolate', 'Canguil', canguil(0.75), 'Con hilos de chocolate negro.', { extras: CON_CANGUIL }],
  ['Canguil mixto', 'canguil-mixto', 'Canguil', canguil(0.5), 'Mitad de sal y mitad de caramelo.', { extras: CON_CANGUIL }],

  ['Hot dog', 'hot-dog', 'Comida', 3.5, 'Salchicha a la plancha con mostaza.'],
  ['Hamburguesa', 'hamburguesa', 'Comida', 5.5, 'Carne de res, queso, lechuga y tomate.'],
  ['Pizza personal', 'pizza', 'Comida', 5, 'De pepperoni, recién salida del horno.'],
  ['Alitas', 'alitas', 'Comida', 5.5, 'Seis alitas en salsa BBQ.'],
  ['Papas fritas', 'papas', 'Comida', 2.5, 'Crocantes, en cono.'],
  ['Salchipapa', 'salchipapa', 'Comida', 3.75, 'Con mayonesa y salsa de tomate.'],
  ['Tequeños', 'tequenos', 'Comida', 4, 'Seis tequeños de queso con salsa para mojar.'],
  ['Empanada de viento', 'empanada', 'Comida', 2, 'Rellena de queso y espolvoreada con azúcar.'],
  ['Tostado', 'tostado', 'Comida', 3, 'De jamón y queso, a la plancha.'],
  ['Nachos con queso', 'nachos', 'Comida', 4, 'Tortillas de maíz con salsa de queso caliente.', { extras: [['Queso extra', 0.75], ['Jalapeños', 0.5], ['Guacamole', 1]] }],
  ['Pretzel', 'pretzel', 'Comida', 3, 'Horneado, con sal gruesa.'],

  ['Cola', 'cola', 'Bebidas', vaso(), 'Con hielo.'],
  ['Limonada', 'limonada', 'Bebidas', vaso(), 'Limón fresco con hielo.'],
  ['Gaseosa de naranja', 'gaseosa-naranja', 'Bebidas', vaso(), 'Con hielo.'],
  ['Té helado', 'te-helado', 'Bebidas', vaso(), 'Té negro con durazno.'],
  ['Granizado de mora', 'granizado-mora', 'Bebidas', vaso(0.5), 'Mora de Castilla y hielo picado.'],
  ['Batido de frutilla', 'batido-frutilla', 'Bebidas', vaso(1), 'Con leche y crema batida.'],
  ['Agua', 'agua', 'Bebidas', 1.25, 'Sin gas, 500 ml.'],
  ['Agua con gas', 'agua-con-gas', 'Bebidas', 1.5, 'En botella, 500 ml.'],
  ['Café', 'cafe', 'Bebidas', 2, 'Pasado al momento, 8 oz.'],
  ['Capuchino', 'capuchino', 'Bebidas', 2.75, 'Con espuma de leche, 8 oz.'],
  ['Chocolate caliente', 'chocolate-caliente', 'Bebidas', 2.75, 'Hecho con cacao ecuatoriano, 8 oz.'],

  ['Gomitas', 'gomitas', 'Dulces', 2.5, 'Seis sabores de fruta.'],
  ['Barra de chocolate', 'barra-chocolate', 'Dulces', 2.5, 'Cacao con leche, 50 g.'],
  ['Helado', 'helado', 'Dulces', 3, 'Una bola de vainilla y una de chocolate.'],
  ['Algodón de azúcar', 'algodon-azucar', 'Dulces', 2, 'Hecho al momento.'],
  ['Brownie', 'brownie', 'Dulces', 2.5, 'De chocolate, húmedo por dentro.'],
  ['Maní dulce', 'mani-dulce', 'Dulces', 2, 'Garrapiñado, en cono.'],
  ['Dona de chocolate', 'dona', 'Dulces', 2, 'Con chispas de colores.'],
  ['Galleta con chocolate', 'galleta', 'Dulces', 1.75, 'Grande y con trozos de chocolate.'],
  ['Paleta de mora', 'paleta-mora', 'Dulces', 1.5, 'De fruta natural.'],
  ['Vaso de fruta', 'vaso-fruta', 'Dulces', 3, 'Frutilla, piña y uva picadas.']
];

// nombre, foto, categoría, puntos, tipo, valor en dólares, descripción
const REWARDS = [
  ['Café', 'bar/cafe', 'bar', 150, 'producto', 2, 'Un café de 8 oz recién pasado.'],
  ['Chocolate y gomitas', 'recompensas/chocolate-y-gomitas', 'bar', 200, 'producto', 5, 'Una barra de chocolate y una funda de gomitas.'],
  ['Canguil mediano', 'bar/canguil-clasico', 'bar', 250, 'producto', 4, 'Un canguil mediano del sabor que quieras.'],
  ['Combo clásico', 'bar/combo-clasico', 'bar', 300, 'producto', 8.5, 'Un canguil mediano, una bebida grande y un chocolate.'],
  ['Entrada 2D', 'recompensas/entrada-2d', 'peliculas', 450, 'experiencia', 0, 'Una entrada para cualquier función 2D.'],
  ['Vaso coleccionable', 'recompensas/vaso', 'especial', 500, 'producto', 8, 'El vaso de Parky Films, con su primera bebida.'],
  ['Entrada 3D', 'recompensas/entrada-3d', 'peliculas', 550, 'experiencia', 0, 'Una entrada para una función 3D, con sus gafas.'],
  ['Combo para dos', 'bar/combo-para-dos', 'bar', 600, 'paquete', 9.5, 'Un canguil grande y dos bebidas grandes.'],
  ['Bolso de tela', 'recompensas/bolso', 'especial', 650, 'producto', 12, 'Un bolso verde para llevarte todo del bar.'],
  ['Entrada IMAX', 'recompensas/imax', 'peliculas', 700, 'experiencia', 0, 'Una entrada para la pantalla más grande.'],
  ['Entrada 4DX', 'recompensas/4dx', 'peliculas', 750, 'experiencia', 0, 'Una entrada con butaca en movimiento.'],
  ['Asiento VIP', 'recompensas/vip', 'especial', 800, 'experiencia', 0, 'Una entrada para la Sala VIP, el día que quieras.'],
  ['Balde coleccionable', 'recompensas/balde', 'especial', 900, 'producto', 15, 'Un balde metálico, lleno de canguil la primera vez.'],
  ['Noche para dos', 'recompensas/noche-para-dos', 'especial', 1200, 'paquete', 20, 'Dos entradas 2D y un combo para dos.']
];

const COMBO_NOCHE_PARA_DOS = 'Combo para dos';

/**
 * Deja el bar y las recompensas de ejemplo tal como están en esta lista. Busca por nombre: lo que existe se actualiza y
 * conserva su número, porque las compras lo usan. `retirar` oculta lo que no está en la lista; nunca se borra
 */
async function cargarBar(db, { retirar = false } = {}) {
  const uno = async (sql, valores) => (await db.query(sql, valores)).rows[0];

  for (const [nombre, foto, categoria, precio, descripcion, { incluye = [], extras = [], descuento = 0 } = {}] of BAR) {
    const tamanos = Array.isArray(precio) ? precio : [];
    const datos = [nombre, descripcion, tamanos[0]?.[1] ?? precio, categoria, `assets/bar/${foto}.webp`, incluye.length > 0, descuento];
    const { id } = (await uno(
      `UPDATE productos_bar SET descripcion=$2, precio=$3, categoria=$4, imagen=$5, es_combo=$6, descuento=$7, disponible=true, eliminado=false
        WHERE id = (SELECT id FROM productos_bar WHERE lower(nombre) = lower($1) ORDER BY COALESCE(eliminado, false), id LIMIT 1) RETURNING id`, datos))
      ?? (await uno(`INSERT INTO productos_bar (nombre,descripcion,precio,categoria,imagen,es_combo,descuento) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`, datos));
    for (const tabla of ['producto_tamanos', 'producto_extras', 'combo_items']) await db.query(`DELETE FROM ${tabla} WHERE producto_id = $1`, [id]);
    for (const [tamano, valor] of tamanos) await db.query('INSERT INTO producto_tamanos (producto_id,nombre,precio) VALUES ($1,$2,$3)', [id, tamano, valor]);
    for (const [extra, valor] of extras) await db.query('INSERT INTO producto_extras (producto_id,nombre,precio) VALUES ($1,$2,$3)', [id, extra, valor]);
    for (const item of incluye) await db.query('INSERT INTO combo_items (producto_id,item_nombre) VALUES ($1,$2)', [id, item]);
  }
  for (const [nombre, foto, categoria, puntos, tipo, valor, descripcion] of REWARDS) {
    const datos = [nombre, descripcion, categoria, puntos, `assets/${foto}.webp`, tipo, valor];
    (await uno(
      `UPDATE recompensas SET descripcion=$2, categoria=$3, puntos_requeridos=$4, imagen=$5, tipo=$6, valor=$7, disponible=true
        WHERE id = (SELECT id FROM recompensas WHERE lower(nombre) = lower($1) ORDER BY id LIMIT 1) RETURNING id`, datos))
      ?? (await uno(`INSERT INTO recompensas (nombre,descripcion,categoria,puntos_requeridos,imagen,tipo,valor,stock,limite_por_usuario)
        VALUES ($1,$2,$3,$4,$5,$6,$7,50,3) RETURNING id`, datos));
  }
  await db.query(
    `UPDATE promociones SET producto_id = (SELECT id FROM productos_bar WHERE nombre = $1 AND NOT COALESCE(eliminado, false) LIMIT 1)
      WHERE clave = 'noche_dos' AND producto_id IS NULL`, [COMBO_NOCHE_PARA_DOS]);

  if (!retirar) return { productos: BAR.length, recompensas: REWARDS.length };
  const fuera = await db.query(
    'UPDATE productos_bar SET eliminado = true, disponible = false WHERE NOT COALESCE(eliminado, false) AND lower(nombre) <> ALL($1)',
    [BAR.map(([nombre]) => nombre.toLowerCase())]);
  const vencidas = await db.query('UPDATE recompensas SET disponible = false WHERE disponible AND lower(nombre) <> ALL($1)',
    [REWARDS.map(([nombre]) => nombre.toLowerCase())]);
  return { productos: BAR.length, recompensas: REWARDS.length, productosRetirados: fuera.rowCount, recompensasRetiradas: vencidas.rowCount };
}

module.exports = { BAR, REWARDS, cargarBar };

-- Los productos y recompensas de ejemplo usan fotos nuevas. Solo cambia la ruta de las imágenes que dejaron
-- de existir; los nombres, precios y compras no se tocan. Se puede repetir.
UPDATE productos_bar t
   SET imagen = 'assets/bar/' || n.nueva || '.webp'
  FROM (VALUES
    ('agua', 'agua'),
    ('cafe', 'cafe'),
    ('coca-cola-grande', 'cola'),
    ('combo-clasico', 'combo-clasico'),
    ('combo-familiar', 'combo-familiar'),
    ('hotdog', 'hot-dog'),
    ('kitkat', 'barra-chocolate'),
    ('nachos', 'nachos'),
    ('palomitas-clasicas', 'canguil-clasico'),
    ('palomitas-dulces', 'canguil-dulce'),
    ('pretzel', 'pretzel'),
    ('skittles', 'gomitas'),
    ('sprite-grande', 'limonada')
  ) AS n(anterior, nueva)
 WHERE t.imagen = 'assets/bar/' || n.anterior || '.png';

UPDATE recompensas t
   SET imagen = 'assets/recompensas/' || n.nueva || '.webp'
  FROM (VALUES
    ('15', 'chocolate-y-gomitas'),
    ('25', 'chocolate-y-gomitas'),
    ('50', 'chocolate-y-gomitas'),
    ('combodulces', 'chocolate-y-gomitas'),
    ('combopalomitas', 'noche-para-dos'),
    ('vip', 'vip')
  ) AS n(anterior, nueva)
 WHERE t.imagen = 'assets/recompensas/' || n.anterior || '.png';

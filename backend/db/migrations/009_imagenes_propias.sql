-- Los productos y recompensas de ejemplo usan dibujos propios. Solo cambia la ruta de las imágenes
-- que dejaron de existir; los nombres, precios y compras no se tocan. Se puede repetir.
UPDATE productos_bar p
   SET imagen = n.nueva
  FROM (VALUES
    ('coca-cola-grande.png', 'assets/bar/refresco-cola.png'),
    ('sprite-grande.png', 'assets/bar/refresco-limon.png'),
    ('kitkat.png', 'assets/bar/barra-chocolate.png'),
    ('skittles.png', 'assets/bar/gomitas.png')
  ) AS n(anterior, nueva)
 WHERE p.imagen = 'assets/bar/' || n.anterior;

UPDATE recompensas
   SET imagen = 'assets/recompensas/combodulces.png'
 WHERE imagen IN ('assets/recompensas/15.png', 'assets/recompensas/25.png', 'assets/recompensas/50.png');

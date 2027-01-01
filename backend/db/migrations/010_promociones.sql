-- 010: promociones que el administrador enciende o apaga, y lo que ahorró cada compra con ellas.
-- Solo agrega una tabla y una columna: no cambia ni borra datos. Se puede repetir.
CREATE TABLE IF NOT EXISTS promociones (
  clave VARCHAR(30) PRIMARY KEY,
  activa BOOLEAN NOT NULL DEFAULT true,
  -- El combo que lleva el descuento, en la que es de un producto
  producto_id INTEGER REFERENCES productos_bar(id) ON DELETE SET NULL
);

INSERT INTO promociones (clave) VALUES
  ('martes_cine'), ('matine'), ('domingo_familia'), ('noche_dos'), ('miercoles_canguil'), ('combo_entrada')
ON CONFLICT (clave) DO NOTHING;

-- Se guarda con su nombre: si la promoción cambia, la compra anterior no
ALTER TABLE ordenes ADD COLUMN IF NOT EXISTS promociones JSONB NOT NULL DEFAULT '[]';

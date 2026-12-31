-- 008: géneros y formato favoritos, para «Elegidas para ti». Los ve y cambia su dueño en la web y en la app.
-- Solo agrega dos columnas vacías: no cambia ni borra datos. Se puede repetir.
-- Va después de 007, que vuelve a crear campos_personales sin ellas.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS generos_favoritos TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS formato_favorito VARCHAR(10);

-- La auditoría tampoco copia los gustos de nadie
CREATE OR REPLACE FUNCTION campos_personales(tabla text) RETURNS text[] AS $$
  SELECT CASE tabla
    WHEN 'usuarios' THEN ARRAY['password_hash', 'nombre', 'apellido', 'email', 'telefono', 'documento_tipo', 'documento',
                               'fecha_nacimiento', 'avatar', 'oauth_provider_id', 'generos_favoritos', 'formato_favorito']
    WHEN 'ordenes' THEN ARRAY['email_cliente', 'nombre_cliente', 'telefono_cliente', 'facturacion', 'paypal_payer_id', 'codigo_entrada']
    ELSE ARRAY[]::text[]
  END
$$ LANGUAGE sql IMMUTABLE;

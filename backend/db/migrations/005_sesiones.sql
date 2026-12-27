-- 005: sesiones abiertas (para poder cerrarlas desde el servidor) y una sola cuenta por usuario de Google.
-- Solo añade: no borra ni cambia datos. Se puede repetir.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM usuarios WHERE oauth_provider IS NOT NULL AND oauth_provider_id IS NOT NULL
    GROUP BY oauth_provider, oauth_provider_id HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Hay más de una cuenta con el mismo usuario de Google. Revisa oauth_provider_id en la tabla usuarios antes de repetir la migración.';
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_usuarios_oauth ON usuarios (oauth_provider, oauth_provider_id)
  WHERE oauth_provider IS NOT NULL AND oauth_provider_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS sesiones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  recordar BOOLEAN NOT NULL DEFAULT false,
  fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ultima_actividad TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expira TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sesiones_usuario ON sesiones (usuario_id);

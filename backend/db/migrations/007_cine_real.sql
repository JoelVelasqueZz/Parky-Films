-- 007: cine real. Rol empleado, datos del perfil y privacidad, clasificación e idioma, cambios de función,
-- uso de entradas, pedidos del bar, existencias y soporte.
-- No borra compras, usuarios ni funciones. Quita nombres y correos copiados en auditoría y alertas. Se puede repetir.
-- Va siempre al final: reemplaza las funciones de auditoría que las migraciones 002 y 003 vuelven a crear.

-- ---------------------------------------------------------------
-- Personas
-- ---------------------------------------------------------------
ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_role_check;
ALTER TABLE usuarios ADD CONSTRAINT usuarios_role_check CHECK (role IN ('admin', 'empleado', 'cliente'));

ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS apellido VARCHAR(100);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS telefono VARCHAR(20);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS documento_tipo VARCHAR(10) CHECK (documento_tipo IN ('cedula', 'pasaporte', 'ruc'));
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS documento VARCHAR(20);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS fecha_nacimiento DATE;

-- Desde cuándo está guardada la fecha de nacimiento: el regalo de cumpleaños pide 30 días
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS fecha_nacimiento_desde TIMESTAMPTZ;
CREATE OR REPLACE FUNCTION sellar_nacimiento() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.fecha_nacimiento IS DISTINCT FROM OLD.fecha_nacimiento THEN
    NEW.fecha_nacimiento_desde := CASE WHEN NEW.fecha_nacimiento IS NULL THEN NULL ELSE now() END;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_sellar_nacimiento ON usuarios;
CREATE TRIGGER trg_sellar_nacimiento BEFORE INSERT OR UPDATE OF fecha_nacimiento ON usuarios
  FOR EACH ROW EXECUTE FUNCTION sellar_nacimiento();
UPDATE usuarios SET fecha_nacimiento_desde = now() WHERE fecha_nacimiento IS NOT NULL AND fecha_nacimiento_desde IS NULL;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS acepta_promociones BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS acepta_recomendaciones BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS eliminada_en TIMESTAMPTZ;

-- Qué versión de los términos aceptó y cuándo, y que declaró tener 15 años o más
CREATE TABLE IF NOT EXISTS aceptaciones (
  id SERIAL PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  version VARCHAR(20) NOT NULL,
  mayor_de_15 BOOLEAN NOT NULL,
  fecha TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (usuario_id, version)
);

-- Solo lo que hace falta para reconocerla. Nunca el número completo ni el CVV
CREATE TABLE IF NOT EXISTS tarjetas_guardadas (
  id SERIAL PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  marca VARCHAR(20) NOT NULL,
  ultimos4 CHAR(4) NOT NULL CHECK (ultimos4 ~ '^[0-9]{4}$'),
  mes SMALLINT NOT NULL CHECK (mes BETWEEN 1 AND 12),
  anio SMALLINT NOT NULL,
  fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (usuario_id, marca, ultimos4)
);

CREATE TABLE IF NOT EXISTS datos_facturacion (
  usuario_id INTEGER PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  documento_tipo VARCHAR(10) NOT NULL CHECK (documento_tipo IN ('cedula', 'pasaporte', 'ruc')),
  documento VARCHAR(20) NOT NULL,
  nombre VARCHAR(200) NOT NULL,
  direccion VARCHAR(255),
  correo VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS solicitudes_soporte (
  id SERIAL PRIMARY KEY,
  usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  nombre VARCHAR(150) NOT NULL,
  correo VARCHAR(255) NOT NULL,
  motivo VARCHAR(20) NOT NULL CHECK (motivo IN ('consulta', 'acceso', 'rectificacion', 'eliminacion', 'otro')),
  mensaje TEXT NOT NULL,
  estado VARCHAR(10) NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'atendida')),
  respuesta TEXT,
  fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_atencion TIMESTAMPTZ
);

-- Un regalo de cumpleaños por año, aunque la fecha de nacimiento cambie
CREATE TABLE IF NOT EXISTS regalos_cumple (
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  anio INTEGER NOT NULL,
  puntos INTEGER NOT NULL,
  fecha TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (usuario_id, anio)
);

-- ---------------------------------------------------------------
-- Películas y estrenos
-- ---------------------------------------------------------------
ALTER TABLE peliculas ADD COLUMN IF NOT EXISTS duracion_minutos INTEGER CHECK (duracion_minutos BETWEEN 1 AND 600);
ALTER TABLE peliculas ADD COLUMN IF NOT EXISTS clasificacion VARCHAR(5)
  CHECK (clasificacion IN ('TP', '0-6', '6-12', 'S12', '12+', '15+', '18+'));
ALTER TABLE proximos_estrenos ADD COLUMN IF NOT EXISTS duracion_minutos INTEGER CHECK (duracion_minutos BETWEEN 1 AND 600);
ALTER TABLE proximos_estrenos ADD COLUMN IF NOT EXISTS clasificacion VARCHAR(5)
  CHECK (clasificacion IN ('TP', '0-6', '6-12', 'S12', '12+', '15+', '18+'));
ALTER TABLE proximos_estrenos ADD COLUMN IF NOT EXISTS pelicula_id INTEGER REFERENCES peliculas(id) ON DELETE SET NULL;

-- «2h 30min», «2h 35m» o «95 min» → minutos
CREATE OR REPLACE FUNCTION minutos_de(texto text) RETURNS integer AS $$
  SELECT NULLIF(
    COALESCE((regexp_match(texto, '([0-9]{1,2})\s*h', 'i'))[1]::int * 60, 0) +
    COALESCE((regexp_match(texto, '([0-9]{1,3})\s*m', 'i'))[1]::int, 0), 0)
$$ LANGUAGE sql IMMUTABLE;

-- El texto y los minutos se mantienen juntos, se escriba uno u otro
CREATE OR REPLACE FUNCTION completar_duracion() RETURNS TRIGGER AS $$
DECLARE minutos integer := minutos_de(NEW.duracion);
BEGIN
  IF minutos BETWEEN 1 AND 600
     AND (NEW.duracion_minutos IS NULL
          OR (TG_OP = 'UPDATE' AND NEW.duracion IS DISTINCT FROM OLD.duracion
              AND NEW.duracion_minutos IS NOT DISTINCT FROM OLD.duracion_minutos)) THEN
    NEW.duracion_minutos := minutos;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_duracion_peliculas ON peliculas;
CREATE TRIGGER trg_duracion_peliculas BEFORE INSERT OR UPDATE ON peliculas FOR EACH ROW EXECUTE FUNCTION completar_duracion();
DROP TRIGGER IF EXISTS trg_duracion_estrenos ON proximos_estrenos;
CREATE TRIGGER trg_duracion_estrenos BEFORE INSERT OR UPDATE ON proximos_estrenos FOR EACH ROW EXECUTE FUNCTION completar_duracion();
UPDATE peliculas SET duracion_minutos = minutos_de(duracion) WHERE duracion_minutos IS NULL AND minutos_de(duracion) BETWEEN 1 AND 600;
UPDATE proximos_estrenos SET duracion_minutos = minutos_de(duracion)
 WHERE duracion_minutos IS NULL AND minutos_de(duracion) BETWEEN 1 AND 600;

-- ---------------------------------------------------------------
-- Funciones y sus cambios
-- ---------------------------------------------------------------
ALTER TABLE funciones_cine ADD COLUMN IF NOT EXISTS idioma VARCHAR(15) NOT NULL DEFAULT 'doblada'
  CHECK (idioma IN ('doblada', 'subtitulada', 'original'));
ALTER TABLE funciones_cine ADD COLUMN IF NOT EXISTS estado VARCHAR(12) NOT NULL DEFAULT 'programada'
  CHECK (estado IN ('programada', 'cancelada'));
ALTER TABLE funciones_cine ADD COLUMN IF NOT EXISTS motivo_cancelacion VARCHAR(255);
ALTER TABLE funciones_cine ADD COLUMN IF NOT EXISTS cancelada_en TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS funcion_cambios (
  id SERIAL PRIMARY KEY,
  funcion_id UUID NOT NULL REFERENCES funciones_cine(id) ON DELETE CASCADE,
  fecha_anterior DATE NOT NULL,
  hora_anterior TIME NOT NULL,
  sala_anterior VARCHAR(100) NOT NULL,
  fecha_nueva DATE NOT NULL,
  hora_nueva TIME NOT NULL,
  sala_nueva VARCHAR(100) NOT NULL,
  motivo VARCHAR(255) NOT NULL,
  admin_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  fecha_cambio TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Qué respondió cada compra a un cambio. Sin respuesta, la entrada sigue valiendo
CREATE TABLE IF NOT EXISTS orden_cambios (
  orden_id UUID NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
  cambio_id INTEGER NOT NULL REFERENCES funcion_cambios(id) ON DELETE CASCADE,
  respuesta VARCHAR(12) CHECK (respuesta IN ('aceptado', 'reembolsado')),
  respondido_en TIMESTAMPTZ,
  PRIMARY KEY (orden_id, cambio_id)
);

-- Una compra entra una sola vez a cada función: la clave decide quién llegó primero
CREATE TABLE IF NOT EXISTS entrada_usos (
  orden_id UUID NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
  funcion_id UUID NOT NULL REFERENCES funciones_cine(id) ON DELETE CASCADE,
  usado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  empleado_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  PRIMARY KEY (orden_id, funcion_id)
);

-- ---------------------------------------------------------------
-- Bar y compras
-- ---------------------------------------------------------------
ALTER TABLE productos_bar ADD COLUMN IF NOT EXISTS existencias INTEGER CHECK (existencias >= 0); -- vacío: sin límite

CREATE TABLE IF NOT EXISTS pedidos_bar (
  orden_id UUID PRIMARY KEY REFERENCES ordenes(id) ON DELETE CASCADE,
  estado VARCHAR(12) NOT NULL DEFAULT 'pagado'
    CHECK (estado IN ('pagado', 'preparando', 'listo', 'entregado', 'no_retirado', 'cancelado')),
  dia DATE NOT NULL,
  preparando_en TIMESTAMPTZ,
  listo_en TIMESTAMPTZ,
  entregado_en TIMESTAMPTZ,
  no_retirado_en TIMESTAMPTZ,
  cancelado_en TIMESTAMPTZ,
  entregado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_pedidos_bar_estado ON pedidos_bar (estado, dia);

-- Snacks de compras anteriores que todavía no se entregan: los de funciones que no han empezado
INSERT INTO pedidos_bar (orden_id, dia)
SELECT o.id, MIN(f.fecha)
  FROM ordenes o
  JOIN orden_items_peliculas i ON i.orden_id = o.id
  JOIN funciones_cine f ON f.id = i.funcion_id
 WHERE o.estado = 'completada' AND f.fecha + f.hora > LOCALTIMESTAMP
   AND EXISTS (SELECT 1 FROM orden_items_bar b WHERE b.orden_id = o.id)
 GROUP BY o.id
ON CONFLICT DO NOTHING;

ALTER TABLE ordenes ADD COLUMN IF NOT EXISTS facturacion JSONB;
ALTER TABLE ordenes ADD COLUMN IF NOT EXISTS cancelada_por_cine BOOLEAN NOT NULL DEFAULT false;

-- Correos que faltan por salir. No guardan datos personales: se leen de la compra al enviar
CREATE TABLE IF NOT EXISTS avisos_pendientes (
  id SERIAL PRIMARY KEY,
  orden_id UUID NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
  tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('cancelacion', 'reprogramacion')),
  referencia INTEGER NOT NULL DEFAULT 0,
  intentos INTEGER NOT NULL DEFAULT 0,
  enviado_en TIMESTAMPTZ,
  fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (orden_id, tipo, referencia)
);

-- ---------------------------------------------------------------
-- Ajustes
-- ---------------------------------------------------------------
INSERT INTO configuracion_sistema (clave, valor, descripcion, tipo) VALUES
  ('limpieza_minutos',      '20',  'Minutos de limpieza entre dos funciones de una sala', 'number'),
  ('dia_barato',            '2',   'Día con descuento: 1 lunes … 7 domingo, 0 ninguno', 'number'),
  ('dia_barato_descuento',  '30',  'Descuento de ese día, en porcentaje', 'number'),
  ('precio_2d',             '5.5', 'Precio propuesto para una función 2D', 'number'),
  ('precio_3d',             '6.5', 'Precio propuesto para una función 3D', 'number'),
  ('precio_imax',           '8',   'Precio propuesto para una función IMAX', 'number'),
  ('precio_4dx',            '8.5', 'Precio propuesto para una función 4DX', 'number'),
  ('precio_screenx',        '7.5', 'Precio propuesto para una función ScreenX', 'number')
ON CONFLICT (clave) DO NOTHING;

-- ---------------------------------------------------------------
-- Privacidad: la auditoría y las alertas no copian datos personales
-- ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION campos_personales(tabla text) RETURNS text[] AS $$
  SELECT CASE tabla
    WHEN 'usuarios' THEN ARRAY['password_hash', 'nombre', 'apellido', 'email', 'telefono', 'documento_tipo', 'documento',
                               'fecha_nacimiento', 'avatar', 'oauth_provider_id']
    WHEN 'ordenes' THEN ARRAY['email_cliente', 'nombre_cliente', 'telefono_cliente', 'facturacion', 'paypal_payer_id', 'codigo_entrada']
    ELSE ARRAY[]::text[]
  END
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION auditoria_simple() RETURNS TRIGGER AS $$
DECLARE
  viejo JSONB;
  nuevo JSONB;
  uid INTEGER;
BEGIN
  IF TG_OP <> 'INSERT' THEN viejo := to_jsonb(OLD) - campos_personales(TG_TABLE_NAME); END IF;
  IF TG_OP <> 'DELETE' THEN nuevo := to_jsonb(NEW) - campos_personales(TG_TABLE_NAME); END IF;
  BEGIN
    uid := NULLIF(current_setting('app.user_id', TRUE), '')::INTEGER;
  EXCEPTION WHEN OTHERS THEN
    uid := NULL;
  END;
  IF uid IS NOT NULL AND NOT EXISTS (SELECT 1 FROM usuarios WHERE id = uid) THEN uid := NULL; END IF;
  INSERT INTO auditoria_sistema (tabla_afectada, accion, registro_id, usuario_id, datos_anteriores, datos_nuevos)
  VALUES (TG_TABLE_NAME, TG_OP, COALESCE(nuevo, viejo) ->> 'id', uid, viejo, nuevo);
  RETURN COALESCE(NEW, OLD);
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION detectar_critico() RETURNS TRIGGER AS $$
DECLARE
  umbral_orden numeric;
  umbral_cliente numeric;
  dias int;
  acumulado numeric;
BEGIN
  IF TG_TABLE_NAME = 'ordenes' THEN
    umbral_orden := config_numero('alerta_orden_monto', 100);

    IF TG_OP = 'INSERT' AND NEW.total >= umbral_orden THEN
      INSERT INTO alertas_sistema (tipo, mensaje, severidad)
      VALUES ('orden_alto_valor', 'Orden de $' || NEW.total, 'media');
    END IF;

    IF TG_OP = 'UPDATE' AND NEW.estado IS DISTINCT FROM OLD.estado AND NEW.estado IN ('cancelada', 'reembolsada') THEN
      INSERT INTO alertas_sistema (tipo, mensaje, severidad)
      VALUES ('orden_' || NEW.estado, 'La orden de $' || NEW.total || ' pasó a ' || NEW.estado, 'alta');
    END IF;

    -- Cliente que supera el monto acumulado: avisa solo al cruzar el umbral, no en cada compra posterior
    IF NEW.estado = 'completada' AND NEW.usuario_id IS NOT NULL
       AND (TG_OP = 'INSERT' OR OLD.estado IS DISTINCT FROM 'completada') THEN
      umbral_cliente := config_numero('alerta_cliente_monto', 100);
      dias := GREATEST(config_numero('alerta_cliente_dias', 30), 1)::int;

      SELECT COALESCE(SUM(total), 0) INTO acumulado
      FROM ordenes
      WHERE usuario_id = NEW.usuario_id AND estado = 'completada'
        AND fecha_creacion >= NOW() - make_interval(days => dias);

      IF acumulado >= umbral_cliente AND acumulado - NEW.total < umbral_cliente THEN
        INSERT INTO alertas_sistema (tipo, mensaje, severidad)
        VALUES ('cliente_compras_altas',
                'La cuenta n.º ' || NEW.usuario_id || ' acumula $' || to_char(acumulado, 'FM999990.00') ||
                ' en compras de los últimos ' || dias || ' días',
                'media');
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'usuarios' THEN
    IF TG_OP = 'UPDATE' AND NEW.role IS DISTINCT FROM OLD.role THEN
      INSERT INTO alertas_sistema (tipo, mensaje, severidad)
      VALUES ('cambio_rol', 'La cuenta n.º ' || NEW.id || ' cambió de ' || OLD.role || ' a ' || NEW.role,
              CASE WHEN NEW.role = 'admin' THEN 'critica' ELSE 'alta' END);
    END IF;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

-- Lo que ya estaba guardado
UPDATE auditoria_sistema
   SET datos_anteriores = datos_anteriores - campos_personales(tabla_afectada),
       datos_nuevos = datos_nuevos - campos_personales(tabla_afectada)
 WHERE tabla_afectada IN ('usuarios', 'ordenes')
   AND (datos_anteriores ?| campos_personales(tabla_afectada) OR datos_nuevos ?| campos_personales(tabla_afectada));

UPDATE alertas_sistema SET mensaje = regexp_replace(mensaje, '^(Orden de \$[0-9.]+) de .*$', '\1')
 WHERE tipo = 'orden_alto_valor' AND mensaje ~ '^Orden de \$[0-9.]+ de ';
UPDATE alertas_sistema SET mensaje = regexp_replace(mensaje, '^.* acumula ', 'Un cliente acumula ')
 WHERE tipo = 'cliente_compras_altas' AND mensaje !~ '^(Un cliente|La cuenta n\.º [0-9]+) acumula ';
UPDATE alertas_sistema SET mensaje = regexp_replace(mensaje, '^El usuario .* (cambió de|fue promovido)', 'Un usuario \1')
 WHERE tipo = 'cambio_rol' AND mensaje ~ '^El usuario ';
UPDATE alertas_sistema SET mensaje = regexp_replace(mensaje, '^.* canceló una orden de ', 'Un cliente canceló una orden de ')
 WHERE tipo = 'orden_cancelada' AND mensaje ~ ' canceló una orden de ' AND mensaje !~ '^Un cliente ';
UPDATE alertas_sistema SET mensaje = regexp_replace(mensaje, '^(Se reembolsó una orden de \$[0-9.]+) a .*$', '\1')
 WHERE tipo = 'orden_reembolsada' AND mensaje ~ '^Se reembolsó una orden de \$[0-9.]+ a ';

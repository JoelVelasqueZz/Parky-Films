-- 006: compra fiable. Reservas de asientos, intentos de pago, entradas vendidas, puntos sin saldo negativo
-- y reembolsos. No borra datos. Se puede repetir.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM puntos_usuario WHERE puntos_actuales < 0) THEN
    RAISE EXCEPTION 'Hay saldos de puntos negativos. Corrige puntos_actuales en la tabla puntos_usuario antes de repetir la migración.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'puntos_usuario_sin_negativos') THEN
    ALTER TABLE puntos_usuario ADD CONSTRAINT puntos_usuario_sin_negativos CHECK (puntos_actuales >= 0);
  END IF;
END $$;

-- «devolucion»: puntos usados que vuelven. «reverso»: puntos ganados que se quitan al cancelar
ALTER TABLE transacciones_puntos DROP CONSTRAINT IF EXISTS transacciones_puntos_tipo_check;
ALTER TABLE transacciones_puntos ADD CONSTRAINT transacciones_puntos_tipo_check
  CHECK (tipo IN ('ganancia', 'uso', 'devolucion', 'reverso'));

-- ---------------------------------------------------------------
-- Ajustes
-- ---------------------------------------------------------------
INSERT INTO configuracion_sistema (clave, valor, descripcion, tipo) VALUES
  ('precio_entrada_base',                '8.50', 'Precio sugerido al crear una función', 'number'),
  ('precio_vip_multiplicador',           '1.5',  'Un asiento VIP cuesta el precio de la función por este número', 'number'),
  ('cargo_servicio_porcentaje',          '5',    'Cargo por servicio sobre el subtotal', 'number'),
  ('impuesto_porcentaje',                '8',    'Impuesto sobre el subtotal más el cargo por servicio', 'number'),
  ('puntos_por_dolar',                   '1',    'Puntos por cada dólar pagado', 'number'),
  ('puntos_bienvenida',                  '50',   'Puntos al crear la cuenta', 'number'),
  ('reserva_minutos',                    '10',   'Minutos que se guardan los asientos mientras se paga', 'number'),
  ('compra_max_entradas',                '10',   'Entradas que se pueden comprar a la vez', 'number'),
  ('cancelacion_minutos',                '60',   'Minutos antes de la función hasta los que se puede cancelar', 'number'),
  ('entrada_nino_porcentaje',            '75',   'Parte del precio que paga un niño (hasta 12 años)', 'number'),
  ('entrada_tercera_edad_porcentaje',    '50',   'Parte del precio que paga la tercera edad (desde 65 años)', 'number'),
  ('entrada_discapacidad_porcentaje',    '50',   'Parte del precio que paga una persona con discapacidad', 'number')
ON CONFLICT (clave) DO NOTHING;

-- ---------------------------------------------------------------
-- Pedidos
-- ---------------------------------------------------------------
ALTER TABLE ordenes
  ADD COLUMN IF NOT EXISTS puntos_usados INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS descuento_puntos NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fecha_cancelacion TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reembolso_monto NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS reembolso_estado VARCHAR(20) CHECK (reembolso_estado IN ('pendiente', 'completado')),
  -- Lo que lleva el QR de la entrada. Las compras anteriores y las del bar no tienen
  ADD COLUMN IF NOT EXISTS codigo_entrada VARCHAR(10) UNIQUE;

ALTER TABLE orden_items_peliculas
  ADD COLUMN IF NOT EXISTS tipo_entrada VARCHAR(20) NOT NULL DEFAULT 'adulto'
    CHECK (tipo_entrada IN ('adulto', 'nino', 'tercera_edad', 'discapacidad'));

-- ---------------------------------------------------------------
-- Reservas: los asientos que alguien tiene apartados mientras paga
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reservas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  funcion_id UUID NOT NULL REFERENCES funciones_cine(id) ON DELETE CASCADE,
  -- en_pago: hay un cobro en marcha, así que no vence hasta que se resuelva
  estado VARCHAR(20) NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'en_pago', 'pagada', 'liberada')),
  vence TIMESTAMPTZ NOT NULL,
  fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Una sola reserva en curso por persona
CREATE UNIQUE INDEX IF NOT EXISTS idx_reservas_en_curso ON reservas (usuario_id) WHERE estado IN ('activa', 'en_pago');
CREATE INDEX IF NOT EXISTS idx_reservas_funcion ON reservas (funcion_id) WHERE estado IN ('activa', 'en_pago');

-- La clave es el asiento: no puede estar en dos reservas a la vez
CREATE TABLE IF NOT EXISTS reserva_asientos (
  asiento_id INTEGER PRIMARY KEY REFERENCES asientos(id) ON DELETE CASCADE,
  reserva_id UUID NOT NULL REFERENCES reservas(id) ON DELETE CASCADE,
  tipo_entrada VARCHAR(20) NOT NULL DEFAULT 'adulto'
    CHECK (tipo_entrada IN ('adulto', 'nino', 'tercera_edad', 'discapacidad'))
);
CREATE INDEX IF NOT EXISTS idx_reserva_asientos_reserva ON reserva_asientos (reserva_id);

-- ---------------------------------------------------------------
-- Intentos de pago. Cada uno lleva una clave que crea quien compra: repetirla no cobra otra vez
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pagos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  clave UUID NOT NULL,
  huella TEXT NOT NULL,
  reserva_id UUID REFERENCES reservas(id) ON DELETE SET NULL,
  metodo VARCHAR(20) NOT NULL CHECK (metodo IN ('tarjeta', 'paypal_demo', 'paypal', 'puntos')),
  estado VARCHAR(20) NOT NULL
    CHECK (estado IN ('esperando', 'en_proceso', 'aprobado', 'rechazado', 'sin_respuesta', 'cancelado')),
  total NUMERIC(10,2) NOT NULL CHECK (total >= 0),
  puntos INTEGER NOT NULL DEFAULT 0 CHECK (puntos >= 0),
  compra JSONB NOT NULL,
  motivo TEXT,
  paypal_orden_id VARCHAR(255) UNIQUE,
  paypal_captura_id VARCHAR(255) UNIQUE,
  orden_id UUID UNIQUE REFERENCES ordenes(id) ON DELETE CASCADE,
  fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_actualizacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (usuario_id, clave)
);

-- Una reserva solo se puede estar cobrando, o haberse cobrado, una vez
CREATE UNIQUE INDEX IF NOT EXISTS idx_pagos_reserva_cobrada ON pagos (reserva_id) WHERE estado IN ('en_proceso', 'aprobado');
CREATE INDEX IF NOT EXISTS idx_pagos_en_proceso ON pagos (fecha_actualizacion) WHERE estado = 'en_proceso';

-- ---------------------------------------------------------------
-- Entradas vendidas, una por asiento. Al cancelar quedan inactivas
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS entradas (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  orden_id UUID NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
  funcion_id UUID NOT NULL REFERENCES funciones_cine(id) ON DELETE CASCADE,
  asiento_id INTEGER NOT NULL REFERENCES asientos(id) ON DELETE CASCADE,
  tipo_entrada VARCHAR(20) NOT NULL DEFAULT 'adulto'
    CHECK (tipo_entrada IN ('adulto', 'nino', 'tercera_edad', 'discapacidad')),
  precio NUMERIC(10,2) NOT NULL,
  activa BOOLEAN NOT NULL DEFAULT true
);

-- Un asiento no se vende dos veces, pase lo que pase en el código
CREATE UNIQUE INDEX IF NOT EXISTS idx_entradas_asiento ON entradas (asiento_id) WHERE activa;
CREATE INDEX IF NOT EXISTS idx_entradas_orden ON entradas (orden_id);

-- Entradas de los pedidos anteriores. Si dos pedidos antiguos vendieron el mismo asiento, vale el primero
INSERT INTO entradas (orden_id, funcion_id, asiento_id, precio)
SELECT o.id, i.funcion_id, a.id, i.precio_unitario
  FROM ordenes o
  JOIN orden_items_peliculas i ON i.orden_id = o.id
  CROSS JOIN LATERAL unnest(i.asientos_seleccionados) AS elegido(asiento)
  JOIN asientos a ON a.funcion_id = i.funcion_id AND a.fila || a.numero = elegido.asiento
 WHERE o.estado IN ('completada', 'pendiente')
   AND NOT EXISTS (SELECT 1 FROM entradas e WHERE e.orden_id = o.id)
 ORDER BY o.fecha_creacion
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------
-- Los puntos se usan directamente al pagar: las recompensas de descuento dejan de ofrecerse
-- ---------------------------------------------------------------
UPDATE recompensas SET disponible = false WHERE tipo = 'descuento' AND disponible;

-- ---------------------------------------------------------------
-- El informe de ventas cuenta juntos el PayPal oficial y el simulado
-- ---------------------------------------------------------------
CREATE OR REPLACE VIEW public.vista_reporte_ventas AS
 SELECT date(fecha_creacion) AS fecha,
    count(id) AS total_ordenes,
    sum(total) AS ingresos_total,
    sum(subtotal) AS subtotal_total,
    sum(impuestos) AS impuestos_total,
    avg(total) AS ticket_promedio,
    count(
        CASE
            WHEN ((metodo_pago)::text ~~ 'PayPal%'::text) THEN 1
            ELSE NULL::integer
        END) AS pagos_paypal,
    count(
        CASE
            WHEN ((metodo_pago)::text ~~ '%Tarjeta%'::text) THEN 1
            ELSE NULL::integer
        END) AS pagos_tarjeta
   FROM public.ordenes o
  WHERE ((estado)::text = 'completada'::text)
  GROUP BY (date(fecha_creacion))
  ORDER BY (date(fecha_creacion)) DESC;

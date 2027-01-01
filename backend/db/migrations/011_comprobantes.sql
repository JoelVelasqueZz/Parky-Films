-- 011: el comprobante de compra también se anota como correo pendiente, para reintentarlo si falla.
-- Solo amplía los tipos permitidos: no cambia ni borra datos. Se puede repetir.
ALTER TABLE avisos_pendientes DROP CONSTRAINT IF EXISTS avisos_pendientes_tipo_check;
ALTER TABLE avisos_pendientes ADD CONSTRAINT avisos_pendientes_tipo_check
  CHECK (tipo IN ('compra', 'cancelacion', 'reprogramacion'));

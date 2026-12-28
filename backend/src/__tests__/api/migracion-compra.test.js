/** La migración 006 sobre una base creada antes de ella y con compras */
const { randomUUID } = require('crypto');
const fs = require('fs');
const path = require('path');
const { conBase } = require('./base');

const carpeta = path.join(__dirname, '..', '..', '..', 'db');
const migracion = fs.readFileSync(path.join(carpeta, 'migrations', '006_compra_fiable.sql'), 'utf8');
const [esquemaAnterior] = fs.readFileSync(path.join(carpeta, 'schema.sql'), 'utf8').split('-- ===== migrations/006');

describe('Migración 006', () => {
  const nombre = `prueba_${randomUUID().replace(/-/g, '')}`;
  beforeAll(() => conBase('postgres', (db) => db.query(`CREATE DATABASE ${nombre}`)));
  afterAll(() => conBase('postgres', (db) => db.query(`DROP DATABASE ${nombre} WITH (FORCE)`)));

  test('conserva los datos, crea las entradas de los pedidos anteriores y se puede repetir', async () => {
    await conBase(nombre, async (db) => {
      await db.query(esquemaAnterior);
      await db.query('SET search_path = public');
      await db.query(`
        INSERT INTO usuarios (nombre, email, password_hash) VALUES ('Ana', 'ana@cine.test', 'x');
        INSERT INTO puntos_usuario (usuario_id, puntos_actuales) VALUES (1, -5);
        INSERT INTO configuracion_sistema (clave, valor, tipo) VALUES ('impuesto_porcentaje', '12', 'number');
        INSERT INTO recompensas (nombre, categoria, puntos_requeridos, tipo) VALUES
          ('Descuento', 'descuentos', 10, 'descuento'), ('Combo', 'bar', 10, 'producto');
        INSERT INTO funciones_cine (id, fecha, hora, sala, precio)
          VALUES ('00000000-0000-4000-8000-000000000001', CURRENT_DATE, '20:00', 'Sala 1', 5);
        INSERT INTO asientos (funcion_id, fila, numero, precio, esta_ocupado)
          SELECT '00000000-0000-4000-8000-000000000001', 'A', n, 5, n < 4 FROM generate_series(1, 4) n;
        INSERT INTO ordenes (id, usuario_id, total, subtotal, metodo_pago, estado, fecha_creacion) VALUES
          ('00000000-0000-4000-8000-00000000000a', 1, 10, 10, 'PayPal', 'completada', '2026-01-01'),
          ('00000000-0000-4000-8000-00000000000b', 1, 10, 10, 'PayPal', 'completada', '2026-01-02'),
          ('00000000-0000-4000-8000-00000000000c', 1, 5, 5, 'PayPal', 'cancelada', '2026-01-03');
        INSERT INTO orden_items_peliculas (orden_id, funcion_id, cantidad, precio_unitario, subtotal, asientos_seleccionados)
          SELECT id::uuid, '00000000-0000-4000-8000-000000000001', 1, 5, 5, asientos::text[] FROM (VALUES
            ('00000000-0000-4000-8000-00000000000a', '{A1,A2}'),
            ('00000000-0000-4000-8000-00000000000b', '{A2,A3}'),
            ('00000000-0000-4000-8000-00000000000c', '{A4}')) v(id, asientos)`);

      // Con un saldo negativo se detiene sin cambiar nada
      await expect(db.query(migracion)).rejects.toThrow('saldos de puntos negativos');
      expect((await db.query("SELECT to_regclass('entradas') AS t")).rows[0].t).toBeNull();
      await db.query('UPDATE puntos_usuario SET puntos_actuales = 5');

      const estado = async () => ({
        entradas: (
          await db.query(`SELECT right(e.orden_id::text, 1) AS orden, a.fila || a.numero AS asiento, e.activa, e.tipo_entrada
                            FROM entradas e JOIN asientos a ON a.id = e.asiento_id ORDER BY 2`)
        ).rows,
        ordenes: (await db.query('SELECT id, total, estado, puntos_usados FROM ordenes ORDER BY id')).rows,
        ajustes: (await db.query('SELECT clave, valor FROM configuracion_sistema ORDER BY clave')).rows,
        recompensas: (await db.query('SELECT nombre, disponible FROM recompensas ORDER BY id')).rows
      });

      await db.query(migracion);
      const primera = await estado();
      // A2 se vendió dos veces: vale el primer pedido. El cancelado no tiene entradas
      expect(primera.entradas.map((e) => e.asiento + e.orden)).toEqual(['A1a', 'A2a', 'A3b']);
      expect(primera.entradas.every((e) => e.activa && e.tipo_entrada === 'adulto')).toBe(true);
      expect(primera.ordenes).toHaveLength(3);
      expect(primera.recompensas.map((r) => r.disponible)).toEqual([false, true]);
      // Lo que el administrador ya había cambiado no se pisa
      expect(primera.ajustes).toContainEqual({ clave: 'impuesto_porcentaje', valor: '12' });
      expect(primera.ajustes).toContainEqual({ clave: 'reserva_minutos', valor: '10' });

      await db.query(migracion);
      expect(await estado()).toEqual(primera);

      await expect(db.query('UPDATE puntos_usuario SET puntos_actuales = -1')).rejects.toThrow('puntos_usuario_sin_negativos');
      await expect(
        db.query(`INSERT INTO entradas (orden_id, funcion_id, asiento_id, precio)
                  SELECT orden_id, funcion_id, asiento_id, precio FROM entradas LIMIT 1`)
      ).rejects.toThrow('idx_entradas_asiento');
    });
  });
});

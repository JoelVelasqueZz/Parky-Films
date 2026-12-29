/** Aceptación: perfil, tarjetas, facturación, privacidad, eliminar cuenta, soporte, historial y reseñas */
const { crearCine } = require('./fase5');

describe('Cuenta y privacidad', () => {
  let c;
  beforeAll(async () => {
    c = await crearCine();
  });
  afterAll(() => c.cerrar());

  const perfil = async (usuario = 'cliente') => (await c.pedir('get', '/account', usuario)).body.data;

  describe('perfil', () => {
    test('todo es opcional y se puede vaciar', async () => {
      const datos = { apellido: 'Prueba', telefono: '0999999999', documentoTipo: 'cedula', documento: '1710034065', fechaNacimiento: '1990-05-20' };
      expect((await c.pedir('put', '/account', 'cliente', datos)).status).toBe(200);
      expect(await perfil()).toMatchObject(datos);
      const vacio = { apellido: null, telefono: null, documentoTipo: null, documento: null, fechaNacimiento: null };
      expect((await c.pedir('put', '/account', 'cliente', vacio)).status).toBe(200);
      expect(await perfil()).toMatchObject(vacio);
    });

    test('rechaza documentos falsos y menores de 15', async () => {
      const guardar = (datos) => c.pedir('put', '/account', 'cliente', datos);
      expect((await guardar({ documentoTipo: 'cedula', documento: '1710034060' })).status).toBe(400);
      expect((await guardar({ documentoTipo: 'ruc', documento: '1710034065' })).status).toBe(400);
      expect((await guardar({ documentoTipo: 'ruc', documento: '1710034065001' })).status).toBe(200);
      const nacido = await c.dato("SELECT (CURRENT_DATE - INTERVAL '14 years')::date::text AS dia");
      const menor = await guardar({ fechaNacimiento: nacido.dia });
      expect([menor.status, menor.body.code]).toEqual([400, 'UNDER_AGE']);
      expect((await perfil()).fechaNacimiento).toBeNull();
    });

    test('las tarjetas guardan marca, 4 dígitos y vencimiento; nada más', async () => {
      const guardar = (cuerpo) => c.pedir('post', '/account/cards', 'cliente', cuerpo);
      const buena = { marca: 'Visa', ultimos4: '4242', mes: 12, anio: 2030 };
      expect((await guardar(buena)).status).toBe(201);
      for (const mala of [
        { ...buena, numero: '4242424242424242' },
        { ...buena, cvv: '123' },
        { ...buena, ultimos4: '4242424242424242' },
        { ...buena, anio: 2020 }
      ]) {
        expect((await guardar(mala)).status).toBe(400);
      }
      const columnas = await c.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'tarjetas_guardadas'");
      expect(columnas.rows.map((r) => r.column_name).join()).not.toMatch(/numero|cvv|cvc/);
      expect((await perfil()).tarjetas).toMatchObject([{ marca: 'Visa', ultimos4: '4242', mes: 12, anio: 2030 }]);
    });

    test('nadie usa ni borra la tarjeta de otro', async () => {
      const [{ id }] = (await perfil()).tarjetas;
      expect((await c.pedir('delete', `/account/cards/${id}`, 'otro')).status).toBe(404);
      const funcionId = await c.crearFuncion();
      const ajena = await c.comprar('otro', { funcionId, tarjeta: undefined, tarjetaId: id });
      expect(ajena.status).toBeGreaterThanOrEqual(400);
      const propia = await c.comprar('cliente', { funcionId, lista: ['A2'], tarjeta: undefined, tarjetaId: id });
      expect(propia.status).toBe(201);
      expect((await c.detalle('cliente', propia.ordenId)).metodoPago).toContain('4242');
    });
  });

  describe('facturación', () => {
    const cara = (cambios) => c.comprar('cliente', { productos: [{ productoId: c.ids.producto, cantidad: 10 }, ], ...cambios });

    test('más de 50 USD exige datos; 50 o menos admite consumidor final', async () => {
      // Con cargo 5 % e impuesto 8 %, un subtotal de 44.09 da exactamente 50.00
      const { id } = await c.dato("INSERT INTO productos_bar (nombre, precio, categoria) VALUES ('Justo', 44.09, 'x') RETURNING id");
      const justo = await c.comprar('cliente', { productos: [{ productoId: id, cantidad: 1 }] });
      expect(justo.status).toBe(201);
      await c.query('UPDATE productos_bar SET precio = 44.10 WHERE id = $1', [id]);
      const sin = await c.comprar('cliente', { productos: [{ productoId: id, cantidad: 1 }] });
      expect([sin.status, sin.body.code]).toEqual([400, 'BILLING_REQUIRED']);
      const facturacion = { documentoTipo: 'cedula', documento: '1710034065', nombre: 'Ana Prueba', direccion: 'Machala' };
      const con = await c.comprar('cliente', { productos: [{ productoId: id, cantidad: 1 }], facturacion });
      expect(con.status).toBe(201);
      expect((await c.detalle('cliente', con.ordenId)).facturacion).toMatchObject(facturacion);
      expect((await c.detalle('cliente', justo.ordenId)).facturacion).toBeNull();
    });

    test('una cédula inválida no factura', async () => {
      const mala = await cara({ facturacion: { documentoTipo: 'cedula', documento: '123', nombre: 'Ana' } });
      expect(mala.status).toBe(400);
    });
  });

  describe('términos y edad', () => {
    const registrar = (cambios) =>
      c.pedir('post', '/auth/register', undefined, {
        nombre: 'Nueva Persona',
        email: `nueva${Math.random().toString(36).slice(2)}@cine.test`,
        password: 'una-clave-larga',
        confirmarPassword: 'una-clave-larga',
        aceptaTerminos: true,
        mayorDe15: true,
        ...cambios
      });

    test('sin aceptar o sin declarar 15 años no hay cuenta', async () => {
      expect((await registrar({ aceptaTerminos: false })).status).toBe(400);
      expect((await registrar({ mayorDe15: undefined })).status).toBe(400);
      const { status, body } = await registrar({});
      expect(status).toBe(201);
      const guardado = await c.dato('SELECT version, mayor_de_15 AS "mayor", fecha FROM aceptaciones WHERE usuario_id = $1', [body.data.user.id]);
      expect(guardado.mayor).toBe(true);
      expect(guardado.version).toBe((await c.pedir('get', '/legal')).body.data.version);
    });

    test('una cuenta anterior no compra hasta aceptar', async () => {
      await c.query('DELETE FROM aceptaciones WHERE usuario_id = $1', [c.usuarios.otro.id]);
      const funcionId = await c.crearFuncion();
      const antes = await c.comprar('otro', { funcionId });
      expect([antes.status, antes.body.code]).toEqual([409, 'TERMS_REQUIRED']);
      const { version } = (await c.pedir('get', '/legal')).body.data;
      expect((await c.pedir('post', '/account/acceptances', 'otro', { version, aceptaTerminos: true })).status).toBe(400);
      expect((await c.pedir('post', '/account/acceptances', 'otro', { version, aceptaTerminos: true, mayorDe15: true })).status).toBe(201);
      expect((await c.comprar('otro', { funcionId })).status).toBe(201);
    });

    test('los permisos empiezan apagados y son independientes', async () => {
      expect((await perfil('temporal')).permisos).toEqual({ promociones: false, recomendaciones: false });
      await c.pedir('put', '/account/preferences', 'temporal', { promociones: true });
      expect((await perfil('temporal')).permisos).toEqual({ promociones: true, recomendaciones: false });
    });
  });

  describe('eliminar la cuenta', () => {
    // Su cédula es solo suya: otra persona de este archivo ya usa la 1710034065
    const MARCAS = ['Zoraida', 'Quintanilla', 'zoraida@privado.test', '0987654321', '0923456784'];
    let token;

    const buscar = async () => {
      const { rows } = await c.query(
        "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public' AND data_type IN ('text', 'character varying', 'character', 'jsonb', 'json', 'ARRAY') AND table_name NOT LIKE 'vista%'"
      );
      const encontrados = [];
      for (const { table_name: tabla, column_name: columna } of rows) {
        for (const marca of MARCAS) {
          const { n } = await c.dato(`SELECT COUNT(*)::int AS n FROM ${tabla} WHERE ${columna}::text ILIKE $1`, [`%${marca}%`]);
          if (n > 0) encontrados.push(`${tabla}.${columna}: ${marca}`);
        }
      }
      return encontrados;
    };

    beforeAll(async () => {
      const alta = await c.pedir('post', '/auth/register', undefined, {
        nombre: 'Zoraida', email: 'zoraida@privado.test', password: 'una-clave-larga', confirmarPassword: 'una-clave-larga',
        aceptaTerminos: true, mayorDe15: true
      });
      token = alta.body.data.token;
      c.usuarios.zoraida = { id: alta.body.data.user.id, token };
      await c.pedir('put', '/account', 'zoraida', { apellido: 'Quintanilla', telefono: '0987654321', documentoTipo: 'cedula', documento: '0923456784' });
      await c.pedir('put', '/account/billing', 'zoraida', { documentoTipo: 'cedula', documento: '0923456784', nombre: 'Zoraida Quintanilla' });
      await c.pedir('post', '/support', 'zoraida', { nombre: 'Zoraida', correo: 'zoraida@privado.test', motivo: 'consulta', mensaje: 'Soy Zoraida Quintanilla' });
    });

    test('no deja con entradas por usar', async () => {
      const funcionId = await c.crearFuncion();
      const compra = await c.comprar('zoraida', {
        funcionId,
        cliente: { nombre: 'Zoraida Quintanilla', email: 'zoraida@privado.test', telefono: '0987654321' }
      });
      expect(compra.status).toBe(201);
      const { status, body } = await c.pedir('post', '/account/delete', 'zoraida', { password: 'una-clave-larga' });
      expect([status, body.code]).toEqual([409, 'ACCOUNT_IN_USE']);
      await c.mover(funcionId, -600); // la función ya pasó
    });

    test('pide la contraseña', async () => {
      expect((await c.pedir('post', '/account/delete', 'zoraida', { password: 'otra' })).status).toBe(401);
    });

    test('borra los datos personales de todas las tablas y conserva las ventas', async () => {
      expect((await buscar()).length).toBeGreaterThan(0);
      const ventas = () => c.dato("SELECT COUNT(*)::int AS n, SUM(total)::float AS total FROM ordenes WHERE estado = 'completada'");
      const antes = await ventas();
      const { status, body } = await c.pedir('post', '/account/delete', 'zoraida', { password: 'una-clave-larga' });
      expect(status).toBe(200);
      expect(body.data.borrado.length).toBeGreaterThan(0);
      expect(body.data.queda.length).toBeGreaterThan(0);
      expect(await buscar()).toEqual([]);
      expect(await ventas()).toEqual(antes);
      expect((await c.pedir('get', '/account', 'zoraida')).status).toBe(401);
      const entrar = await c.pedir('post', '/auth/login', undefined, { email: 'zoraida@privado.test', password: 'una-clave-larga' });
      expect(entrar.status).toBe(401);
    });

    test('el último administrador no puede eliminarse', async () => {
      await c.query("UPDATE usuarios SET role = 'cliente' WHERE id = $1", [c.usuarios.admin2.id]);
      const { body } = await c.pedir('post', '/account/delete', 'admin', { password: c.CLAVE });
      expect(body.code).toBe('LAST_ADMIN');
      await c.query("UPDATE usuarios SET role = 'admin' WHERE id = $1", [c.usuarios.admin2.id]);
    });

    test('la auditoría y las alertas no guardan nombres ni correos', async () => {
      await c.query("UPDATE usuarios SET role = 'empleado' WHERE id = $1", [c.usuarios.temporal.id]);
      const { n } = await c.dato(
        `SELECT COUNT(*)::int AS n FROM (
           SELECT coalesce(datos_anteriores::text, '') || coalesce(datos_nuevos::text, '') AS texto FROM auditoria_sistema
           UNION ALL SELECT mensaje FROM alertas_sistema) t
         WHERE texto ILIKE '%@cine.test%' OR texto ILIKE '%Usuario temporal%' OR texto ILIKE '%Ana Prueba%'`
      );
      expect(n).toBe(0);
    });
  });

  describe('soporte', () => {
    test('llega al administrador y nadie más lo ve', async () => {
      const envio = await c.pedir('post', '/support', undefined, {
        nombre: 'Visitante', correo: 'v@cine.test', motivo: 'acceso', mensaje: 'Quiero saber qué datos tienen'
      });
      expect(envio.status).toBe(201);
      await c.pedir('post', '/support', 'cliente', { nombre: 'Cliente', correo: 'cliente@cine.test', motivo: 'otro', mensaje: 'Mensaje del cliente' });
      expect((await c.pedir('get', '/support', 'cliente')).status).toBe(403);
      expect((await c.pedir('get', '/support/mine', 'otro')).body.data).toEqual([]);
      expect((await c.pedir('get', '/support/mine', 'cliente')).body.data).toHaveLength(1);
      const todas = (await c.pedir('get', '/support', 'admin')).body.data;
      expect(todas.length).toBeGreaterThanOrEqual(2);
      expect((await c.pedir('patch', `/support/${todas[0].id}`, 'admin', { estado: 'atendida' })).status).toBe(200);
    });
  });

  describe('historial y reseñas', () => {
    test('filtra por estado en el servidor', async () => {
      const funcionId = await c.crearFuncion();
      const compra = await c.comprar('cliente', { funcionId });
      await c.pedir('post', `/orders/${compra.ordenId}/cancel`, 'cliente', {});
      const { body } = await c.pedir('get', '/orders?estado=cancelada&limit=1', 'cliente');
      expect(body.data.every((o) => o.estado === 'cancelada')).toBe(true);
      expect(body.pagination.total).toBe(
        (await c.dato("SELECT COUNT(*)::int AS n FROM ordenes WHERE usuario_id = $1 AND estado = 'cancelada'", [c.usuarios.cliente.id])).n
      );
      expect((await c.pedir('get', '/orders?estado=xx', 'cliente')).status).toBe(400);
    });

    test('solo reseña quien compró y la función ya empezó', async () => {
      const pelicula = await c.crearPelicula();
      const funcionId = await c.crearFuncion({ pelicula });
      const resenar = (usuario) =>
        c.pedir('post', '/comments', usuario, { tipo: 'pelicula', peliculaId: pelicula, titulo: 'Buena', contenido: 'Me gustó mucho esta película', puntuacion: 4 });
      expect((await resenar('otro')).body.code).toBe('REVIEW_NOT_ALLOWED');
      await c.comprar('cliente', { funcionId });
      expect((await resenar('cliente')).body.code).toBe('REVIEW_NOT_ALLOWED');
      await c.mover(funcionId, -30);
      expect((await resenar('cliente')).status).toBe(201);
    });
  });
});

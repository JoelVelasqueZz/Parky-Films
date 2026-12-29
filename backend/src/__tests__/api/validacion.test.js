/** Datos inválidos en los formularios: la API responde 400, 404 o 409, nunca 500 */
const { randomUUID } = require('crypto');
const { crearEntorno } = require('./entorno');
const { UUID } = require('./rutas');
const { enParalelo } = require('./en-paralelo');
const limits = require('../../shared/middleware/limits');

const VALORES = [
  null,
  '',
  'abc',
  -1,
  0,
  1.5,
  99999999999,
  1e300,
  true,
  [],
  [5],
  {},
  { a: 1 },
  'x'.repeat(6000),
  '2026-02-31',
  '\0'
];

describe('Datos inválidos', () => {
  let e;
  let fecha;
  let funcionLibre; // las otras pruebas cambian los asientos de la función común
  let asientoLibre;
  let productoLibre;
  beforeAll(async () => {
    e = await crearEntorno();
    await e.irAlCine('admin', e.ids.pelicula);
    await e.query(
      `INSERT INTO configuracion_sistema (clave, valor, tipo) VALUES ('precio_vip_multiplicador', '1.5', 'number') ON CONFLICT DO NOTHING`
    );
    funcionLibre = (
      await e.query(
        `INSERT INTO funciones_cine (pelicula_id, fecha, hora, sala, precio) VALUES ($1, CURRENT_DATE + 4, '20:00', 'Sala 9', 5) RETURNING id`,
        [e.ids.pelicula]
      )
    ).rows[0].id;
    asientoLibre = (
      await e.query(`INSERT INTO asientos (funcion_id, fila, numero, precio) VALUES ($1, 'A', 1, 5) RETURNING id`, [funcionLibre])
    ).rows[0].id;
    productoLibre = (
      await e.query("INSERT INTO productos_bar (nombre, precio, categoria) VALUES ('Agua', 4, 'Bebidas') RETURNING id")
    ).rows[0].id;
    fecha = (await e.query(`SELECT (CURRENT_DATE + 10)::text AS f`)).rows[0].f;
    ['error', 'warn', 'log'].forEach((m) => jest.spyOn(console, m).mockImplementation(() => {}));
  });
  afterAll(async () => {
    jest.restoreAllMocks();
    await e.cerrar();
  });

  // Ruta, cuerpo válido y estado esperado
  const cuerpos = () => {
    const pelicula = {
      titulo: 'Otra',
      sinopsis: 'Texto',
      director: 'Alguien',
      genero: 'Drama',
      anio: 2026,
      fechaEstreno: '2026-05-03T05:00:00.000Z',
      rating: 7.5,
      poster: 'assets/x.png',
      estudio: '',
      duracion: '2h',
      trailer: ''
    };
    const estreno = {
      titulo: 'Estreno',
      sinopsis: 'Texto',
      director: 'Alguien',
      genero: 'Drama',
      fechaEstreno: fecha,
      poster: 'assets/x.png',
      estudio: '',
      trailer: '',
      duracion: '2h',
      actores: ['Una']
    };
    const producto = {
      nombre: 'Combo',
      descripcion: 'Texto',
      precio: 5,
      categoria: 'Combos',
      imagen: null,
      descuento: null,
      disponible: true,
      esCombo: true,
      tamanos: [{ nombre: 'Grande', precio: 6 }],
      extras: [{ nombre: 'Queso', precio: '1.50' }],
      comboItems: [{ itemNombre: 'Canguil' }]
    };
    const funcion = {
      peliculaId: e.ids.pelicula,
      fecha,
      hora: '18:30',
      sala: 'Sala VIP',
      precio: 7.5,
      formato: '3D',
      asientosDisponibles: 5
    };
    const recompensa = {
      nombre: 'Premio',
      descripcion: 'Una descripción',
      categoria: 'bar',
      puntosRequeridos: 10,
      tipo: 'producto',
      valor: 5,
      stock: 3,
      limitePorUsuario: 1,
      validezDias: 30,
      imagenUrl: 'assets/x.png',
      disponible: true,
      terminos: ['Uno']
    };
    const productos = [
      { productoId: productoLibre, cantidad: 2, tamanoId: null, extrasIds: [], notas: 'Sin sal' }
    ];
    return [
      ['post /movies', pelicula, 201],
      [`put /movies/${e.ids.pelicula}`, pelicula, 200],
      ['post /coming-soon', estreno, 201],
      ['post /bar', producto, 201],
      [`put /bar/${e.ids.producto}`, producto, 200],
      ['post /functions', funcion, 201],
      [`put /functions/${e.ids.funcion}`, { ...funcion, sala: 'Sala 2', asientosDisponibles: 1, peliculaId: undefined, activo: true }, 200],
      ['post /rewards', recompensa, 201],
      [`put /rewards/${e.ids.recompensa}`, recompensa, 200],
      [
        'post /comments',
        {
          tipo: 'pelicula',
          peliculaId: e.ids.pelicula,
          titulo: 'Título',
          contenido: 'Un contenido largo',
          puntuacion: 4
        },
        201
      ],
      ['post /favorites', { peliculaId: e.ids.pelicula }, 201],
      ['post /history', { peliculaId: e.ids.pelicula, tipoAccion: 'vista' }, 201],
      ['post /holds', { funcionId: funcionLibre, asientos: [{ asientoId: asientoLibre, tipoEntrada: 'nino' }] }, 201],
      ['post /checkout/quote', { reservaId: null, productos, puntos: 0 }, 200],
      [
        'post /checkout/payments',
        {
          clave: randomUUID(),
          metodo: 'tarjeta',
          tarjeta: 'aprobada',
          totalEsperado: 9.07,
          cliente: { nombre: 'Cliente', email: 'c@cine.test', telefono: '0991234567' },
          productos
        },
        201
      ],
      ['put /admin/config/precio_vip_multiplicador', { valor: 1.5 }, 200]
    ];
  };

  test('cada formulario acepta sus datos válidos', async () => {
    const estados = [];
    for (const [ruta, cuerpo] of cuerpos()) {
      const [metodo, url] = ruta.split(' ');
      const { status } = await e.pedir(metodo, url, 'admin', cuerpo);
      estados.push(`${ruta} -> ${status}`);
    }
    expect(estados).toEqual(cuerpos().map(([ruta, , estado]) => `${ruta} -> ${estado}`));
  });

  test('ningún campo inválido produce un error 500', async () => {
    const tareas = cuerpos().flatMap(([ruta, cuerpo]) => {
      const [metodo, url] = ruta.split(' ');
      const variantes = Object.keys(cuerpo).flatMap((clave) =>
        [undefined, ...VALORES].map((valor) => [clave, valor, { ...cuerpo, [clave]: valor }])
      );
      // También dentro de cada producto, de cada asiento y de los datos del cliente
      for (const lista of ['productos', 'asientos']) {
        (cuerpo[lista] || []).forEach((item, i) =>
          Object.keys(item).forEach((clave) =>
            VALORES.forEach((valor) => {
              const items = cuerpo[lista].map((otro, j) => (i === j ? { ...item, [clave]: valor } : otro));
              variantes.push([`${lista}[${i}].${clave}`, valor, { ...cuerpo, [lista]: items }]);
            })
          )
        );
      }
      Object.keys(cuerpo.cliente || {}).forEach((clave) =>
        VALORES.forEach((valor) =>
          variantes.push([`cliente.${clave}`, valor, { ...cuerpo, cliente: { ...cuerpo.cliente, [clave]: valor } }])
        )
      );
      return variantes.map(([clave, valor, datos]) => async () => {
        // El límite de compras respondería 429 antes de validar nada
        limits.compra.resetKey(String(e.usuarios.admin.id));
        const { status } = await e.pedir(metodo, url, 'admin', datos);
        return status < 500 ? null : `${ruta} ${clave}=${String(JSON.stringify(valor)).slice(0, 30)} -> ${status}`;
      });
    });
    expect(await enParalelo(tareas)).toEqual([]);
  }, 60000);

  test('lo que no existe responde 404 o 409', async () => {
    const { ids } = e;
    const casos = [
      ['put', '/bar/999999', { nombre: 'N', descripcion: 'D', precio: 1, categoria: 'C' }, 404],
      ['delete', '/bar/999999', undefined, 404],
      ['patch', '/bar/999999/toggle-disponibilidad', undefined, 404],
      ['put', `/coming-soon/999999`, {}, 400],
      [
        'post',
        '/comments',
        { tipo: 'pelicula', peliculaId: 999999, titulo: 'Título', contenido: 'Un contenido largo', puntuacion: 4 },
        404
      ],
      [
        'post',
        '/checkout/payments',
        {
          clave: randomUUID(),
          metodo: 'tarjeta',
          tarjeta: 'aprobada',
          cliente: { nombre: 'Cliente', email: 'c@cine.test' },
          reservaId: UUID,
          productos: []
        },
        409
      ]
    ];
    for (const [metodo, url, cuerpo, estado] of casos) {
      const { status } = await e.pedir(metodo, url, 'admin', cuerpo);
      expect(`${metodo} ${url} -> ${status}`).toBe(`${metodo} ${url} -> ${estado}`);
    }
  });

  test('vaciar favoritas borra solo las propias', async () => {
    await e.query('DELETE FROM favoritas');
    await e.query('INSERT INTO favoritas (usuario_id, pelicula_id) VALUES ($1, $3), ($2, $3)', [
      e.usuarios.cliente.id,
      e.usuarios.otro.id,
      e.ids.pelicula
    ]);
    const res = await e.pedir('delete', '/favorites/clear', 'cliente');
    expect([res.status, res.body.data.deletedCount]).toEqual([200, 1]);
    expect((await e.query('SELECT usuario_id FROM favoritas')).rows).toEqual([{ usuario_id: e.usuarios.otro.id }]);
  });

  describe('funciones', () => {
    const crear = async (sql) =>
      (
        await e.query(
          `INSERT INTO funciones_cine (pelicula_id, fecha, hora, sala, precio) VALUES ($1, ${sql}, 5) RETURNING id, fecha::text AS fecha, hora::text AS hora, sala`,
          [e.ids.pelicula]
        )
      ).rows[0];
    const base = () => ({ peliculaId: e.ids.pelicula, fecha, hora: '10:00', sala: 'Sala 5', precio: 5 });

    test.each([
      ['fecha pasada', { fecha: '2020-01-01' }],
      ['fecha imposible', { fecha: '2027-02-31' }],
      ['hora imposible', { hora: '25:00' }],
      ['precio cero', { precio: 0 }],
      ['precio negativo', { precio: -5 }],
      ['sala desconocida', { sala: 'Sala 99' }],
      ['formato desconocido', { formato: '8D' }],
      ['sin asientos', { asientosDisponibles: 0 }],
      ['más de 100 asientos', { asientosDisponibles: 101 }]
    ])('no se crea con %s', async (_, cambio) => {
      expect((await e.pedir('post', '/functions', 'admin', { ...base(), ...cambio })).status).toBe(400);
    });

    test('no se crea hoy a una hora que ya pasó', async () => {
      const {
        rows: [ayer]
      } = await e.query(
        `SELECT (LOCALTIMESTAMP - interval '1 minute')::date::text AS fecha, to_char(LOCALTIMESTAMP - interval '1 minute', 'HH24:MI') AS hora`
      );
      expect((await e.pedir('post', '/functions', 'admin', { ...base(), ...ayer })).status).toBe(400);
    });

    test('una función pasada se corrige, pero no se mueve a otra fecha pasada', async () => {
      const pasada = await crear(`'2024-01-10', '20:00', 'Sala 4'`);
      const editar = (datos) =>
        e.pedir('put', `/functions/${pasada.id}`, 'admin', {
          fecha: pasada.fecha,
          hora: '20:00',
          sala: 'Sala 4',
          precio: 6,
          ...datos
        });
      expect((await editar({})).status).toBe(200);
      expect((await editar({ fecha: '2024-01-11' })).status).toBe(400);
      expect((await editar({ hora: '21:00' })).status).toBe(400);
      expect((await editar({ fecha })).status).toBe(200);
    });

    test('mover solo la hora también detecta el choque de sala', async () => {
      const una = await crear(`CURRENT_DATE + 5, '16:00', 'Sala 3'`);
      await crear(`CURRENT_DATE + 5, '19:00', 'Sala 3'`);
      expect((await e.pedir('put', `/functions/${una.id}`, 'admin', { hora: '19:00' })).status).toBe(409);
      // Fase 5: a las 17:00 todavía se cruza con la de las 19:00; a las 13:00 la sala está libre
      expect((await e.pedir('put', `/functions/${una.id}`, 'admin', { hora: '17:00' })).status).toBe(409);
      expect((await e.pedir('put', `/functions/${una.id}`, 'admin', { hora: '13:00' })).status).toBe(200);
    });
  });
});

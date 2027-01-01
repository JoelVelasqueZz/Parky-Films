/** Identificadores, fechas y filtros inválidos en cada ruta: 400 o 404, nunca 500 */
const { crearEntorno } = require('./entorno');
const { RUTAS, EJEMPLOS, partes } = require('./rutas');
const { enParalelo } = require('./en-paralelo');

const TODAS = Object.values(RUTAS).flat();
const ID_INVALIDO = ['abc', '5abc', '99999999999', '-1', '0', '1.5', '%00'];
const PARAMETROS = {
  funcionId: ['abc', '1'], orderId: ['abc', '1'],
  fecha: ['abc', '2026-02-31', '2026-13-01'],
  genero: ['%00'], categoria: ['%00'], codigo: ['%00%00%00%00%00%00'], token: ['%00'], clave: ['%00'],
  puntos: ['abc', '-1', '99999999999'], points: ['abc', '-1', '99999999999']
};
const CONSULTAS = [
  ...['page', 'limit'].flatMap((n) => ['abc', '-1', '0', '99999999999', '1.5', ''].map((v) => `${n}=${v}`)),
  'offset=abc', 'offset=-1', 'offset=99999999999999999999', 'days=abc', 'days=99999999999', 'anio=abc', 'anio=99999999999',
  'recompensa_id=abc', 'recompensa_id=99999999999', 'usuario_id=abc', 'puntos=abc',
  'fechaInicio=abc', 'fechaInicio=2026-02-31&fechaFin=2026-03-01', 'fechaFin=2026-13-01', 'fechaDesde=2026-02-31', 'fechaHasta=abc',
  'fecha_desde=abc', 'fecha_hasta=2026-02-31', 'start_date=2026-02-31', 'end_date=abc',
  'q=%00', 'search=%00', 'q[]=a', 'q[a]=b', 'q=a&q=b', 'search[]=a', 'genero[]=a', 'formato[]=pdf',
  'tabla=nada', 'accion=nada', 'severidad=nada', 'revisada=quizas', 'estado=nada', 'tipo=nada', 'tipoAccion=nada', 'constructor=1'
];

describe('Parámetros y consultas inválidos', () => {
  let e;
  beforeAll(async () => {
    e = await crearEntorno();
    ['error', 'warn', 'log'].forEach((m) => jest.spyOn(console, m).mockImplementation(() => {}));
  });
  afterAll(async () => { jest.restoreAllMocks(); await e.cerrar(); });

  test('ningún parámetro de ruta inválido llega a la base', async () => {
    const tareas = TODAS.flatMap((ruta) => {
      const [metodo, plantilla] = ruta.split(' ');
      return [...plantilla.matchAll(/:(\w+)/g)].flatMap(([, nombre]) => (PARAMETROS[nombre] || ID_INVALIDO).map((valor) => async () => {
        const url = plantilla.replace(`:${nombre}`, valor).replace(/:(\w+)/g, (_, n) => EJEMPLOS[n]);
        const { status } = await e.pedir(metodo.toLowerCase(), url, 'admin');
        return [400, 404].includes(status) ? null : `${metodo} ${url} -> ${status}`;
      }));
    });
    expect(await enParalelo(tareas)).toEqual([]);
  }, 60000);

  // Una prueba por módulo: son casi 3000 peticiones y, juntas, pasaban del minuto con el equipo cargado
  const LECTURAS = TODAS.filter((r) => r.startsWith('GET') && !r.includes('/auth/google'));
  const MODULOS = [...new Set(LECTURAS.map((r) => r.split('/')[1]))];
  test.each(MODULOS)('ninguna consulta inválida produce un error 500 en /%s', async (modulo) => {
    const tareas = LECTURAS.filter((r) => r.split('/')[1] === modulo).flatMap((ruta) => {
      const [metodo, url] = partes(ruta);
      return CONSULTAS.map((consulta) => async () => {
        const { status } = await e.pedir(metodo, `${url}?${consulta}`, 'admin');
        return status < 500 ? null : `${ruta}?${consulta} -> ${status}`;
      });
    });
    expect(tareas.length).toBeGreaterThan(0);
    expect(await enParalelo(tareas)).toEqual([]);
  }, 60000);
});

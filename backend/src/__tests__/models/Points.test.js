jest.mock('../../modules/points/points.repository');
jest.mock('../../shared/db', () => ({ transaction: (accion) => accion({}) }));
jest.mock('../../shared/settings/settings.service', () => ({ getSettings: jest.fn() }));

const repository = require('../../modules/points/points.repository');
const { getSettings } = require('../../shared/settings/settings.service');
const points = require('../../modules/points/points.service');

let saldo;
let movimientos;

// Repositorio en memoria: el saldo y los movimientos de un usuario
function simularBase() {
  const actual = async () => ({ puntosActuales: saldo });
  repository.findBalance.mockImplementation(actual);
  repository.lockBalance.mockImplementation(actual);
  repository.changeBalance.mockImplementation(async (_, { current }) => {
    saldo += current;
    return actual();
  });
  repository.insertTransaction.mockImplementation(async ({ type, points: puntos, before, after, metadata }) => {
    movimientos.push({ tipo: type, puntos, anteriores: before, nuevos: after, metadata });
    return { id: movimientos.length };
  });
  repository.hasWelcomePoints.mockImplementation(async () =>
    movimientos.some((m) => m.metadata?.tipo === 'bienvenida')
  );
}

describe('Points', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    saldo = 0;
    movimientos = [];
    simularBase();
    getSettings.mockResolvedValue({ puntosPorDolar: 2, puntosBienvenida: 50 });
  });
  afterEach(() => console.error.mockRestore());

  test('da los puntos de bienvenida configurados una sola vez', async () => {
    expect(await points.giveWelcomePoints(1)).toMatchObject({ puntosGanados: 50, puntosTotales: 50 });
    expect(await points.giveWelcomePoints(1)).toMatchObject({ puntosGanados: 0, puntosTotales: 50 });
    expect(saldo).toBe(50);
    expect(movimientos).toHaveLength(1);
  });

  test('no da puntos de bienvenida si el ajuste es cero', async () => {
    getSettings.mockResolvedValue({ puntosPorDolar: 1, puntosBienvenida: 0 });
    expect(await points.giveWelcomePoints(1)).toMatchObject({ puntosGanados: 0 });
    expect(movimientos).toHaveLength(0);
  });

  test('una compra da puntos según el ajuste, redondeando hacia abajo', async () => {
    const r = await points.rewardPurchase(1, 10.75, { orderId: 'abc' });
    expect(r).toMatchObject({ ganados: 21, total: 21 });
    expect(movimientos[0]).toMatchObject({
      tipo: 'ganancia',
      anteriores: 0,
      nuevos: 21,
      metadata: { orden_id: 'abc' }
    });
  });

  test('usar puntos descuenta el saldo y registra el movimiento', async () => {
    saldo = 100;
    expect(await points.usePoints(1, 30, 'Canje')).toMatchObject({ puntos: 30, puntosNuevos: 70 });
    expect(movimientos[0]).toMatchObject({ tipo: 'uso', anteriores: 100, nuevos: 70 });
  });

  test('no deja usar más puntos de los disponibles', async () => {
    saldo = 10;
    await expect(points.usePoints(1, 11, 'Canje')).rejects.toThrow('Puntos insuficientes');
    expect(saldo).toBe(10);
    expect(await points.canUsePoints(1, 10)).toBe(true);
    expect(await points.canUsePoints(1, 11)).toBe(false);
  });

  test('100 puntos equivalen a un dólar', () => {
    expect(points.pointsValue(100)).toBe(1);
    expect(points.pointsValue(255)).toBe(2.55);
    expect(points.pointsValue(0)).toBe(0);
    expect(points.pointsValue(-5)).toBe(0);
  });
});

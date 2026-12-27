const request = require('supertest');
const { createApp } = require('../app');

describe('Imágenes del catálogo', () => {
  const original = process.env;
  let app;

  beforeAll(() => {
    process.env = { ...original, SESSION_SECRET: 'clave-de-prueba-sesion' };
    app = createApp();
  });
  afterAll(() => { process.env = original; });

  test('la API sirve las imágenes en /assets', async () => {
    const res = await request(app).get('/assets/bar/combo-clasico.png');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('image/png');
  });

  test('una imagen que no existe responde 404', async () => {
    const res = await request(app).get('/assets/bar/no-existe.png');

    expect(res.status).toBe(404);
  });
});

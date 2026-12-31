const fs = require('fs');
const path = require('path');
const request = require('supertest');
const { createApp } = require('../app');
const { BAR, REWARDS } = require('../../db/bar');

describe('Imágenes del catálogo', () => {
  const original = process.env;
  let app;

  beforeAll(() => {
    process.env = { ...original, SESSION_SECRET: 'clave-de-prueba-sesion' };
    app = createApp();
  });
  afterAll(() => { process.env = original; });

  test('la API sirve las imágenes en /assets', async () => {
    const res = await request(app).get('/assets/bar/combo-clasico.webp');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('image/webp');
  });

  test('una imagen que no existe responde 404', async () => {
    const res = await request(app).get('/assets/bar/no-existe.webp');

    expect(res.status).toBe(404);
  });

  test('cada producto y recompensa de ejemplo tiene su foto, y no sobra ninguna', () => {
    const carpeta = path.join(__dirname, '../../public/assets');
    const fotos = [...BAR.map(([, foto]) => `bar/${foto}`), ...REWARDS.map(([, foto]) => foto)].map((foto) => `${foto}.webp`);
    const archivos = ['bar', 'recompensas'].flatMap((tipo) => fs.readdirSync(path.join(carpeta, tipo)).map((archivo) => `${tipo}/${archivo}`));

    expect(archivos.sort()).toEqual([...new Set(fotos)].sort());
  });
});

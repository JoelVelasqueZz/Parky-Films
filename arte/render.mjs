// Convierte los dibujos SVG en las imágenes que sirve la API
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(path.join(raiz, 'frontend', 'package.json'))('playwright');
const letra = readFileSync(
  path.join(raiz, 'frontend/node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2')
).toString('base64');

export async function render(dibujos, { ancho, alto, salida = path.join(raiz, 'backend', 'public', 'assets') }) {
  const navegador = await chromium.launch();
  const contexto = await navegador.newContext({ viewport: { width: ancho, height: alto } });
  const pagina = async ({ archivo, svg }) => {
    const hoja = await contexto.newPage();
    await hoja.setContent(
      `<style>@font-face{font-family:Archivo;src:url(data:font/woff2;base64,${letra});font-weight:100 900;font-stretch:62% 125%}*{margin:0}svg{display:block}text{font-family:Archivo}</style><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ancho} ${alto}" width="${ancho}" height="${alto}">${svg}</svg>`
    );
    await hoja.evaluate(() => document.fonts.ready);
    const imagen = await hoja.screenshot({ omitBackground: true });
    const destino = path.join(salida, archivo);
    mkdirSync(path.dirname(destino), { recursive: true });
    writeFileSync(destino, imagen);
    await hoja.close();
  };
  for (let i = 0; i < dibujos.length; i += 6) await Promise.all(dibujos.slice(i, i + 6).map(pagina));
  await navegador.close();
}

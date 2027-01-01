// Prueba de punta a punta: un cliente compra entradas y bar, y el personal valida la entrada.
// Se ejecuta con: npm run test:e2e (desde la raíz). Necesita Docker y libres los puertos 3100 y 4200.
// Usa la base temporal de compose.test.yaml, así que nunca toca la base de desarrollo.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { connect } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const frontend = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.join(frontend, '..');
const shots = path.join(frontend, 'coverage', 'e2e');
const { Client } = createRequire(path.join(root, 'backend', 'package.json'))('pg');
const axe = readFileSync(path.join(frontend, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');

const WEB = 'http://localhost:4200';
const API = 'http://localhost:3100/api';
const DB = { host: '127.0.0.1', port: 5452, user: 'postgres', password: 'prueba', database: 'e2e' };
const PASSWORD = 'Prueba-12345';
const secret = () => randomBytes(32).toString('hex');
const env = {
  ...process.env,
  NODE_ENV: 'development',
  DB_HOST: DB.host,
  DB_PORT: String(DB.port),
  DB_USER: DB.user,
  DB_PASSWORD: DB.password,
  DB_NAME: DB.database,
  JWT_SECRET: secret(),
  SESSION_SECRET: secret(),
  FRONTEND_URL: WEB,
  BACKEND_URL: 'http://localhost:3100',
  EMAIL_USER: '',
  EMAIL_PASSWORD: '',
  PAYPAL_OFICIAL: 'false',
  NG_CLI_ANALYTICS: 'false'
};

const compose = ['compose', '-f', path.join(root, 'compose.test.yaml')];
const servers = [];
const problems = [];

function run(command, args, options = {}) {
  const { status } = spawnSync(command, args, { stdio: 'inherit', cwd: root, env, ...options });
  if (status !== 0) throw new Error(`Falló: ${command} ${args.join(' ')}`);
}

const isBusy = (port) =>
  new Promise((resolve) => {
    const socket = connect(port, 'localhost');
    socket.once('connect', () => (socket.destroy(), resolve(true)));
    socket.once('error', () => resolve(false));
  });

function serve(name, args, cwd, port) {
  const child = spawn(process.execPath, args, {
    cwd,
    env: { ...env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const output = [];
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => output.push(chunk));
  servers.push({ name, child, output });
}

async function waitFor(url, seconds = 60) {
  for (let i = 0; i < seconds * 2; i++) {
    const response = await fetch(url).catch(() => null);
    if (response?.ok) return;
    const stopped = servers.find(({ child }) => child.exitCode !== null);
    if (stopped) throw new Error(`${stopped.name} se detuvo:\n${stopped.output.join('')}`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(
    `No respondió ${url}\n${servers.map(({ name, output }) => `${name}:\n${output.join('')}`).join('\n')}`
  );
}

/** Accesibilidad y desborde de la vista que está abierta */
async function review(page, view) {
  await page.evaluate(() => scrollTo(0, 0));
  await page.evaluate(axe);
  const { overflow, violations } = await page.evaluate(async () => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    violations: (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map(
      (violation) => `${violation.id} en ${violation.nodes[0].target.join(' ')}`
    )
  }));
  if (overflow > 0) problems.push(`${view}: se desborda ${overflow} px`);
  problems.push(...violations.map((violation) => `${view}: ${violation}`));
}

async function open(browser, device, viewport) {
  const context = await browser.newContext({
    viewport,
    locale: 'es-EC',
    timezoneId: 'America/Guayaquil',
    reducedMotion: 'reduce'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => problems.push(`${device}: ${error.message}`));
  return page;
}

async function login(page, email, password) {
  await page.goto(`${WEB}/login`);
  await page.fill('input[type=email]', email);
  await page.fill('input[type=password]', password);
  await page.keyboard.press('Enter');
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

/** Compra dos asientos y un producto del bar. Devuelve el código que va debajo del QR. */
async function buy(page, device, showtime, payment) {
  const { data: legal } = await (await fetch(`${API}/legal`)).json();
  const email = `${device}@cine.test`;
  const registered = await fetch(`${API}/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      nombre: 'Lucía Prueba',
      email,
      password: PASSWORD,
      confirmarPassword: PASSWORD,
      aceptaTerminos: true,
      mayorDe15: true,
      versionTerminos: legal.version
    })
  });
  if (!registered.ok) throw new Error(`No se creó la cuenta: ${await registered.text()}`);
  await login(page, email, PASSWORD);

  await page.goto(`${WEB}/ticket-purchase/${showtime.peliculaId}?funcion=${showtime.id}`);
  await page.getByRole('button', { name: 'Elegir asientos' }).waitFor();
  await review(page, `${device}, función`);
  await page.getByRole('button', { name: 'Elegir asientos' }).click();
  for (const count of [1, 2]) {
    await page.locator('.mapa .butaca.libre:not(.vip):not(.elegida)').first().click();
    await page.waitForFunction((n) => document.querySelectorAll('.mapa .butaca.elegida').length === n, count);
  }
  await review(page, `${device}, asientos`);
  await page.getByRole('button', { name: /Reservar asientos/ }).click();
  await page.waitForURL('**/cart');

  // La promoción del canguil lleva a los productos que descuenta
  await page.goto(`${WEB}/promociones`);
  await page.locator('app-promotion-card a[href*="category=Canguil"]').first().click();
  await page.locator('main .precio').first().waitFor();
  await page.goto(`${WEB}/bar`);
  await page
    .getByRole('button', { name: /^Agregar/ })
    .first()
    .waitFor();
  await review(page, `${device}, bar`);
  await page
    .getByRole('button', { name: /^Agregar/ })
    .first()
    .click();
  await page.goto(`${WEB}/cart`);
  await page.locator('.resumen .pagar').waitFor();
  await review(page, `${device}, carrito`);
  await page.locator('.resumen .pagar').click();

  await page.locator('#nombre').waitFor();
  if (payment === 'paypal') await page.locator('#metodo-paypal-demo').check();
  await page.locator('input[name=aceptaTerminos]').check();
  await review(page, `${device}, pago`);
  await page.locator('button[type=submit].btn-lg').click();
  if (payment === 'paypal') await page.getByRole('button', { name: 'Aprobar pago de prueba' }).click();

  await page.waitForURL('**/order/**');
  const code = (await page.locator('app-ticket-card .codigo').innerText()).trim();
  await review(page, `${device}, entrada`);
  return code;
}

async function validate(page, code, expected) {
  await page.goto(`${WEB}/empleado/validar`);
  await page.fill('#ticket-code', code);
  await page.getByRole('button', { name: 'Comprobar' }).click();
  const title = (await page.locator('.resultado h2').innerText()).trim();
  if (!expected.test(title)) throw new Error(`Al validar ${code} salió «${title}» y se esperaba ${expected}`);
}

async function test(browser, db) {
  const { data: showtimes } = await (await fetch(`${API}/functions`)).json();
  const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  const later = showtimes.filter((item) => item.asientosDisponibles > 20 && item.fecha.slice(0, 10) > tomorrow);
  if (later.length < 2) throw new Error('No hay funciones para comprar');

  const desktop = await open(browser, 'escritorio', { width: 1366, height: 820 });
  const phone = await open(browser, 'telefono', { width: 390, height: 844 });
  const staff = await open(browser, 'personal', { width: 390, height: 844 });
  const pages = { escritorio: desktop, telefono: phone, personal: staff };
  try {
    const [first, second] = await Promise.all([
      buy(desktop, 'escritorio', later[0], 'tarjeta'),
      buy(phone, 'telefono', later[1], 'paypal')
    ]);
    console.log('Dos compras hechas: una con tarjeta de prueba y otra con el PayPal simulado.');

    await login(staff, 'empleado@cine.local', 'Empleado12345!');
    await validate(staff, second, /Muy temprano/);
    // La función empieza en media hora: ya se puede entrar
    await db.query(
      `UPDATE funciones_cine SET fecha = (now() + interval '30 minutes')::date, hora = (now() + interval '30 minutes')::time
       WHERE id = $1`,
      [later[0].id]
    );
    await validate(staff, first, /Puede pasar/);
    await review(staff, 'personal, entrada válida');
    await validate(staff, first, /Ya se usó/);
    await validate(staff, 'NOEXISTE00', /Código falso/);
    console.log('La entrada vale una sola vez, no antes de tiempo, y un código inventado no pasa.');
  } catch (error) {
    mkdirSync(shots, { recursive: true });
    for (const [name, page] of Object.entries(pages)) {
      await page.screenshot({ path: path.join(shots, `${name}.png`), fullPage: true }).catch(() => {});
    }
    console.error(`Capturas del fallo en ${shots}`);
    throw error;
  }
}

let browser;
let db;
let failed = false;
let started = false;
try {
  for (const port of [3100, 4200]) {
    if (await isBusy(port))
      throw new Error(`El puerto ${port} está ocupado. Cierra la web y la API antes de la prueba.`);
  }
  started = true;
  run('docker', [...compose, 'up', '-d', '--wait']);
  run(process.execPath, ['db/setup.js'], { cwd: path.join(root, 'backend') });
  serve('La API', ['server.js'], path.join(root, 'backend'), 3100);
  serve(
    'La web',
    [path.join('node_modules', '@angular', 'cli', 'bin', 'ng.js'), 'serve', '--port', '4200'],
    frontend,
    4200
  );
  await Promise.all([waitFor(`${API}/legal`), waitFor(WEB)]);
  db = new Client({ ...DB, options: '-c timezone=America/Guayaquil' });
  await db.connect();
  browser = await chromium.launch();
  await test(browser, db);
  if (problems.length) throw new Error(problems.join('\n'));
  console.log('Todo bien: compra completa, sin fallos de accesibilidad ni desbordes.');
} catch (error) {
  failed = true;
  console.error(error.message);
} finally {
  await browser?.close();
  await db?.end();
  for (const { child } of servers) child.kill();
  if (started) spawnSync('docker', [...compose, 'down', '-v'], { stdio: 'inherit', cwd: root });
}
process.exit(failed ? 1 : 0);

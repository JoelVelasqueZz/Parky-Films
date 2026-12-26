// Levanta la base temporal, ejecuta las pruebas de la API y la apaga, también si algo falla.
// Con --mantener la base sigue encendida al terminar.
const path = require('path');
const { spawnSync } = require('child_process');

const backend = path.join(__dirname, '..', '..', '..');
const compose = ['compose', '-f', path.join(backend, '..', 'compose.test.yaml')];
const args = process.argv.slice(2);
const mantener = args.includes('--mantener');
const ejecutar = (comando, argumentos) => spawnSync(comando, argumentos, { stdio: 'inherit', cwd: backend }).status ?? 1;

let estado = ejecutar('docker', [...compose, 'up', '-d', '--wait']);
if (estado === 0) {
  const jest = require.resolve('jest/bin/jest');
  estado = ejecutar(process.execPath, [jest, '--config', 'jest.api.config.js', ...args.filter((a) => a !== '--mantener')]);
}
if (!mantener) ejecutar('docker', [...compose, 'down', '-v']);
process.exit(estado);

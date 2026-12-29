/** Ningún enlace de la web puede llevar a "#" ni marcar o escribir a un número que no es del cine */
const fs = require('fs');
const path = require('path');

const WEB = path.join(__dirname, '..', '..', '..', 'frontend', 'src');
const FORBIDDEN = [/href\s*=\s*["']#["']/, /["'`]tel:/, /wa\.me|api\.whatsapp\.com/];

const files = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return files(full);
    return /\.(html|ts)$/.test(entry.name) && !entry.name.endsWith('.spec.ts') ? [full] : [];
  });

test('la web no tiene enlaces vacíos, de teléfono ni de WhatsApp', () => {
  const found = files(WEB).filter((file) => {
    const content = fs.readFileSync(file, 'utf8');
    return FORBIDDEN.some((pattern) => pattern.test(content));
  });
  expect(found.map((file) => path.relative(WEB, file))).toEqual([]);
});

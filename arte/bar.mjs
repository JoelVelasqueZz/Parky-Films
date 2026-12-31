// Dibuja los productos del bar y las recompensas. Uso, desde la raíz: node arte/bar.mjs [carpeta de salida]
// Son ilustraciones propias hechas con SVG: no hay fotos, marcas ni imágenes de terceros.
import { render } from './render.mjs';

const VERDE = '#0b5a3c';
const VERDE_OSCURO = '#084630';
const CREMA = '#fff6e3';
const AMARILLO = '#ffd23f';
const TINTA = '#10261d';
const ROJO = '#d8322b';

/** Azar repetible: el mismo dibujo en cada ejecución */
const azar = (semilla) => () => (semilla = (semilla * 1664525 + 1013904223) >>> 0) / 4294967296;

const vaso = (x, y, arriba, abajo, alto) =>
  `M${x - arriba / 2} ${y}H${x + arriba / 2}L${x + abajo / 2} ${y + alto}Q${x} ${y + alto + arriba * 0.07} ${x - abajo / 2} ${y + alto}Z`;

const sombra = (x, y, ancho) =>
  `<ellipse cx="${x}" cy="${y}" rx="${ancho}" ry="${ancho * 0.085}" fill="${TINTA}" opacity=".14"/>`;

let cortes = 0;
const recorte = (forma, dentro) => {
  const id = `c${cortes++}`;
  return `<clipPath id="${id}"><path d="${forma}"/></clipPath><g clip-path="url(#${id})">${dentro}</g>`;
};

const COLORES = { clasicas: ['#fff6dc', '#ffe49a', '#e9b949'], dulces: ['#f0b65a', '#d98f33', '#a9621d'] };

function grano(x, y, r, giro, [claro, medio, oscuro]) {
  return `<g transform="translate(${x} ${y}) rotate(${giro}) scale(${r / 20})"><path d="M-17 4a11 11 0 0 1 4-19 12 12 0 0 1 21-3 11 11 0 0 1 10 17 11 11 0 0 1-9 17 13 13 0 0 1-17 1A10 10 0 0 1-17 4Z" fill="${medio}"/><path d="M-14-1a9 9 0 0 1 4-13 10 10 0 0 1 16-2 9 9 0 0 1 7 13q-7 7-14 2-6 6-13 0Z" fill="${claro}"/><path d="M-3 2q5 6 10 0-1 9-6 9-4-2-4-9Z" fill="${oscuro}"/></g>`;
}

function monton(x, y, ancho, alto, tipo, semilla) {
  const r = azar(semilla);
  const granos = [];
  for (let i = 0; i < 90; i++) {
    const u = r() * 2 - 1;
    const v = r();
    granos.push([
      x + u * ancho * 0.5 * (1 - v * 0.42),
      y - v * alto * Math.sqrt(1 - u * u * 0.85),
      ancho * 0.066 * (0.85 + r() * 0.4),
      r() * 360
    ]);
  }
  granos.sort((a, b) => a[1] - b[1]);
  return `<ellipse cx="${x}" cy="${y - alto * 0.28}" rx="${ancho * 0.46}" ry="${alto * 0.62}" fill="${COLORES[tipo][1]}"/>${granos.map((g) => grano(...g, COLORES[tipo])).join('')}`;
}

function balde(x, y, arriba, alto, raya, tipo, semilla) {
  const abajo = arriba * 0.72;
  const n = 11;
  let rayas = '';
  for (let i = 0; i < n; i += 2) {
    const a = (p, w) => x - w / 2 + (w * p) / n;
    rayas += `<path d="M${a(i, arriba)} ${y}H${a(i + 1, arriba)}L${a(i + 1, abajo)} ${y + alto * 1.1}H${a(i, abajo)}Z" fill="${raya}"/>`;
  }
  return `${sombra(x, y + alto, arriba * 0.45)}${monton(x, y + 8, arriba * 0.97, alto * 0.42, tipo, semilla)}
${recorte(vaso(x, y, arriba, abajo, alto), `<rect x="${x - arriba}" y="${y}" width="${arriba * 2}" height="${alto * 1.2}" fill="${CREMA}"/>${rayas}<path d="M${x + arriba * 0.2} ${y}h${arriba}v${alto * 1.2}h-${arriba * 1.08}Z" fill="${TINTA}" opacity=".12"/>`)}
<rect x="${x - arriba / 2 - 7}" y="${y - 9}" width="${arriba + 14}" height="20" rx="10" fill="#fffdf6"/><rect x="${x + arriba * 0.2}" y="${y - 9}" width="${arriba * 0.3 + 7}" height="20" rx="10" fill="#e4dcc8"/>`;
}

/** Vaso con tapa y sorbete. Si el vaso es transparente se ve la bebida. */
function bebida(x, y, arriba, alto, color, oscuro, adentro = '') {
  const abajo = arriba * 0.72;
  return `${sombra(x, y + alto, arriba * 0.45)}<path d="M${x + arriba * 0.08} ${y - 20}L${x + arriba * 0.24} ${y - alto * 0.42}l${arriba * 0.24} ${-arriba * 0.1}" fill="none" stroke="${AMARILLO}" stroke-width="${arriba * 0.075}" stroke-linejoin="round" stroke-linecap="round"/>
${recorte(vaso(x, y, arriba, abajo, alto), `<rect x="${x - arriba}" y="${y}" width="${arriba * 2}" height="${alto * 1.2}" fill="${color}"/>${adentro}<path d="M${x + arriba * 0.2} ${y}h${arriba}v${alto * 1.2}h-${arriba * 1.08}Z" fill="${oscuro}" opacity=".55"/>`)}
<path d="M${x - arriba * 0.46} ${y - 6}Q${x - arriba * 0.44} ${y - arriba * 0.24} ${x} ${y - arriba * 0.24}T${x + arriba * 0.46} ${y - 6}Z" fill="#fff" opacity=".78"/>
<rect x="${x - arriba / 2 - 8}" y="${y - 12}" width="${arriba + 16}" height="24" rx="12" fill="#fffdf6"/><rect x="${x + arriba * 0.2}" y="${y - 12}" width="${arriba * 0.3 + 8}" height="24" rx="12" fill="#dfe6e0"/>`;
}

const logo = (x, y, s) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-34-24h68v14a10 10 0 0 0 0 20v14h-68v-14a10 10 0 0 0 0-20Z" fill="${AMARILLO}"/><path d="M-9 14v-28h10a9 9 0 0 1 0 18h-10" fill="none" stroke="${VERDE}" stroke-width="7" stroke-linejoin="round"/></g>`;

function hielos(x, y, ancho, alto, semilla, color) {
  const r = azar(semilla);
  return Array.from({ length: 13 }, () => {
    const s = 38 + r() * 18;
    return `<rect x="${x - ancho / 2 + r() * (ancho - s)}" y="${y + r() * alto}" width="${s}" height="${s}" rx="9" fill="${color}" opacity="${0.16 + r() * 0.2}" transform="rotate(${r() * 50 - 25} ${x} ${y + alto / 2})"/>`;
  }).join('');
}

const limon = (x, y, r, giro = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${giro})"><circle r="${r}" fill="#6fa83a"/><circle r="${r * 0.86}" fill="#eef7cf"/>${Array.from({ length: 8 }, (_, i) => `<path transform="rotate(${i * 45})" d="M0-${r * 0.1}L${r * 0.27}-${r * 0.68}Q0-${r * 0.86}-${r * 0.27}-${r * 0.68}Z" fill="#b5d957"/>`).join('')}</g>`;

const bandeja = (x, y, ancho, alto, fondo) =>
  recorte(
    `M${x - ancho / 2} ${y}H${x + ancho / 2}L${x + ancho * 0.41} ${y + alto}Q${x} ${y + alto + 14} ${x - ancho * 0.41} ${y + alto}Z`,
    fondo +
      `<path d="M${x + ancho * 0.2} ${y}h${ancho}v${alto * 1.4}h-${ancho * 1.03}Z" fill="${TINTA}" opacity=".14"/>`
  );

const rayado = (x, y, ancho, alto, color, n) =>
  `<rect x="${x - ancho}" y="${y}" width="${ancho * 2}" height="${alto * 1.3}" fill="${CREMA}"/>` +
  Array.from(
    { length: n },
    (_, i) =>
      `<path d="M${x - ancho / 2 + (i * 2 * ancho) / (2 * n)} ${y}h${ancho / (2 * n)}l${-(i - n / 2) * 5} ${alto * 1.3}h${-ancho / (2 * n)}Z" fill="${color}"/>`
  ).join('');

/** Envoltorio con los bordes dentados */
function envoltorio(x, y, ancho, alto, color, oscuro, dentro) {
  const dientes = (cx, sentido) => {
    let d = `M${cx} ${y - alto / 2}`;
    const n = 9;
    for (let i = 0; i < n; i++) d += `l${sentido * 13} ${alto / n / 2}l${-sentido * 13} ${alto / n / 2}`;
    return d;
  };
  return `<path d="${dientes(x - ancho / 2, -1)}H${x}V${y - alto / 2}Z" fill="${oscuro}"/><path d="${dientes(x + ancho / 2, 1)}H${x}V${y - alto / 2}Z" fill="${oscuro}"/>
<path d="M${x - ancho / 2 + 34} ${y - alto / 2}Q${x} ${y - alto / 2 - 18} ${x + ancho / 2 - 34} ${y - alto / 2}V${y + alto / 2}Q${x} ${y + alto / 2 + 18} ${x - ancho / 2 + 34} ${y + alto / 2}Z" fill="${color}"/>
<path d="M${x - ancho / 2 + 34} ${y + alto * 0.18}Q${x} ${y + alto * 0.36} ${x + ancho / 2 - 34} ${y + alto * 0.18}V${y + alto / 2}Q${x} ${y + alto / 2 + 18} ${x - ancho / 2 + 34} ${y + alto / 2}Z" fill="${oscuro}" opacity=".5"/>${dentro}`;
}

const texto = (x, y, t, tam, color, extra = '') =>
  `<text x="${x}" y="${y}" text-anchor="middle" font-size="${tam}" font-weight="850" style="font-stretch:112%" letter-spacing="${-tam * 0.03}" fill="${color}" ${extra}>${t}</text>`;

const chocolate = (x, y, s) =>
  `<g transform="translate(${x} ${y}) rotate(-9) scale(${s})">${envoltorio(0, 0, 470, 176, AMARILLO, '#e0ac14', texto(-50, 24, 'Cacao', 74, '#4a2716'))}<path d="M150-92h118q14 0 14 14v156q0 14-14 14H150Z" fill="#5d3420"/><path d="M166-76h48v66h-48ZM222-76h44v66h-44ZM166 0h48v68h-48ZM222 0h44v68h-44Z" fill="#7a4a2e"/><path d="M150-92l16 23-16 23 16 23-16 23 16 23-16 23 16 23-16 23h-30V-92Z" fill="#e0ac14"/></g>`;

const GOMAS = [ROJO, AMARILLO, '#35b8b0', '#ff8a1f', '#7a4bb0', '#6fa83a'];
const gomitas = (x, y, s) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><g transform="rotate(5)">${envoltorio(0, 0, 500, 250, '#7a4bb0', '#5b3390', texto(0, 26, 'Gomitas', 88, CREMA))}</g>${[
    [-190, 176],
    [-120, 196],
    [-52, 180],
    [20, 200],
    [92, 182],
    [160, 198],
    [220, 172]
  ]
    .map(
      ([a, b], i) =>
        `<g transform="translate(${a} ${b}) rotate(${i * 37})"><rect x="-27" y="-22" width="54" height="44" rx="20" fill="${GOMAS[i % 6]}"/><rect x="-18" y="-15" width="24" height="10" rx="5" fill="#fff" opacity=".45"/></g>`
    )
    .join('')}</g>`;

const sal = (puntos) =>
  puntos
    .map(
      ([x, y]) =>
        `<rect x="${x}" y="${y}" width="11" height="8" rx="2" fill="#fffdf6" transform="rotate(${x % 60} ${x} ${y})"/>`
    )
    .join('');

const productos = {
  'palomitas-clasicas': () =>
    balde(360, 300, 320, 330, VERDE, 'clasicas', 7) +
    grano(180, 632, 34, 20, COLORES.clasicas) +
    grano(236, 652, 30, 160, COLORES.clasicas) +
    grano(536, 648, 32, 70, COLORES.clasicas),
  'palomitas-dulces': () =>
    balde(360, 300, 320, 330, '#f0ab00', 'dulces', 19) +
    grano(180, 632, 34, 20, COLORES.dulces) +
    grano(236, 652, 30, 160, COLORES.dulces) +
    grano(536, 648, 32, 70, COLORES.dulces),
  'refresco-cola': () =>
    bebida(
      360,
      230,
      270,
      410,
      '#5a2a1b',
      '#2c120b',
      hielos(360, 250, 250, 200, 5, '#fff') + `<rect x="200" y="230" width="320" height="26" fill="#d6a878"/>`
    ) + logo(350, 470, 1.55),
  'refresco-limon': () =>
    bebida(
      360,
      230,
      270,
      410,
      '#cfe87f',
      '#8bb53a',
      hielos(360, 250, 250, 260, 9, '#fff') + limon(300, 350, 52) + limon(400, 440, 56, 20) + limon(312, 540, 46, 10)
    ) + limon(520, 612, 58, 12),
  agua: () => {
    const cuerpo = 'M322 170h76v34q58 26 58 92v300q0 44-44 44H308q-44 0-44-44V296q0-66 58-92Z';
    return `${sombra(360, 640, 110)}${recorte(cuerpo, `<rect width="720" height="720" fill="#bfe6ee"/><path d="M240 330q60-22 120 0t120 0v340H240Z" fill="#7fcadb"/><path d="M404 150h90v520h-90Z" fill="${TINTA}" opacity=".1"/><path d="M288 300v300" stroke="#fff" stroke-width="16" stroke-linecap="round" opacity=".7"/>`)}<path d="M264 392h192v128H264Z" fill="${VERDE}"/><path d="M404 392h52v128h-52Z" fill="${VERDE_OSCURO}"/>${texto(356, 478, 'Agua', 62, AMARILLO)}<rect x="312" y="112" width="96" height="66" rx="12" fill="${VERDE}"/><path d="M334 122v46M360 122v46M386 122v46" stroke="${VERDE_OSCURO}" stroke-width="7"/>`;
  },
  cafe: () =>
    `${sombra(360, 640, 130)}<path d="M320 120c-26-28 26-44 0-76M372 112c-26-28 26-44 0-76" fill="none" stroke="${TINTA}" stroke-width="12" stroke-linecap="round" opacity=".18"/>${recorte(vaso(360, 210, 290, 210, 430), `<rect width="720" height="720" fill="${VERDE}"/><rect y="336" width="720" height="164" fill="#d9b98c"/><path d="M430 200h200v480H408Z" fill="${TINTA}" opacity=".16"/>`)}${logo(352, 418, 1.5)}<path d="M232 176h256l14 34H218Z" fill="#fffdf6"/><rect x="204" y="200" width="312" height="30" rx="15" fill="#fffdf6"/><path d="M430 176h58l14 34q14 2 14 15t-15 15h-82Z" fill="#dfe6e0"/><ellipse cx="548" cy="628" rx="34" ry="22" fill="#5d3420" transform="rotate(-24 548 628)"/><path d="M522 640q26-6 52-24" stroke="#2c120b" stroke-width="6" fill="none"/>`,
  pretzel: () => {
    // Dos cabos que suben cruzándose y se pegan al arco de arriba
    const arco = 'M360 176C300 92 130 110 130 280 130 420 240 560 360 560S590 420 590 280C590 110 420 92 360 176';
    const cabos = [
      'M360 176C430 250 330 330 420 400 470 440 500 470 520 500',
      'M360 176C290 250 390 330 300 400 250 440 220 470 200 500'
    ];
    const tira = (d) =>
      `<path d="${d}" stroke="#8f4f1c" stroke-width="86"/><path d="${d}" stroke="#c9782f" stroke-width="66" /><path d="${d}" stroke="#dd9142" stroke-width="20" transform="translate(-6 -12)" opacity=".7"/>`;
    return `${sombra(350, 632, 200)}<g transform="translate(0 6)" fill="none" stroke-linecap="round">${tira(arco)}${tira(cabos[1])}${tira(cabos[0])}</g>${sal(
      [
        [150, 220],
        [138, 300],
        [168, 390],
        [222, 470],
        [300, 536],
        [390, 546],
        [470, 486],
        [560, 380],
        [584, 300],
        [560, 200],
        [490, 140],
        [420, 146],
        [280, 140],
        [206, 160],
        [340, 372],
        [404, 360],
        [448, 424],
        [262, 430],
        [380, 280],
        [336, 270]
      ]
    )}<g transform="translate(540 580)"><path d="M-74-46H74L56 50Q0 62-56 50Z" fill="${VERDE}"/><path d="M26-46h48L56 50 18 56Z" fill="${VERDE_OSCURO}"/><ellipse cy="-46" rx="78" ry="22" fill="#fffdf6"/><ellipse cy="-45" rx="64" ry="15" fill="${AMARILLO}"/></g>`;
  },
  hotdog: () =>
    `${sombra(360, 560, 260)}<path d="M96 300Q360 210 624 300l-20 90H116Z" fill="#e9b35f"/><path d="M96 300Q360 210 624 300q6 34-20 42Q360 262 116 342q-26-8-20-42Z" fill="#f6cd86"/><path d="M92 352Q360 268 628 352" fill="none" stroke="#a8321f" stroke-width="86" stroke-linecap="round"/><path d="M96 338Q360 256 624 338" fill="none" stroke="#d2553a" stroke-width="48" stroke-linecap="round"/><path d="M112 340q30-46 58-14t58-22 60-18 60-10 60 10 60 18 58 22 58 14" fill="none" stroke="${AMARILLO}" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>${bandeja(360, 392, 580, 156, rayado(360, 392, 580, 156, VERDE, 10))}`,
  nachos: () => {
    const r = azar(23);
    const t = Array.from({ length: 34 }, () => [120 + r() * 480, r()])
      .map(([x, v]) => [
        x,
        400 - v * 210 * Math.sqrt(Math.max(0.08, 1 - ((x - 360) / 280) ** 2)),
        62 + r() * 22,
        r() * 360
      ])
      .sort((a, b) => a[1] - b[1]);
    return `${sombra(360, 566, 260)}${t.map(([x, y, s, g]) => `<g transform="translate(${x} ${y}) rotate(${g})"><path d="M0-${s}L${s * 0.92} ${s * 0.6}Q0 ${s * 0.78}-${s * 0.92} ${s * 0.6}Z" fill="#c9821c" stroke="#c9821c" stroke-width="12" stroke-linejoin="round"/><path d="M0-${s * 0.94}L${s * 0.86} ${s * 0.5}Q0 ${s * 0.66}-${s * 0.86} ${s * 0.5}Z" fill="#f2b23c" stroke="#f2b23c" stroke-width="8" stroke-linejoin="round"/><circle cx="${s * 0.16}" cy="${s * 0.16}" r="6" fill="#c9821c"/><circle cx="-${s * 0.24}" cy="${s * 0.3}" r="5" fill="#c9821c"/></g>`).join('')}${bandeja(360, 400, 600, 156, rayado(360, 400, 600, 156, VERDE, 10))}<g transform="translate(232 392)"><path d="M-92-30H92L72 66Q0 80-72 66Z" fill="${ROJO}"/><path d="M34-30h58L72 66 24 72Z" fill="#a8241f"/><ellipse cy="-30" rx="98" ry="27" fill="#fffdf6"/><ellipse cy="-29" rx="82" ry="19" fill="#ffc51f"/></g>`;
  },
  'barra-chocolate': () => sombra(360, 520, 230) + chocolate(330, 370, 1.12),
  gomitas: () => sombra(360, 585, 250) + gomitas(360, 330, 1.12),
  'combo-clasico': () =>
    bebida(520, 226, 200, 400, VERDE, VERDE_OSCURO) +
    logo(512, 430, 1.15) +
    balde(262, 306, 290, 322, VERDE, 'clasicas', 7) +
    chocolate(470, 606, 0.52),
  'combo-familiar': () =>
    bebida(120, 262, 168, 352, VERDE, VERDE_OSCURO) +
    logo(114, 440, 0.95) +
    bebida(600, 262, 168, 352, VERDE, VERDE_OSCURO) +
    logo(594, 440, 0.95) +
    balde(360, 250, 330, 382, VERDE, 'clasicas', 31) +
    gomitas(562, 590, 0.42) +
    chocolate(158, 622, 0.46)
};

const rayos = (color, x = 360, y = 420) =>
  Array.from({ length: 18 }, (_, i) => {
    const p = (a) => `${x + 900 * Math.cos(a)} ${y + 900 * Math.sin(a)}`;
    const a = (i * 20 * Math.PI) / 180;
    return `<path d="M${x} ${y}L${p(a)}L${p(a + 0.174)}Z" fill="${color}"/>`;
  }).join('');
const cartel = (fondo, rayo, dentro) => `<rect width="720" height="720" fill="${fondo}"/>${rayos(rayo)}${dentro}`;
const escala = (s, x, y, dentro) => `<g transform="translate(${x} ${y}) scale(${s})">${dentro}</g>`;

const recompensas = {
  combopalomitas: () => cartel(ROJO, '#e04a3f', escala(0.9, 34, 48, productos['combo-clasico']())),
  combodulces: () =>
    cartel(
      '#35b8b0',
      '#4cc6be',
      escala(0.74, 100, -36, productos['barra-chocolate']()) + escala(0.82, 66, 194, productos.gomitas())
    ),
  vip: () =>
    cartel(
      VERDE,
      '#0f6746',
      `${sombra(360, 640, 230)}<g><path d="M206 210q0-80 80-80h148q80 0 80 80v250H206Z" fill="#a8241f"/><path d="M236 218q0-58 58-58h132q58 0 58 58v220H236Z" fill="${ROJO}"/><path d="M360 160v278" stroke="#a8241f" stroke-width="8"/><path d="M186 430h348v120H186Z" fill="#a8241f"/><path d="M212 416h296q26 0 26 26v44H186v-44q0-26 26-26Z" fill="#e8564c"/><path d="M130 366q0-34 36-34t36 34v236h-72ZM518 366q0-34 36-34t36 34v236h-72Z" fill="${TINTA}"/><path d="M130 372q0-40 36-40t36 40ZM518 372q0-40 36-40t36 40Z" fill="#2b4a3c"/><path d="M196 550h328v52H196Z" fill="${TINTA}"/></g>
<path d="M360 40l19 40 44 6-32 30 8 44-39-21-39 21 8-44-32-30 44-6Z" fill="${AMARILLO}"/>${logo(360, 300, 1.5)}`
    )
};

await render(
  [
    ...Object.entries(productos).map(([nombre, dibujo]) => ({ archivo: `bar/${nombre}.png`, svg: dibujo() })),
    ...Object.entries(recompensas).map(([nombre, dibujo]) => ({ archivo: `recompensas/${nombre}.png`, svg: dibujo() }))
  ],
  { ancho: 720, alto: 720, salida: process.argv[2] }
);

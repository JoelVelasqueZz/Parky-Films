// Saca de una API en marcha los datos de la versión de demostración y las compras con que se comprueban sus cuentas.
//
//   node mobile/core/demo/exportar.mjs http://localhost:3100/api
//
// Crea una cuenta y hace compras de prueba: úsalo solo contra una base temporal con la cartelera de ejemplo
// (db/setup.js y db/actualizar-catalogo.js).
import { writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const API = process.argv[2];
if (!API) throw new Error('Falta la dirección de la API');
let token;

const pedir = async (ruta, cuerpo, metodo = cuerpo ? 'POST' : 'GET') => {
  const respuesta = await fetch(API + ruta, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: cuerpo && JSON.stringify(cuerpo)
  });
  const json = await respuesta.json();
  if (!respuesta.ok) throw new Error(`${metodo} ${ruta}: ${respuesta.status} ${json.error}`);
  return json.data;
};
const solo = (objeto, ...claves) => Object.fromEntries(claves.filter((k) => objeto[k] != null).map((k) => [k, objeto[k]]));
const diaSemana = (fecha) => new Date(`${fecha}T00:00:00Z`).getUTCDay() || 7;
const guardar = (ruta, datos) => writeFileSync(new URL(ruta, import.meta.url), JSON.stringify(datos, null, 1) + '\n');

// ---------- cartelera ----------
const todas = await pedir('/functions/');
// Una semana completa desde mañana: la demo la repite según el día de la semana
const semana = [...new Set(todas.map((f) => f.fecha))].sort().slice(1, 8);
const dias = (id) => new Set(todas.filter((f) => f.peliculaId === id && semana.includes(f.fecha)).map((f) => f.fecha)).size;
// Lo que se estrena a mitad de la semana se queda en los próximos estrenos
const peliculas = (await pedir('/movies/')).filter((p) => dias(p.id) === semana.length);
const enCartelera = new Set(peliculas.map((p) => p.id));
const funciones = todas.filter((f) => semana.includes(f.fecha) && enCartelera.has(f.peliculaId));

const salas = [];
for (const nombre of [...new Set(funciones.map((f) => f.sala))].sort()) {
  const funcion = funciones.find((f) => f.sala === nombre);
  const asientos = await pedir(`/functions/${funcion.id}/seats`);
  const filas = [...new Set(asientos.map((a) => a.fila))].sort();
  salas.push({ nombre, filas: filas.length, porFila: Math.max(...asientos.map((a) => a.numero)), filasVip: new Set(asientos.filter((a) => a.esVip).map((a) => a.fila)).size });
}

// ---------- cuenta de prueba ----------
const correo = `exportar-${Date.now()}@example.com`;
const clave = randomUUID();
token = (await pedir('/auth/register', { nombre: 'Prueba', email: correo, password: clave, confirmarPassword: clave, aceptaTerminos: true, mayorDe15: true, recordar: false })).token;

// ---------- reseñas ----------
const NOMBRES = ['Camila R.', 'Andrés V.', 'Lucía M.', 'Mateo P.', 'Daniela C.', 'Sebastián L.', 'Valeria G.', 'Joaquín T.', 'Paula S.', 'Nicolás A.'];
let turno = 0;
const autor = () => ({ usuarioId: 100 + (turno % NOMBRES.length), usuarioNombre: NOMBRES[turno++ % NOMBRES.length] });
const resenas = [];
for (const { id } of peliculas) {
  const { comentarios } = await pedir(`/comments/movie/${id}/with-reactions?page=1&limit=50`);
  for (const c of comentarios) {
    const respuestas = c.totalReplies ? await pedir(`/comments/${c.id}/replies?page=1&limit=50`) : [];
    resenas.push({
      id: c.id, ...autor(), peliculaId: id, titulo: c.titulo, contenido: c.contenido, puntuacion: c.puntuacion,
      diasAtras: 2 + ((c.id * 7) % 23), totalLikes: (c.id * 5) % 14, totalDislikes: c.id % 3 ? 0 : 1,
      respuestas: respuestas.map((r) => ({ id: r.id, ...autor(), contenido: r.contenido }))
    });
  }
}

const productos = await pedir('/bar/');
guardar('src/main/assets/demo.json', {
  peliculas: peliculas.map((p) => solo(p, 'id', 'titulo', 'sinopsis', 'poster', 'genero', 'duracionMinutos', 'clasificacion', 'rating', 'director', 'trailer')),
  estrenos: (await pedir('/coming-soon/')).filter((e) => !enCartelera.has(e.peliculaId))
    .map((e) => solo(e, 'id', 'titulo', 'sinopsis', 'poster', 'genero', 'duracionMinutos', 'clasificacion', 'director', 'trailer', 'actores', 'fechaEstreno')),
  funciones: funciones.map((f) => ({ dia: diaSemana(f.fecha), ...solo(f, 'peliculaId', 'hora', 'horaFin', 'sala', 'precio', 'formato', 'idioma') })),
  salas,
  productos: productos.map((p) => ({
    ...solo(p, 'id', 'nombre', 'descripcion', 'precio', 'categoria', 'imagen', 'esCombo', 'descuento'),
    tamanos: p.tamanos.map((t) => solo(t, 'id', 'nombre', 'precio')), extras: p.extras.map((t) => solo(t, 'id', 'nombre', 'precio')),
    comboItems: p.comboItems.map((i) => solo(i, 'itemNombre'))
  })),
  promociones: (await pedir('/promotions/')).map((p) => solo(p, 'clave', 'tipo', 'nombre', 'resumen', 'descripcion', 'dias', 'productoId')),
  tarifas: await pedir('/config/tarifas'),
  catalogo: await pedir('/functions/catalog'),
  tarjetas: (await pedir('/checkout/options')).tarjetas,
  recompensas: (await pedir('/rewards/')).map((r) => solo(r, 'id', 'nombre', 'descripcion', 'puntosRequeridos', 'imagenUrl', 'stock', 'validezDias', 'limitePorUsuario')),
  niveles: (await pedir('/account/level')).niveles,
  legal: await pedir('/legal/'),
  resenas
});

// ---------- compras con las que se comparan las cuentas ----------
const producto = (nombre, cantidad, tamano, extras = 0) => {
  const p = productos.find((x) => x.nombre === nombre);
  return { productoId: p.id, cantidad, tamanoId: p.tamanos[tamano]?.id ?? null, extrasIds: p.extras.slice(0, extras).map((e) => e.id), notas: '' };
};
const CARRITOS = [
  [],
  [producto('Combo para dos', 1)],
  [producto('Combo para dos', 2), producto('Combo clásico', 1)],
  [producto('Canguil clásico', 3, 1, 2)],
  [producto('Canguil clásico', 1, 3), producto('Canguil con queso', 2, 0, 1), producto('Cola', 2, 2)],
  [producto('Combo familiar', 1), producto('Nachos con queso', 1, undefined, 3)],
  [producto('Agua', 1), producto('Combo familiar', 2), producto('Combo para dos', 1)]
];
const TIPOS = ['adulto', 'nino', 'tercera_edad', 'discapacidad'];

const reservar = async (funcion, cuantos, desde) => {
  const libres = (await pedir(`/functions/${funcion.id}/seats`)).filter((a) => !a.estaOcupado && !a.estaReservado && !a.estaDeshabilitado);
  const vip = libres.filter((a) => a.esVip), normales = libres.filter((a) => !a.esVip);
  const soloAdultos = ['15+', '18+'].includes(funcion.clasificacion);
  const asientos = Array.from({ length: cuantos }, (_, i) => {
    const tipo = TIPOS[(desde + i) % TIPOS.length];
    return { ...((desde + i) % 3 === 2 ? vip : normales).shift(), tipoEntrada: soloAdultos && tipo === 'nino' ? 'adulto' : tipo };
  });
  const reserva = await pedir('/holds/', { funcionId: funcion.id, asientos: asientos.map((a) => ({ asientoId: a.id, tipoEntrada: a.tipoEntrada })) });
  return { reserva, asientos: asientos.map((a) => ({ vip: a.esVip, tipo: a.tipoEntrada })) };
};
const resultado = (q) => ({
  entradas: q.entradas.map((e) => solo(e, 'precio', 'precioNormal')).sort((a, b) => a.precioNormal - b.precioNormal || a.precio - b.precio),
  productos: q.productos.map((p) => solo(p, 'subtotal', 'subtotalNormal')),
  promociones: q.promociones.map((p) => solo(p, 'nombre', 'ahorro')),
  ...solo(q, 'subtotal', 'cargoServicio', 'impuestos', 'totalSinDescuento', 'total', 'pideFacturacion'),
  maximo: q.puntos.maximo, porGanar: q.puntos.porGanar
});

const cuentas = [];
let n = 0;
const probadas = new Set();
for (const f of todas.filter((x) => x.asientosDisponibles > 25 && x.fecha > semana[0])) {
  const caso = `${diaSemana(f.fecha)} ${f.formato} ${f.hora < '14:00'} ${f.precio}`;
  if (probadas.has(caso)) continue;
  probadas.add(caso);
  const { reserva, asientos } = await reservar(f, 1 + (n % 5), n);
  const productosCaso = CARRITOS[n % CARRITOS.length], puntos = n % 4 === 3 ? 37 : 0;
  const q = await pedir('/checkout/quote', { reservaId: reserva.id, productos: productosCaso, puntos });
  cuentas.push({ funcion: solo(f, 'fecha', 'hora', 'formato', 'precio'), asientos, productos: productosCaso, puntos, disponibles: q.puntos.disponibles, esperado: resultado(q) });
  n++;
}
for (const [i, retiro] of semana.entries()) {
  const productosCaso = CARRITOS[1 + (i % (CARRITOS.length - 1))];
  const q = await pedir('/checkout/quote', { productos: productosCaso, puntos: 0, retiro });
  cuentas.push({ retiro, asientos: [], productos: productosCaso, puntos: 0, disponibles: q.puntos.disponibles, esperado: resultado(q) });
}

// ---------- pagar, gastar los puntos ganados y cancelar ----------
const cliente = { nombre: 'Prueba', email: correo };
const comprar = async (productosCompra, usar) => {
  const compra = { productos: productosCompra, retiro: semana[1] };
  const puntos = usar === 'todos' ? (await pedir('/checkout/quote', { ...compra, puntos: 0 })).puntos.maximo : usar;
  const q = await pedir('/checkout/quote', { ...compra, puntos });
  const pago = await pedir('/checkout/payments', { clave: randomUUID(), metodo: q.total > 0 ? 'tarjeta' : 'puntos', ...(q.total > 0 && { tarjeta: 'aprobada' }), totalEsperado: q.total, cliente, ...compra, puntos });
  return { id: pago.ordenId, productos: productosCompra, puntos, total: q.total, ganados: pago.puntosGanados };
};
const saldo = async () => (await pedir('/points/')).puntosActuales;
const pasos = [];
const inicial = await saldo();
for (const [productosCompra, usar] of [[CARRITOS[2], 0], [CARRITOS[4], 'todos'], [[producto('Agua', 1)], 0]]) {
  const compra = await comprar(productosCompra, usar);
  pasos.push({ ...compra, saldo: await saldo() });
}
const cancelaciones = [];
for (const [i, { id }] of pasos.entries()) {
  const p = await pedir(`/orders/${id}/cancellation`);
  await pedir(`/orders/${id}/cancel`, { reembolsoEsperado: p.reembolso });
  cancelaciones.push({ compra: i, ...solo(p, 'reembolso', 'puntosDevueltos', 'puntosRetirados', 'puntosFaltantes', 'valorFaltantes'), saldo: await saldo() });
}
guardar('src/test/resources/compras.json', { cuentas, recorrido: { inicial, retiro: semana[1], compras: pasos.map(({ id, ...p }) => p), cancelaciones } });
console.log({ peliculas: peliculas.length, funciones: funciones.length, resenas: resenas.length, cuentas: cuentas.length, recorrido: cancelaciones });

/**
 * Qué descuenta cada promoción. Son cuentas sin base de datos, siempre en centavos.
 * Cada entrada y cada unidad del bar lleva un solo descuento: el que la deja más barata. Una tarifa reducida
 * se compara con la promoción y nunca se pierde por ella
 */
const MATINEE_ENDS = '14:00';
const MATINEE_PERCENT = 20;
const FAMILY_SIZE = 4;
const DUO_PERCENT = 25;
const COMBO_PERCENT = 10;
const POPCORN = ['canguil', 'palomitas'];
const [WEDNESDAY, FRIDAY, SUNDAY] = [3, 5, 7];
const DAYS = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/** 1 lunes … 7 domingo */
const weekdayOf = (date) => new Date(`${date}T00:00:00Z`).getUTCDay() || 7;

/** Si todavía sirve hoy: es uno de sus días y no ha pasado su hora */
const worksNow = ({ dias, hasta }, now) =>
  (!dias || dias.includes(now.getDay() || 7)) && (!hasta || now.toTimeString().slice(0, 5) < hasta);

const percentOff = (cents, percent) => Math.round((cents * (100 - percent)) / 100);
const sum = (list, value) => list.reduce((total, item) => total + value(item), 0);

const cheapDayPercent = (settings) => Math.min(100, settings.diaBaratoDescuento);

/** Para mostrarlas. `dias` es en cuáles sirve, o null si es cualquiera; `hasta`, su última hora; `resumen`, lo que se ahorra */
const PROMOTIONS = {
  martes_cine: {
    tipo: 'entradas',
    describe: (settings) => ({
      nombre: `${DAYS[settings.diaBarato] ?? ''} de cine`.trim(),
      resumen: `${cheapDayPercent(settings)} % menos`,
      descripcion: 'En todas las entradas 2D.',
      dias: [settings.diaBarato]
    }),
    exists: (settings) => settings.diaBarato >= 1 && settings.diaBarato <= 7 && settings.diaBaratoDescuento > 0
  },
  matine: {
    tipo: 'entradas',
    describe: () => ({
      nombre: 'Matiné',
      resumen: `${MATINEE_PERCENT} % menos`,
      descripcion: `En las funciones de lunes a viernes antes de las ${MATINEE_ENDS}.`,
      dias: [1, 2, 3, 4, 5],
      hasta: MATINEE_ENDS
    })
  },
  domingo_familia: {
    tipo: 'entradas',
    describe: () => ({
      nombre: 'Domingo en familia',
      resumen: '4 × 3',
      descripcion: 'De cada 4 entradas para el domingo, la más barata es gratis.',
      dias: [SUNDAY]
    })
  },
  noche_dos: {
    tipo: 'bar',
    describe: () => ({
      nombre: 'Noche para dos',
      resumen: `${DUO_PERCENT} % menos`,
      descripcion: 'En un combo para dos por cada 2 entradas de la misma compra.',
      dias: null
    })
  },
  miercoles_canguil: {
    tipo: 'bar',
    describe: () => ({
      nombre: 'Miércoles de canguil',
      resumen: '2.º a mitad de precio',
      descripcion: 'El segundo canguil cuesta la mitad si lo retiras un miércoles.',
      dias: [WEDNESDAY]
    })
  },
  combo_entrada: {
    tipo: 'bar',
    describe: () => ({
      nombre: 'Combo con tu entrada',
      resumen: `${COMBO_PERCENT} % menos`,
      descripcion: 'En los demás combos, si compras también entradas.',
      dias: null
    })
  }
};
const KEYS = Object.keys(PROMOTIONS);

const nameOf = (key, settings) => PROMOTIONS[key].describe(settings).nombre;

/** Cuándo le toca a una función y cuánto costaría cada entrada con ella */
const TICKET_OFFERS = {
  martes_cine: {
    applies: ({ formato }, weekday, settings) =>
      PROMOTIONS.martes_cine.exists(settings) && weekday === settings.diaBarato && formato === '2D',
    prices: (tickets, settings) => tickets.map(({ full }) => percentOff(full, cheapDayPercent(settings)))
  },
  matine: {
    applies: ({ hora }, weekday) => weekday <= FRIDAY && hora < MATINEE_ENDS,
    prices: (tickets) => tickets.map(({ full }) => percentOff(full, MATINEE_PERCENT))
  },
  domingo_familia: {
    applies: (showtime, weekday) => weekday === SUNDAY,
    // Las demás conservan su tarifa
    prices: (tickets) => {
      const byFare = [...tickets.keys()].sort((a, b) => tickets[a].fare - tickets[b].fare);
      const free = new Set(byFare.slice(0, Math.floor(tickets.length / FAMILY_SIZE)));
      return tickets.map(({ fare }, i) => (free.has(i) ? 0 : fare));
    }
  }
};

/** Las promociones de entradas que le tocan a una función: { fecha, hora, formato } */
const offersFor = (showtime, active, settings) => {
  const weekday = weekdayOf(showtime.fecha);
  return Object.keys(TICKET_OFFERS).filter((key) => active.has(key) && TICKET_OFFERS[key].applies(showtime, weekday, settings));
};

/**
 * `tickets`: { full: el asiento sin rebajas, fare: con su tarifa }. Elige una promoción para la compra, la que más
 * ahorra, y devuelve por entrada { price, promotion }
 */
const priceTickets = (showtime, tickets, active, settings) => {
  let best = { promotion: null, prices: tickets.map(({ fare }) => fare) };
  for (const key of offersFor(showtime, active, settings)) {
    const prices = TICKET_OFFERS[key].prices(tickets, settings).map((offer, i) => Math.min(offer, tickets[i].fare));
    if (sum(prices, Number) < sum(best.prices, Number)) best = { promotion: key, prices };
  }
  return best.prices.map((price, i) => ({ price, promotion: price < tickets[i].fare ? best.promotion : null }));
};

/**
 * `lines`: { productId, combo, category, quantity, full: precio de lista, price: con su propio descuento }, sin extras.
 * Devuelve por línea cuánto se ahorra con cada promoción: [{ promotion, saving }]
 */
const priceBar = (lines, { tickets, day, active }) => {
  const savings = lines.map(() => new Map());
  const save = (line, promotion, offer) => {
    const saving = lines[line].price - offer;
    if (saving > 0) savings[line].set(promotion, (savings[line].get(promotion) ?? 0) + saving);
  };
  // Los más caros primero: es lo que más le conviene a quien compra
  const unitsOf = (matches) =>
    lines
      .flatMap((line, i) => (matches(line) ? Array.from({ length: line.quantity }, () => i) : []))
      .sort((a, b) => lines[b].price - lines[a].price);

  let duos = active.has('noche_dos') ? Math.floor(tickets / 2) : 0;
  for (const i of unitsOf((line) => line.combo)) {
    const { full, productId } = lines[i];
    if (duos > 0 && productId === active.get('noche_dos')) {
      duos -= 1;
      save(i, 'noche_dos', percentOff(full, DUO_PERCENT));
    } else if (tickets > 0 && active.has('combo_entrada')) save(i, 'combo_entrada', percentOff(full, COMBO_PERCENT));
  }

  if (active.has('miercoles_canguil') && weekdayOf(day) === WEDNESDAY) {
    unitsOf((line) => !line.combo && POPCORN.includes(line.category?.toLowerCase())).forEach((i, position) => {
      if (position % 2 === 1) save(i, 'miercoles_canguil', percentOff(lines[i].full, 50));
    });
  }
  return savings.map((map) => [...map].map(([promotion, saving]) => ({ promotion, saving })));
};

module.exports = { PROMOTIONS, KEYS, nameOf, weekdayOf, worksNow, cheapDayPercent, offersFor, priceTickets, priceBar };

/** Comprobaciones de la tarjeta. Solo en el navegador: el número nunca se envía */
export interface Card {
  number: string;
  month: string;
  year: string;
  cvv: string;
}

export interface Check {
  valid: boolean;
  message: string;
}

export const EMPTY_CARD: Card = { number: '', month: '', year: '', cvv: '' };

const AMEX = 'American Express';
const BRANDS = [
  { name: 'Visa', pattern: /^4/, digits: 16 },
  { name: 'MasterCard', pattern: /^(5[1-5]|2[2-7])/, digits: 16 },
  { name: AMEX, pattern: /^3[47]/, digits: 15 }
];

export const cvvLength = (brand: string): number => (brand === AMEX ? 4 : 3);

/** Agrupa las cifras de cuatro en cuatro */
export const groupDigits = (value: string): string =>
  value
    .replace(/\s/g, '')
    .replace(/(.{4})/g, '$1 ')
    .trim();

export function checkNumber(value: string): Check & { brand: string } {
  const number = value.replace(/[\s-]/g, '');
  const invalid = (message: string, brand = '') => ({ valid: false, brand, message });

  if (!number) return invalid('Ingresa el número de tarjeta');
  if (!/^\d+$/.test(number)) return invalid('Solo se permiten números');

  const brand = BRANDS.find(({ pattern }) => pattern.test(number));
  if (!brand) return invalid('Tipo de tarjeta no soportado');
  if (number.length !== brand.digits) return invalid(`${brand.name} debe tener ${brand.digits} dígitos`, brand.name);
  if (!passesLuhn(number)) return invalid('Número de tarjeta inválido', brand.name);

  return { valid: true, brand: brand.name, message: `Tarjeta ${brand.name} válida` };
}

export function checkExpiry(month: string, year: string, today = new Date()): Check {
  if (!month || !year) return { valid: false, message: 'Selecciona mes y año' };

  const [m, y] = [Number(month), Number(year)];
  const thisYear = today.getFullYear();
  if (y < thisYear || (y === thisYear && m < today.getMonth() + 1)) {
    return { valid: false, message: 'La tarjeta ha expirado' };
  }
  if (y > thisYear + 10) return { valid: false, message: 'Fecha muy lejana en el futuro' };

  return { valid: true, message: 'Fecha de expiración válida' };
}

export function checkCvv(cvv: string, brand: string): Check {
  if (!cvv) return { valid: false, message: 'Ingresa el código CVV' };
  if (!/^\d+$/.test(cvv)) return { valid: false, message: 'CVV solo debe contener números' };

  const length = cvvLength(brand);
  if (cvv.length !== length) return { valid: false, message: `CVV debe tener ${length} dígitos` };

  return { valid: true, message: `CVV válido (${length} dígitos)` };
}

export function checkCard(card: Card) {
  const number = checkNumber(card.number);
  const expiry = checkExpiry(card.month, card.year);
  const cvv = checkCvv(card.cvv, number.brand);
  return { number, expiry, cvv, valid: number.valid && expiry.valid && cvv.valid };
}

function passesLuhn(number: string): boolean {
  const sum = [...number].reverse().reduce((sum, char, index) => {
    const digit = Number(char) * (index % 2 ? 2 : 1);
    return sum + (digit > 9 ? digit - 9 : digit);
  }, 0);
  return sum % 10 === 0;
}

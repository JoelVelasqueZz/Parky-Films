/** Documentos de identidad de Ecuador y pasaportes. La cédula lleva un dígito de control que se puede comprobar */
const DOCUMENT_TYPES = ['cedula', 'pasaporte', 'ruc'];

// 01 a 24 son las provincias; 30, los ecuatorianos registrados fuera
const isProvince = (digits) => (Number(digits) >= 1 && Number(digits) <= 24) || digits === '30';

const isCedula = (value) => {
  if (!/^\d{10}$/.test(value) || !isProvince(value.slice(0, 2)) || Number(value[2]) > 5) return false;
  const sum = [...value.slice(0, 9)].reduce((total, digit, i) => {
    const product = Number(digit) * (i % 2 === 0 ? 2 : 1);
    return total + (product > 9 ? product - 9 : product);
  }, 0);
  return (10 - (sum % 10)) % 10 === Number(value[9]);
};

/** La cédula más el establecimiento; las sociedades (9) y entidades públicas (6) solo se revisan por su forma */
const isRuc = (value) => {
  if (!/^\d{13}$/.test(value) || !isProvince(value.slice(0, 2)) || value.endsWith('000')) return false;
  return ['6', '9'].includes(value[2]) || isCedula(value.slice(0, 10));
};

const CHECKS = { cedula: isCedula, ruc: isRuc, pasaporte: (value) => /^[A-Za-z0-9]{5,20}$/.test(value) };

const isDocument = (type, value) => typeof value === 'string' && Object.hasOwn(CHECKS, type) && CHECKS[type](value);

module.exports = { DOCUMENT_TYPES, isDocument };

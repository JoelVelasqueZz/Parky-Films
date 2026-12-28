import { checkCard, checkCvv, checkExpiry, checkNumber, groupDigits } from './card-validation';

describe('card-validation', () => {
  it('reconoce la marca y aplica la suma de control', () => {
    expect(checkNumber('4111 1111 1111 1111')).toEqual({ valid: true, brand: 'Visa', message: 'Tarjeta Visa válida' });
    expect(checkNumber('4111 1111 1111 1112').valid).toBe(false);
    expect(checkNumber('5500 0000 0000 0004').brand).toBe('MasterCard');
    expect(checkNumber('3400 000000 00009').brand).toBe('American Express');
    expect(checkNumber('6011 0000 0000 0004').message).toBe('Tipo de tarjeta no soportado');
  });

  it('rechaza una fecha pasada o a más de diez años', () => {
    const today = new Date(2027, 4, 15);
    expect(checkExpiry('04', '2027', today).valid).toBe(false);
    expect(checkExpiry('05', '2027', today).valid).toBe(true);
    expect(checkExpiry('05', '2038', today).valid).toBe(false);
  });

  it('pide cuatro cifras de CVV a American Express y tres a las demás', () => {
    expect(checkCvv('123', 'Visa').valid).toBe(true);
    expect(checkCvv('123', 'American Express').valid).toBe(false);
    expect(checkCvv('1234', 'American Express').valid).toBe(true);
  });

  it('agrupa las cifras y exige los tres datos', () => {
    expect(groupDigits('41111111 11')).toBe('4111 1111 11');
    expect(checkCard({ number: '4111111111111111', month: '12', year: '', cvv: '123' }).valid).toBe(false);
  });
});

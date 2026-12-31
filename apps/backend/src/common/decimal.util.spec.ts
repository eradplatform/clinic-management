import { addDec, dec, divDec, mulDec, roundMoney, subDec } from './decimal.util';

describe('Decimal Financial Arithmetic', () => {
  it('avoids IEEE-754 floating-point drift on classic 0.1 + 0.2 and tax calculations', () => {
    expect(addDec('0.1', '0.2').toFixed(2)).toBe('0.30');
    expect(subDec('100.00', '99.90').toFixed(2)).toBe('0.10');

    // 3 * 19.99 = 59.97, 15% VAT = 8.9955 -> 9.00 (HALF_UP)
    const gross = mulDec('3', '19.99');
    expect(gross.toFixed(2)).toBe('59.97');
    const tax = roundMoney(mulDec(gross, divDec('15', '100')), 2);
    expect(tax.toFixed(2)).toBe('9.00');
    expect(addDec(gross, tax).toFixed(2)).toBe('68.97');
  });

  it('handles null/undefined safely as zero', () => {
    expect(dec(null).toFixed(2)).toBe('0.00');
    expect(dec(undefined).toFixed(2)).toBe('0.00');
    expect(divDec('10', '0').toFixed(2)).toBe('0.00');
  });
});

import { formatMoney } from '@presentation/format-money';

const normalize = (text: string) => text.replace(/\s/g, ' ');

describe('formatMoney', () => {
  it('formats whole pesos as COP with es-CO separators', () => {
    expect(normalize(formatMoney({ amount: 150_000, currency: 'COP' }))).toBe('$ 150.000');
  });

  it('matches Intl.NumberFormat for 89900 without dividing by 100', () => {
    const expected = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' }).format(
      89900,
    );
    expect(formatMoney({ amount: 89900, currency: 'COP' })).toBe(expected);
    expect(normalize(formatMoney({ amount: 89900, currency: 'COP' }))).toBe('$ 89.900');
  });

  it('handles zero and millions', () => {
    expect(normalize(formatMoney({ amount: 0, currency: 'COP' }))).toBe('$ 0');
    expect(normalize(formatMoney({ amount: 1_234_567, currency: 'COP' }))).toBe('$ 1.234.567');
  });

  it('reuses the formatter for the same currency', () => {
    const spy = jest.spyOn(Intl, 'NumberFormat');
    formatMoney({ amount: 100, currency: 'USD' });
    formatMoney({ amount: 200, currency: 'USD' });
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});

import { formatMoney } from '@presentation/format-money';

const normalize = (text: string) => text.replace(/\s/g, ' ');

describe('formatMoney', () => {
  it('formats cents as COP with es-CO separators', () => {
    expect(normalize(formatMoney({ amountInCents: 15_000_000, currency: 'COP' }))).toBe(
      '$ 150.000',
    );
  });

  it('handles zero and millions', () => {
    expect(normalize(formatMoney({ amountInCents: 0, currency: 'COP' }))).toBe('$ 0');
    expect(normalize(formatMoney({ amountInCents: 1_234_567_00, currency: 'COP' }))).toBe(
      '$ 1.234.567',
    );
  });

  it('reuses the formatter for the same currency', () => {
    const spy = jest.spyOn(Intl, 'NumberFormat');
    formatMoney({ amountInCents: 100, currency: 'USD' });
    formatMoney({ amountInCents: 200, currency: 'USD' });
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});

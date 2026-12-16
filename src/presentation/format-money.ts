export type MoneyLike = { amount: number; currency: string };

const formatters = new Map<string, Intl.NumberFormat>();

function formatterFor(currency: string): Intl.NumberFormat {
  let formatter = formatters.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat('es-CO', { style: 'currency', currency });
    formatters.set(currency, formatter);
  }
  return formatter;
}

/** Formats an amount in whole pesos as a localized currency string, e.g. "$ 150.000". */
export function formatMoney({ amount, currency }: MoneyLike): string {
  return formatterFor(currency).format(amount);
}

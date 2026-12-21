export const EXCHANGE_RATE_API_URL = 'https://open.er-api.com/v6/latest/USD';
export const DEFAULT_CURRENCY = 'JMD';
export const DEFAULT_USD_TO_JMD_RATE = 158.0;

export const SUPPORTED_CURRENCY_CODES = [
  'USD',
  'JMD',
  'CAD',
  'GBP',
  'EUR',
  'CNY',
] as const;

export const DEFAULT_USD_RATES: Record<string, number> = {
  USD: 1.0,
  JMD: DEFAULT_USD_TO_JMD_RATE,
  CAD: 1.38,
  GBP: 0.79,
  EUR: 0.92,
  CNY: 7.24,
};

export function normalizeCurrencyCode(
  raw: unknown,
  fallback = DEFAULT_CURRENCY,
): string {
  const upper = String(raw ?? '').trim().toUpperCase();
  if (upper && upper in DEFAULT_USD_RATES) return upper;
  const fb = String(fallback || DEFAULT_CURRENCY).trim().toUpperCase();
  return fb in DEFAULT_USD_RATES ? fb : DEFAULT_CURRENCY;
}

export function convertCurrency(
  amount: number,
  fromCurrency: string = DEFAULT_CURRENCY,
  toCurrency: string = DEFAULT_CURRENCY,
  usdRates: Record<string, number> = DEFAULT_USD_RATES,
): number {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  const from = normalizeCurrencyCode(fromCurrency, DEFAULT_CURRENCY);
  const to = normalizeCurrencyCode(toCurrency, DEFAULT_CURRENCY);
  if (from === to) return safe;

  const rawFromRate = Number(usdRates?.[from]);
  const fromRate =
    Number.isFinite(rawFromRate) && rawFromRate > 0
      ? rawFromRate
      : DEFAULT_USD_RATES[from] || 1;
  const rawToRate = Number(usdRates?.[to]);
  const toRate =
    Number.isFinite(rawToRate) && rawToRate > 0
      ? rawToRate
      : DEFAULT_USD_RATES[to] || 1;

  return (safe / fromRate) * toRate;
}

import {
  DEFAULT_CURRENCY,
  DEFAULT_USD_RATES,
  EXCHANGE_RATE_API_URL,
  SUPPORTED_CURRENCY_CODES as SUPPORTED_CURRENCIES,
  convertCurrency,
  normalizeCurrencyCode,
} from '@bim/ledger-core';

const EXCHANGE_RATES_CACHE_KEY = 'bim_portal_usd_rates_v1';
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;

export {
  DEFAULT_CURRENCY,
  DEFAULT_USD_RATES,
  EXCHANGE_RATE_API_URL,
  SUPPORTED_CURRENCIES,
  convertCurrency,
  normalizeCurrencyCode,
};

export function getCachedUsdRates(): Record<string, number> | null {
  try {
    const raw = localStorage.getItem(EXCHANGE_RATES_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      rates?: Record<string, number>;
      fetchedAt?: number;
    };
    if (!parsed?.rates || typeof parsed.fetchedAt !== 'number') return null;
    if (Date.now() - parsed.fetchedAt >= CACHE_TTL_MS) return null;
    return { ...DEFAULT_USD_RATES, ...parsed.rates };
  } catch {
    return null;
  }
}

export async function fetchLiveUsdRates(): Promise<Record<string, number>> {
  const cached = getCachedUsdRates();
  if (cached) return cached;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    let res: Response;
    try {
      res = await fetch(EXCHANGE_RATE_API_URL, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { rates?: Record<string, unknown> };
    const apiRates = json?.rates || {};
    const nextRates: Record<string, number> = { ...DEFAULT_USD_RATES };

    for (const code of SUPPORTED_CURRENCIES) {
      const val = Number(apiRates[code]);
      if (Number.isFinite(val) && val > 0) {
        nextRates[code] = val;
      }
    }

    try {
      localStorage.setItem(
        EXCHANGE_RATES_CACHE_KEY,
        JSON.stringify({ rates: nextRates, fetchedAt: Date.now() }),
      );
    } catch {
      // Ignore storage errors
    }

    return nextRates;
  } catch {
    return { ...DEFAULT_USD_RATES };
  }
}

export function formatExchangeRatePill(
  targetCurrency: string,
  usdRates: Record<string, number> = DEFAULT_USD_RATES,
): string {
  const code = normalizeCurrencyCode(targetCurrency, 'JMD');
  if (code === 'USD') {
    const jmdRate = Number(usdRates.JMD) || DEFAULT_USD_RATES.JMD;
    return `1 USD = ${jmdRate.toFixed(2)} JMD`;
  }
  const targetRate = Number(usdRates[code]) || DEFAULT_USD_RATES[code] || 1;
  return `1 USD = ${targetRate.toFixed(2)} ${code}`;
}

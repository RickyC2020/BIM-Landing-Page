import { Environment, Paddle } from '@paddle/paddle-node-sdk';

export type CanonicalTier = 'starter' | 'pro' | 'wholesale';
export type BillingCycle = 'monthly' | 'yearly';

export const TIER_SPEC: Record<
  CanonicalTier,
  {
    monthlyScanLimit: number;
    maxTotalDevices: number;
    maxStaffCodes: number;
  }
> = {
  starter: {
    monthlyScanLimit: 15,
    maxTotalDevices: 1,
    maxStaffCodes: 0,
  },
  pro: {
    monthlyScanLimit: 250,
    maxTotalDevices: 3,
    maxStaffCodes: 2,
  },
  wholesale: {
    monthlyScanLimit: 1000,
    maxTotalDevices: 10,
    maxStaffCodes: 9,
  },
};

export function isPaddleProductionEnv(rawEnv?: string): boolean {
  const envRaw = String(
    rawEnv ?? process.env.PADDLE_ENV ?? process.env.VITE_PADDLE_ENV ?? 'sandbox',
  )
    .trim()
    .toLowerCase();
  return envRaw === 'production' || envRaw === 'live';
}

export function getPaddleApiBaseUrl(): string {
  return isPaddleProductionEnv()
    ? 'https://api.paddle.com'
    : 'https://sandbox-api.paddle.com';
}

export function getPaddleClient(): Paddle {
  const apiKey = process.env.PADDLE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('Missing PADDLE_API_KEY environment variable.');
  }
  const environment = isPaddleProductionEnv()
    ? Environment.production
    : Environment.sandbox;
  return new Paddle(apiKey, { environment });
}

export function normalizeCheckoutTier(raw: unknown): CanonicalTier {
  const val = String(raw || '').trim().toLowerCase();
  if (
    val === 'pro' ||
    val === 'shop_pro' ||
    val === 'shop-pro' ||
    val === 'shoppro' ||
    val === 'shop pro'
  ) {
    return 'pro';
  }
  if (
    val === 'wholesale' ||
    val === 'multi-store' ||
    val === 'multi_store' ||
    val === 'wholesale & multi-store' ||
    val === 'wholesale_multi_store' ||
    val === 'enterprise'
  ) {
    return 'wholesale';
  }
  return 'starter';
}

export function resolveTierFromPaddlePriceId(
  priceId: string | null | undefined,
): CanonicalTier | null {
  const clean = String(priceId || '').trim();
  if (!clean) return null;
  if (
    clean === process.env.PADDLE_PRICE_WHOLESALE?.trim() ||
    clean === process.env.PADDLE_PRICE_WHOLESALE_YEARLY?.trim()
  ) {
    return 'wholesale';
  }
  if (
    clean === process.env.PADDLE_PRICE_SHOP_PRO?.trim() ||
    clean === process.env.PADDLE_PRICE_SHOP_PRO_YEARLY?.trim()
  ) {
    return 'pro';
  }
  if (clean === process.env.PADDLE_PRICE_REAL_PLAN?.trim()) {
    return 'starter';
  }
  return null;
}

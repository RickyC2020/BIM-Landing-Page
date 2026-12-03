import { initializePaddle, type Paddle } from '@paddle/paddle-js';
import { auth } from '../firebase';

export type CheckoutTier = 'starter' | 'pro' | 'wholesale';
export type CheckoutBillingCycle = 'monthly' | 'yearly';

let paddlePromise: Promise<Paddle | undefined> | null = null;
let checkoutCompletedHandler: (() => void) | null = null;

function resolveClientPriceId(
  tier: CheckoutTier,
  billingCycle: CheckoutBillingCycle,
): string {
  if (tier === 'starter') {
    return String(import.meta.env.VITE_PADDLE_PRICE_REAL_PLAN || '').trim();
  }
  if (tier === 'pro') {
    if (
      billingCycle === 'yearly' &&
      import.meta.env.VITE_PADDLE_PRICE_SHOP_PRO_YEARLY
    ) {
      return String(import.meta.env.VITE_PADDLE_PRICE_SHOP_PRO_YEARLY).trim();
    }
    return String(import.meta.env.VITE_PADDLE_PRICE_SHOP_PRO || '').trim();
  }
  if (
    billingCycle === 'yearly' &&
    import.meta.env.VITE_PADDLE_PRICE_WHOLESALE_YEARLY
  ) {
    return String(import.meta.env.VITE_PADDLE_PRICE_WHOLESALE_YEARLY).trim();
  }
  return String(import.meta.env.VITE_PADDLE_PRICE_WHOLESALE || '').trim();
}

async function getPaddleInstance(): Promise<Paddle> {
  const token = String(import.meta.env.VITE_PADDLE_CLIENT_TOKEN || '').trim();
  if (!token) {
    throw new Error('Missing VITE_PADDLE_CLIENT_TOKEN environment variable.');
  }
  const envRaw = String(import.meta.env.VITE_PADDLE_ENV || 'sandbox')
    .trim()
    .toLowerCase();
  const environment = envRaw === 'production' ? 'production' : 'sandbox';

  if (!paddlePromise) {
    paddlePromise = initializePaddle({
      token,
      environment,
      eventCallback: (event) => {
        if (event.name === 'checkout.completed') {
          checkoutCompletedHandler?.();
        }
      },
    });
  }

  const paddle = await paddlePromise;
  if (!paddle) {
    paddlePromise = null;
    throw new Error('Failed to initialize Paddle Checkout.');
  }
  return paddle;
}

export async function startPaddleCheckout(
  tier: CheckoutTier,
  billingCycle: CheckoutBillingCycle = 'monthly',
  onCompleted?: () => void,
): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('AUTH_REQUIRED');
  }

  const priceId = resolveClientPriceId(tier, billingCycle);
  if (!priceId) {
    throw new Error(
      `Paddle price ID is not configured for tier "${tier}" (${billingCycle}).`,
    );
  }

  checkoutCompletedHandler = onCompleted || null;
  const paddle = await getPaddleInstance();
  const successUrl = `${window.location.origin}/?checkout=success`;

  paddle.Checkout.open({
    items: [{ priceId, quantity: 1 }],
    ...(user.email ? { customer: { email: user.email } } : {}),
    customData: {
      firebaseUid: user.uid,
      tier,
      billingCycle,
    },
    settings: {
      displayMode: 'overlay',
      allowLogout: false,
      successUrl,
    },
  });
}

export async function openPaddleBillingPortal(): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('AUTH_REQUIRED');
  }
  const idToken = await user.getIdToken();
  const res = await fetch('/api/paddle/create-portal-session', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
  });
  const data = (await res.json().catch(() => ({}))) as {
    url?: string;
    error?: string;
  };
  if (!res.ok || !data.url) {
    throw new Error(data.error || 'Failed to open Paddle Billing Portal.');
  }
  window.location.href = data.url;
}

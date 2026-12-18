import { initializePaddle, type Paddle } from '@paddle/paddle-js';
import { auth } from '../firebase';

export type CheckoutTier = 'starter' | 'pro' | 'wholesale';
export type CheckoutBillingCycle = 'monthly' | 'yearly';

export const PADDLE_CHECKOUT_COMPLETED_EVENT = 'bim:paddle-checkout-completed';

let paddlePromise: Promise<Paddle | undefined> | null = null;
const checkoutCompletedListeners = new Set<() => void>();

const PADDLE_MOBILE_BACKDROP_ID = 'paddle-mobile-backdrop';

function showPaddleMobileBackdrop(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.style.overflow = 'hidden';
  document.documentElement.style.backgroundColor = '#FFFFFF';
  document.body.style.overflow = 'hidden';

  if (!document.getElementById(PADDLE_MOBILE_BACKDROP_ID)) {
    const backdrop = document.createElement('div');
    backdrop.id = PADDLE_MOBILE_BACKDROP_ID;
    backdrop.style.position = 'fixed';
    backdrop.style.top = '-60px';
    backdrop.style.left = '0';
    backdrop.style.right = '0';
    backdrop.style.minHeight = 'calc(100vh + 160px)';
    backdrop.style.height = 'calc(100lvh + 160px)';
    backdrop.style.backgroundColor = '#FFFFFF';
    backdrop.style.zIndex = '9998';
    backdrop.style.pointerEvents = 'none';
    document.body.appendChild(backdrop);
  }
}

function hidePaddleMobileBackdrop(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.style.overflow = '';
  document.documentElement.style.backgroundColor = '';
  document.body.style.overflow = '';
  document.getElementById(PADDLE_MOBILE_BACKDROP_ID)?.remove();
}

export function subscribeToPaddleCheckoutCompleted(
  listener: () => void,
): () => void {
  checkoutCompletedListeners.add(listener);
  return () => {
    checkoutCompletedListeners.delete(listener);
  };
}

function notifyCheckoutCompleted(): void {
  checkoutCompletedListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignore individual listener errors
    }
  });
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(PADDLE_CHECKOUT_COMPLETED_EVENT));
    } catch {
      // Ignore CustomEvent errors
    }
  }
}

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
  const environment =
    envRaw === 'production' || envRaw === 'live' ? 'production' : 'sandbox';

  if (!paddlePromise) {
    paddlePromise = initializePaddle({
      token,
      environment,
      eventCallback: (event) => {
        if (event.name === 'checkout.loaded') {
          showPaddleMobileBackdrop();
        } else if (event.name === 'checkout.closed') {
          hidePaddleMobileBackdrop();
        } else if (event.name === 'checkout.completed') {
          hidePaddleMobileBackdrop();
          notifyCheckoutCompleted();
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

  let unsubOnce: (() => void) | null = null;
  if (onCompleted) {
    unsubOnce = subscribeToPaddleCheckoutCompleted(() => {
      unsubOnce?.();
      unsubOnce = null;
      onCompleted();
    });
  }

  try {
    showPaddleMobileBackdrop();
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
        variant: 'one-page',
        theme: 'light',
        allowLogout: false,
        successUrl,
      },
    });
  } catch (err) {
    hidePaddleMobileBackdrop();
    unsubOnce?.();
    throw err;
  }
}

export async function openPaddleBillingPortal(): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('AUTH_REQUIRED');
  }
  const idToken = await user.getIdToken();
  const res = await fetch('/api/paddle-portal', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
  });
  const rawText = await res.text().catch(() => '');
  let data: { url?: string; error?: string } = {};
  if (rawText) {
    try {
      data = JSON.parse(rawText) as { url?: string; error?: string };
    } catch {
      // Non-JSON error response (e.g. proxy or gateway error)
    }
  }
  if (!res.ok || !data.url) {
    const serverError =
      (typeof data.error === 'string' && data.error.trim()) ||
      (rawText.trim() && !rawText.trim().startsWith('<') ? rawText.trim() : '') ||
      `Portal request failed (HTTP ${res.status}).`;
    throw new Error(serverError);
  }
  window.location.href = data.url;
}

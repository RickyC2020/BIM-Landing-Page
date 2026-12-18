import type { IncomingMessage, ServerResponse } from 'node:http';
import { getAdminDb, verifyFirebaseBearerToken } from './_lib/firebaseAdmin.js';
import { getPaddleApiBaseUrl } from './_lib/paddleConfig.js';

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

function isAuthError(err: unknown): boolean {
  const code = String((err as { code?: unknown } | null)?.code ?? '');
  if (code.startsWith('auth/')) return true;
  const message =
    err instanceof Error && err.message ? err.message.toLowerCase() : '';
  return (
    message.includes('token') ||
    message.includes('authorization') ||
    message.includes('revoked') ||
    message.includes('expired')
  );
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    const decoded = await verifyFirebaseBearerToken(req);
    const firebaseUid = decoded.uid;

    const apiKey = process.env.PADDLE_API_KEY?.trim();
    if (!apiKey) {
      console.error('[Paddle Portal] Missing PADDLE_API_KEY environment variable.');
      return sendJson(res, 500, {
        error: 'Billing portal is temporarily unavailable.',
      });
    }

    const db = getAdminDb();
    const userSnap = await db.collection('users').doc(firebaseUid).get();
    const userData = userSnap.data() || {};
    const subObj =
      userData.subscription && typeof userData.subscription === 'object'
        ? (userData.subscription as Record<string, unknown>)
        : {};

    const providerCustomerId = String(
      subObj.providerCustomerId ||
        userData.providerCustomerId ||
        userData.paddleCustomerId ||
        '',
    ).trim();

    if (!providerCustomerId) {
      return sendJson(res, 404, {
        error: 'No active Paddle billing profile found for this account.',
      });
    }

    const providerSubscriptionId = String(
      subObj.providerSubscriptionId ||
        userData.providerSubscriptionId ||
        userData.paddleSubscriptionId ||
        '',
    ).trim();
    const subscriptionStatus = String(
      subObj.status || userData.subscriptionStatus || '',
    )
      .trim()
      .toLowerCase();

    const activePortalSubStatuses = new Set(['active', 'trialing', 'past_due']);
    const includeSubscriptionId =
      Boolean(providerSubscriptionId) &&
      activePortalSubStatuses.has(subscriptionStatus);

    const baseUrl = getPaddleApiBaseUrl();
    const paddleRes = await fetch(
      `${baseUrl}/customers/${encodeURIComponent(providerCustomerId)}/portal-sessions`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(
          includeSubscriptionId
            ? { subscription_ids: [providerSubscriptionId] }
            : {},
        ),
      },
    );

    const paddleJson = (await paddleRes.json().catch(() => ({}))) as {
      data?: { urls?: { general?: { overview?: string } } };
      error?: {
        detail?: string;
        errors?: Array<{ detail?: string; message?: string }>;
      };
    };

    if (!paddleRes.ok) {
      console.error('[Paddle Portal] Paddle API error:', {
        status: paddleRes.status,
        error: paddleJson.error ?? null,
      });
      if (paddleRes.status === 404) {
        return sendJson(res, 404, {
          error: 'No active Paddle billing profile found for this account.',
        });
      }
      if (paddleRes.status >= 400 && paddleRes.status < 500) {
        return sendJson(res, paddleRes.status, {
          error: 'Unable to open billing portal for this account.',
        });
      }
      return sendJson(res, 502, {
        error: 'Billing provider is temporarily unavailable.',
      });
    }

    const url = paddleJson.data?.urls?.general?.overview;
    if (!url) {
      console.error('[Paddle Portal] Paddle response missing portal URL.');
      return sendJson(res, 500, {
        error: 'Unable to create billing portal session.',
      });
    }

    return sendJson(res, 200, { url });
  } catch (err) {
    console.error('[Paddle Portal] Error creating portal session:', err);
    if (isAuthError(err)) {
      return sendJson(res, 401, {
        error: 'Authentication required. Please sign in again.',
      });
    }
    return sendJson(res, 500, { error: 'Internal server error.' });
  }
}

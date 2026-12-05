import type { IncomingMessage, ServerResponse } from 'node:http';
import { getAdminDb, verifyFirebaseBearerToken } from './_lib/firebaseAdmin.js';

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

function getPaddleApiBaseUrl(): string {
  const envRaw = String(
    process.env.PADDLE_ENV || process.env.VITE_PADDLE_ENV || 'sandbox',
  )
    .trim()
    .toLowerCase();
  return envRaw === 'production' || envRaw === 'live'
    ? 'https://api.paddle.com'
    : 'https://sandbox-api.paddle.com';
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
      return sendJson(res, 500, {
        error: 'Missing PADDLE_API_KEY environment variable.',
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
      const detail =
        paddleJson.error?.errors?.[0]?.detail ||
        paddleJson.error?.errors?.[0]?.message ||
        paddleJson.error?.detail ||
        `Paddle API error (HTTP ${paddleRes.status}).`;
      return sendJson(res, paddleRes.status >= 400 && paddleRes.status < 500 ? paddleRes.status : 502, {
        error: detail,
      });
    }

    const url = paddleJson.data?.urls?.general?.overview;
    if (!url) {
      return sendJson(res, 500, {
        error: 'Paddle did not return a customer portal URL.',
      });
    }

    return sendJson(res, 200, { url });
  } catch (err) {
    console.error('[Paddle Portal] Error creating portal session:', err);
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'Failed to create Paddle portal session.';
    const status =
      message.toLowerCase().includes('token') ||
      message.toLowerCase().includes('authorization')
        ? 401
        : 500;
    return sendJson(res, status, { error: message });
  }
}

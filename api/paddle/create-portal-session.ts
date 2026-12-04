import type { IncomingMessage, ServerResponse } from 'node:http';
import { getAdminDb, verifyFirebaseBearerToken } from '../_lib/firebaseAdmin.js';
import { getPaddleClient } from '../_lib/paddleConfig.js';

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return sendJson(res, 405, { error: 'Method not allowed' });
    }

    const decoded = await verifyFirebaseBearerToken(req);
    const firebaseUid = decoded.uid;

    const db = getAdminDb();
    const userSnap = await db.collection('users').doc(firebaseUid).get();
    const userData = userSnap.data() || {};
    const paddleCustomerId = String(userData.paddleCustomerId || '').trim();
    const paddleSubscriptionId = String(userData.paddleSubscriptionId || '').trim();
    const subscriptionStatus = String(userData.subscriptionStatus || '')
      .trim()
      .toLowerCase();

    if (!paddleCustomerId) {
      return sendJson(res, 404, {
        error: 'No active Paddle billing profile found for this account.',
      });
    }

    const activePortalSubStatuses = new Set(['active', 'trialing', 'past_due']);
    const includeSubscriptionId =
      Boolean(paddleSubscriptionId) &&
      activePortalSubStatuses.has(subscriptionStatus);

    const paddle = getPaddleClient();
    const session = includeSubscriptionId
      ? await paddle.customerPortalSessions.create(paddleCustomerId, [
          paddleSubscriptionId,
        ])
      : await paddle.customerPortalSessions.create(paddleCustomerId);

    const url = session.urls?.general?.overview;
    if (!url) {
      return sendJson(res, 500, {
        error: 'Paddle did not return a customer portal URL.',
      });
    }

    return sendJson(res, 200, { url });
  } catch (err) {
    console.error('[Paddle Portal] Error creating portal session:', err);
    const errAny = err as {
      detail?: unknown;
      message?: unknown;
      errors?: Array<{ detail?: string; message?: string }>;
    };
    const firstFieldError =
      Array.isArray(errAny?.errors) && errAny.errors[0]
        ? errAny.errors[0].detail || errAny.errors[0].message
        : undefined;
    const message =
      (typeof firstFieldError === 'string' && firstFieldError.trim()) ||
      (typeof errAny?.detail === 'string' && errAny.detail.trim()) ||
      (err instanceof Error && err.message) ||
      'Failed to create Paddle portal session.';
    const status =
      message.toLowerCase().includes('token') ||
      message.toLowerCase().includes('authorization')
        ? 401
        : 500;
    return sendJson(res, status, { error: message });
  }
}

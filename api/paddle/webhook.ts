import type { IncomingMessage, ServerResponse } from 'node:http';
import { EventName } from '@paddle/paddle-node-sdk';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '../_lib/firebaseAdmin.js';
import {
  getPaddleClient,
  normalizeCheckoutTier,
  resolveTierFromPaddlePriceId,
  TIER_SPEC,
  type CanonicalTier,
} from '../_lib/paddleConfig.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

async function readRawBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

async function resolveFirebaseUid(
  candidateUid: unknown,
  paddleCustomerId: string | null | undefined,
): Promise<string | null> {
  const cleanUid = typeof candidateUid === 'string' ? candidateUid.trim() : '';
  if (cleanUid) return cleanUid;
  const cleanCust = String(paddleCustomerId || '').trim();
  if (!cleanCust) return null;

  const db = getAdminDb();
  const snap = await db
    .collection('users')
    .where('paddleCustomerId', '==', cleanCust)
    .limit(1)
    .get();
  if (snap.empty) return null;
  return snap.docs[0].id;
}

async function syncUserSubscription(params: {
  firebaseUid: string;
  tier: CanonicalTier;
  subscriptionStatus: string;
  paddleCustomerId: string | null;
  paddleSubscriptionId: string | null;
}): Promise<void> {
  const isInactive =
    params.subscriptionStatus === 'canceled' ||
    params.subscriptionStatus === 'paused';
  const effectiveTier: CanonicalTier = isInactive ? 'starter' : params.tier;
  const spec = TIER_SPEC[effectiveTier];

  const db = getAdminDb();
  await db
    .collection('users')
    .doc(params.firebaseUid)
    .set(
      {
        plan: effectiveTier,
        tier: effectiveTier,
        planTier: effectiveTier,
        subscriptionTier: effectiveTier,
        subscriptionStatus: params.subscriptionStatus,
        maxStaffCodes: spec.maxStaffCodes,
        maxTotalDevices: spec.maxTotalDevices,
        totalDevicesAllowed: spec.maxTotalDevices,
        monthlyScanLimit: spec.monthlyScanLimit,
        ...(params.paddleCustomerId
          ? { paddleCustomerId: params.paddleCustomerId }
          : {}),
        ...(params.paddleSubscriptionId !== undefined
          ? { paddleSubscriptionId: params.paddleSubscriptionId }
          : {}),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const webhookSecret = process.env.PADDLE_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return sendJson(res, 500, {
      error: 'Missing PADDLE_WEBHOOK_SECRET environment variable.',
    });
  }

  const signatureHeader = req.headers['paddle-signature'];
  const signature = Array.isArray(signatureHeader)
    ? signatureHeader[0]
    : signatureHeader;
  if (!signature) {
    return sendJson(res, 400, { error: 'Missing paddle-signature header.' });
  }

  const paddle = getPaddleClient();
  let event: Awaited<ReturnType<typeof paddle.webhooks.unmarshal>>;
  try {
    const rawBody = await readRawBody(req);
    event = await paddle.webhooks.unmarshal(rawBody, webhookSecret, signature);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid Paddle webhook signature.';
    return sendJson(res, 400, { error: msg });
  }

  try {
    switch (event.eventType) {
      case EventName.SubscriptionActivated:
      case EventName.SubscriptionUpdated:
      case EventName.SubscriptionPastDue:
      case EventName.SubscriptionCanceled: {
        const sub = event.data as unknown as {
          id?: string;
          status?: string;
          customerId?: string | null;
          customData?: { firebaseUid?: string; tier?: string } | null;
          items?: Array<{ price?: { id?: string | null } | null }>;
        };
        const customerId = sub.customerId ? String(sub.customerId) : null;
        const firebaseUid = await resolveFirebaseUid(
          sub.customData?.firebaseUid,
          customerId,
        );
        if (!firebaseUid) break;

        const priceId = sub.items?.[0]?.price?.id || null;
        const resolvedTier =
          resolveTierFromPaddlePriceId(priceId) ||
          normalizeCheckoutTier(sub.customData?.tier);
        const status =
          event.eventType === EventName.SubscriptionCanceled
            ? 'canceled'
            : event.eventType === EventName.SubscriptionPastDue
              ? 'past_due'
              : String(sub.status || 'active');

        await syncUserSubscription({
          firebaseUid,
          tier: resolvedTier,
          subscriptionStatus: status,
          paddleCustomerId: customerId,
          paddleSubscriptionId:
            event.eventType === EventName.SubscriptionCanceled
              ? null
              : sub.id || null,
        });
        break;
      }

      case EventName.TransactionCompleted: {
        const tx = event.data as unknown as {
          customerId?: string | null;
          subscriptionId?: string | null;
          customData?: { firebaseUid?: string; tier?: string } | null;
          items?: Array<{ price?: { id?: string | null } | null }>;
        };
        const customerId = tx.customerId ? String(tx.customerId) : null;
        const firebaseUid = await resolveFirebaseUid(
          tx.customData?.firebaseUid,
          customerId,
        );
        if (!firebaseUid) break;

        const priceId = tx.items?.[0]?.price?.id || null;
        const resolvedTier =
          resolveTierFromPaddlePriceId(priceId) ||
          normalizeCheckoutTier(tx.customData?.tier);

        await syncUserSubscription({
          firebaseUid,
          tier: resolvedTier,
          subscriptionStatus: 'active',
          paddleCustomerId: customerId,
          paddleSubscriptionId: tx.subscriptionId || null,
        });
        break;
      }

      default:
        break;
    }

    return sendJson(res, 200, { received: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Paddle webhook handler failed.';
    return sendJson(res, 500, { error: msg });
  }
}

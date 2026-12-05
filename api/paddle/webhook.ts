import type { IncomingMessage, ServerResponse } from 'node:http';
import { EventName } from '@paddle/paddle-node-sdk';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '../_lib/firebaseAdmin.js';
import {
  getPaddleClient,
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
  const byLegacy = await db
    .collection('users')
    .where('paddleCustomerId', '==', cleanCust)
    .limit(1)
    .get();
  if (!byLegacy.empty) return byLegacy.docs[0].id;

  const byUnified = await db
    .collection('users')
    .where('subscription.providerCustomerId', '==', cleanCust)
    .limit(1)
    .get();
  if (!byUnified.empty) return byUnified.docs[0].id;
  return null;
}

interface PaddleSubscriptionPayload {
  id?: string;
  status?: string;
  customerId?: string | null;
  currencyCode?: string | null;
  nextBilledAt?: string | null;
  currentBillingPeriod?: { endsAt?: string | null } | null;
  scheduledChange?: { action?: string | null } | null;
  billingCycle?: { interval?: string | null } | null;
  customData?: { firebaseUid?: string } | null;
  items?: Array<{
    price?: {
      id?: string | null;
      unitPrice?: { amount?: string | number | null; currencyCode?: string | null } | null;
      billingCycle?: { interval?: string | null } | null;
    } | null;
  }>;
}

function extractPaddleSubscriptionMetadata(
  sub: PaddleSubscriptionPayload | null | undefined,
  status: string,
): {
  planAmount: number | null;
  currency: string;
  billingInterval: 'month' | 'year' | null;
  nextBillingDate: string | null;
  cancelAtPeriodEnd: boolean;
} {
  const firstPrice = sub?.items?.[0]?.price;
  const rawAmount = firstPrice?.unitPrice?.amount;
  const parsedAmount =
    rawAmount !== undefined && rawAmount !== null && String(rawAmount).trim() !== ''
      ? Number(rawAmount)
      : NaN;
  const planAmount = Number.isFinite(parsedAmount)
    ? Math.round(parsedAmount) / 100
    : null;

  const currency =
    String(sub?.currencyCode || firstPrice?.unitPrice?.currencyCode || 'USD')
      .trim()
      .toUpperCase() || 'USD';

  const rawInterval = String(
    sub?.billingCycle?.interval || firstPrice?.billingCycle?.interval || '',
  )
    .trim()
    .toLowerCase();
  const billingInterval: 'month' | 'year' | null =
    rawInterval === 'year' || rawInterval === 'yearly' || rawInterval === 'annual'
      ? 'year'
      : rawInterval === 'month' || rawInterval === 'monthly'
        ? 'month'
        : null;

  const rawNextDate = sub?.nextBilledAt || sub?.currentBillingPeriod?.endsAt || null;
  let nextBillingDate: string | null = null;
  if (rawNextDate) {
    const parsed = new Date(rawNextDate);
    if (!Number.isNaN(parsed.getTime())) {
      nextBillingDate = parsed.toISOString();
    }
  }

  const cancelAtPeriodEnd = Boolean(
    sub?.scheduledChange?.action === 'cancel' ||
      status === 'canceled' ||
      status === 'cancelled',
  );

  return {
    planAmount,
    currency,
    billingInterval,
    nextBillingDate,
    cancelAtPeriodEnd,
  };
}

async function syncUserSubscriptionIdempotent(params: {
  eventId: string;
  eventType: string;
  occurredAt: string;
  firebaseUid: string;
  tier: CanonicalTier;
  subscriptionStatus: string;
  paddleCustomerId: string | null;
  paddleSubscriptionId: string | null;
  planAmount: number | null;
  currency: string;
  billingInterval: 'month' | 'year' | null;
  nextBillingDate: string | null;
  cancelAtPeriodEnd: boolean;
}): Promise<'applied' | 'duplicate' | 'stale'> {
  const db = getAdminDb();
  const eventRef = db.collection('paddleWebhookEvents').doc(params.eventId);
  const userRef = db.collection('users').doc(params.firebaseUid);
  const parsedMs = Date.parse(params.occurredAt);
  const eventOccurredAtMs = Number.isFinite(parsedMs) ? parsedMs : Date.now();

  const isInactive =
    params.subscriptionStatus === 'canceled' ||
    params.subscriptionStatus === 'paused';
  const effectiveTier: CanonicalTier = isInactive ? 'starter' : params.tier;
  const unifiedTier = effectiveTier === 'pro' ? 'shop_pro' : effectiveTier;
  const spec = TIER_SPEC[effectiveTier];

  return db.runTransaction(async (tx) => {
    const [eventSnap, userSnap] = await Promise.all([
      tx.get(eventRef),
      tx.get(userRef),
    ]);

    if (eventSnap.exists) {
      return 'duplicate';
    }

    const existingLastMs = Number(userSnap.data()?.lastPaddleEventAtMs);
    if (Number.isFinite(existingLastMs) && eventOccurredAtMs < existingLastMs) {
      tx.set(eventRef, {
        eventId: params.eventId,
        eventType: params.eventType,
        firebaseUid: params.firebaseUid,
        occurredAt: params.occurredAt,
        occurredAtMs: eventOccurredAtMs,
        outcome: 'ignored_stale',
        processedAt: FieldValue.serverTimestamp(),
      });
      return 'stale';
    }

    tx.set(eventRef, {
      eventId: params.eventId,
      eventType: params.eventType,
      firebaseUid: params.firebaseUid,
      occurredAt: params.occurredAt,
      occurredAtMs: eventOccurredAtMs,
      outcome: 'applied',
      processedAt: FieldValue.serverTimestamp(),
    });

    tx.set(
      userRef,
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
        lastPaddleEventId: params.eventId,
        lastPaddleEventAt: params.occurredAt,
        lastPaddleEventAtMs: eventOccurredAtMs,
        subscription: {
          tier: unifiedTier,
          status: params.subscriptionStatus,
          billingProvider: 'paddle',
          planAmount: params.planAmount,
          currency: params.currency,
          billingInterval: params.billingInterval,
          nextBillingDate: params.nextBillingDate,
          cancelAtPeriodEnd: params.cancelAtPeriodEnd,
          providerCustomerId: params.paddleCustomerId,
          providerSubscriptionId: params.paddleSubscriptionId,
          updatedAt: FieldValue.serverTimestamp(),
        },
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    tx.set(
      userRef.collection('public').doc('limits'),
      {
        subscriptionTier: effectiveTier,
        tier: effectiveTier,
        maxTotalDevices: spec.maxTotalDevices,
        maxStaffCodes: spec.maxStaffCodes,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    return 'applied';
  });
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
    const msg =
      err instanceof Error ? err.message : 'Invalid Paddle webhook signature.';
    return sendJson(res, 400, { error: msg });
  }

  try {
    switch (event.eventType) {
      case EventName.SubscriptionCreated:
      case EventName.SubscriptionActivated:
      case EventName.SubscriptionUpdated:
      case EventName.SubscriptionPastDue:
      case EventName.SubscriptionCanceled: {
        const sub = event.data as unknown as PaddleSubscriptionPayload;
        const customerId = sub.customerId ? String(sub.customerId) : null;
        const firebaseUid = await resolveFirebaseUid(
          sub.customData?.firebaseUid,
          customerId,
        );
        if (!firebaseUid) {
          console.error('[Paddle Webhook] Missing firebaseUid for subscription event', {
            eventId: event.eventId,
            eventType: event.eventType,
            customerId,
            subscriptionId: sub.id || null,
          });
          return sendJson(res, 500, {
            error: 'Unable to resolve firebaseUid for Paddle subscription event.',
          });
        }

        const priceId = sub.items?.[0]?.price?.id || null;
        const resolvedTier = resolveTierFromPaddlePriceId(priceId);
        if (!resolvedTier) {
          console.error('[Paddle Webhook] Unmapped Paddle priceId', {
            eventId: event.eventId,
            eventType: event.eventType,
            priceId,
            firebaseUid,
          });
          return sendJson(res, 500, {
            error: `Unmapped Paddle priceId: ${priceId || 'missing'}`,
          });
        }

        const status =
          event.eventType === EventName.SubscriptionCanceled
            ? 'canceled'
            : event.eventType === EventName.SubscriptionPastDue
              ? 'past_due'
              : String(sub.status || 'active');

        const meta = extractPaddleSubscriptionMetadata(sub, status);
        const outcome = await syncUserSubscriptionIdempotent({
          eventId: event.eventId,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          firebaseUid,
          tier: resolvedTier,
          subscriptionStatus: status,
          paddleCustomerId: customerId,
          paddleSubscriptionId:
            event.eventType === EventName.SubscriptionCanceled
              ? null
              : sub.id || null,
          ...meta,
        });
        return sendJson(res, 200, { received: true, outcome });
      }

      case EventName.TransactionCompleted: {
        const tx = event.data as unknown as {
          customerId?: string | null;
          subscriptionId?: string | null;
          customData?: { firebaseUid?: string } | null;
          items?: Array<{ price?: { id?: string | null } | null }>;
        };
        const customerId = tx.customerId ? String(tx.customerId) : null;
        const firebaseUid = await resolveFirebaseUid(
          tx.customData?.firebaseUid,
          customerId,
        );
        if (!firebaseUid) {
          console.error('[Paddle Webhook] Missing firebaseUid for transaction.completed', {
            eventId: event.eventId,
            eventType: event.eventType,
            customerId,
            subscriptionId: tx.subscriptionId || null,
          });
          return sendJson(res, 500, {
            error: 'Unable to resolve firebaseUid for Paddle transaction event.',
          });
        }

        let priceId = tx.items?.[0]?.price?.id || null;
        let confirmedStatus = 'completed';
        let liveSubPayload: PaddleSubscriptionPayload | null = null;
        if (tx.subscriptionId) {
          const liveSub = await paddle.subscriptions.get(tx.subscriptionId);
          liveSubPayload = liveSub as unknown as PaddleSubscriptionPayload;
          confirmedStatus = String(liveSub.status || 'active');
          priceId = priceId || liveSub.items?.[0]?.price?.id || null;
        }

        const resolvedTier = resolveTierFromPaddlePriceId(priceId);
        if (!resolvedTier) {
          console.error('[Paddle Webhook] Unmapped Paddle priceId on transaction.completed', {
            eventId: event.eventId,
            eventType: event.eventType,
            priceId,
            firebaseUid,
          });
          return sendJson(res, 500, {
            error: `Unmapped Paddle priceId: ${priceId || 'missing'}`,
          });
        }

        // Only update entitlement if transaction is tied to an active/trialing subscription
        // (or non-subscription purchase), avoiding overwriting past_due/canceled states.
        if (tx.subscriptionId && confirmedStatus !== 'active' && confirmedStatus !== 'trialing') {
          return sendJson(res, 200, {
            received: true,
            outcome: 'deferred_to_subscription_status',
            subscriptionStatus: confirmedStatus,
          });
        }

        const finalStatus = tx.subscriptionId ? confirmedStatus : 'active';
        const txMeta = extractPaddleSubscriptionMetadata(
          liveSubPayload || (tx as unknown as PaddleSubscriptionPayload),
          finalStatus,
        );
        const outcome = await syncUserSubscriptionIdempotent({
          eventId: event.eventId,
          eventType: event.eventType,
          occurredAt: event.occurredAt,
          firebaseUid,
          tier: resolvedTier,
          subscriptionStatus: finalStatus,
          paddleCustomerId: customerId,
          paddleSubscriptionId: tx.subscriptionId || null,
          ...txMeta,
        });
        return sendJson(res, 200, { received: true, outcome });
      }

      default:
        return sendJson(res, 200, { received: true, ignored: event.eventType });
    }
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Paddle webhook handler failed.';
    return sendJson(res, 500, { error: msg });
  }
}

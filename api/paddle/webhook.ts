import type { IncomingMessage, ServerResponse } from 'node:http';
import { EventName } from '@paddle/paddle-node-sdk';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminDb } from '../_lib/firebaseAdmin.js';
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

const CUSTOMER_BINDINGS_COLLECTION = 'paddleCustomerBindings';

interface ResolvedFirebaseUidResult {
  uid: string | null;
  conflict?: boolean;
  boundUid?: string | null;
}

async function resolveFirebaseUid(
  candidateUid: unknown,
  paddleCustomerId: string | null | undefined,
): Promise<ResolvedFirebaseUidResult> {
  const cleanUid = typeof candidateUid === 'string' ? candidateUid.trim() : '';
  const cleanCust = String(paddleCustomerId || '').trim();
  const db = getAdminDb();

  // Always check authoritative paddleCustomerId -> firebaseUid bindings BEFORE
  // trusting client-supplied checkout customData.firebaseUid.
  if (cleanCust) {
    let boundUid: string | null = null;
    const bindingSnap = await db
      .collection(CUSTOMER_BINDINGS_COLLECTION)
      .doc(cleanCust)
      .get();
    if (bindingSnap.exists) {
      const fromBinding = String(bindingSnap.data()?.firebaseUid || '').trim();
      if (fromBinding) boundUid = fromBinding;
    }

    if (!boundUid) {
      const byLegacy = await db
        .collection('users')
        .where('paddleCustomerId', '==', cleanCust)
        .limit(1)
        .get();
      if (!byLegacy.empty) boundUid = byLegacy.docs[0].id;
    }

    if (!boundUid) {
      const byUnified = await db
        .collection('users')
        .where('subscription.providerCustomerId', '==', cleanCust)
        .limit(1)
        .get();
      if (!byUnified.empty) boundUid = byUnified.docs[0].id;
    }

    if (boundUid) {
      if (cleanUid && cleanUid !== boundUid) {
        return { uid: null, conflict: true, boundUid };
      }
      return { uid: boundUid };
    }
  }

  if (!cleanUid) return { uid: null };

  // Reject forged/non-existent UIDs supplied in checkout metadata.
  try {
    await getAdminAuth().getUser(cleanUid);
  } catch {
    return { uid: null };
  }

  return { uid: cleanUid };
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
}): Promise<'applied' | 'duplicate' | 'stale' | 'mismatch'> {
  const db = getAdminDb();
  const eventRef = db.collection('paddleWebhookEvents').doc(params.eventId);
  const userRef = db.collection('users').doc(params.firebaseUid);
  const cleanCustomerId = String(params.paddleCustomerId || '').trim();
  const bindingRef = cleanCustomerId
    ? db.collection(CUSTOMER_BINDINGS_COLLECTION).doc(cleanCustomerId)
    : null;
  const parsedMs = Date.parse(params.occurredAt);
  const eventOccurredAtMs = Number.isFinite(parsedMs) ? parsedMs : Date.now();

  const isInactive =
    params.subscriptionStatus === 'canceled' ||
    params.subscriptionStatus === 'paused';
  const effectiveTier: CanonicalTier = isInactive ? 'starter' : params.tier;
  const unifiedTier = effectiveTier === 'pro' ? 'shop_pro' : effectiveTier;
  const spec = TIER_SPEC[effectiveTier];

  return db.runTransaction(async (tx) => {
    const [eventSnap, userSnap, bindingSnap] = await Promise.all([
      tx.get(eventRef),
      tx.get(userRef),
      bindingRef ? tx.get(bindingRef) : Promise.resolve(null),
    ]);

    if (eventSnap.exists) {
      return 'duplicate';
    }

    // Enforce strict 1:1 binding between paddleCustomerId and firebaseUid so
    // tampered checkout metadata cannot reassign or overwrite another account.
    if (bindingSnap && bindingSnap.exists) {
      const boundUid = String(bindingSnap.data()?.firebaseUid || '').trim();
      if (boundUid && boundUid !== params.firebaseUid) {
        tx.set(eventRef, {
          eventId: params.eventId,
          eventType: params.eventType,
          firebaseUid: params.firebaseUid,
          boundUid,
          paddleCustomerId: cleanCustomerId,
          occurredAt: params.occurredAt,
          occurredAtMs: eventOccurredAtMs,
          outcome: 'rejected_customer_mismatch',
          processedAt: FieldValue.serverTimestamp(),
        });
        return 'mismatch';
      }
    }

    const existingUserData = (userSnap.data() || {}) as Record<string, unknown>;
    const existingSub =
      existingUserData.subscription && typeof existingUserData.subscription === 'object'
        ? (existingUserData.subscription as Record<string, unknown>)
        : {};
    const existingCustomerId = String(
      existingUserData.paddleCustomerId ||
        existingSub.providerCustomerId ||
        existingUserData.providerCustomerId ||
        '',
    ).trim();
    if (cleanCustomerId && existingCustomerId && existingCustomerId !== cleanCustomerId) {
      tx.set(eventRef, {
        eventId: params.eventId,
        eventType: params.eventType,
        firebaseUid: params.firebaseUid,
        existingCustomerId,
        paddleCustomerId: cleanCustomerId,
        occurredAt: params.occurredAt,
        occurredAtMs: eventOccurredAtMs,
        outcome: 'rejected_user_customer_mismatch',
        processedAt: FieldValue.serverTimestamp(),
      });
      return 'mismatch';
    }

    const existingLastMs = Number(existingUserData.lastPaddleEventAtMs);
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

    if (bindingRef && (!bindingSnap || !bindingSnap.exists)) {
      tx.set(bindingRef, {
        paddleCustomerId: cleanCustomerId,
        firebaseUid: params.firebaseUid,
        eventId: params.eventId,
        boundAt: FieldValue.serverTimestamp(),
      });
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
    console.error('[Paddle Webhook] Missing PADDLE_WEBHOOK_SECRET environment variable.');
    return sendJson(res, 500, {
      error: 'Webhook configuration error.',
    });
  }

  const signatureHeader = req.headers['paddle-signature'];
  const signature = Array.isArray(signatureHeader)
    ? signatureHeader[0]
    : signatureHeader;
  if (!signature) {
    return sendJson(res, 400, { error: 'Missing paddle-signature header.' });
  }

  let paddle: ReturnType<typeof getPaddleClient>;
  try {
    paddle = getPaddleClient();
  } catch (cfgErr) {
    console.error('[Paddle Webhook] Failed to initialize Paddle client:', cfgErr);
    return sendJson(res, 500, { error: 'Webhook configuration error.' });
  }

  let event: Awaited<ReturnType<typeof paddle.webhooks.unmarshal>>;
  try {
    const rawBody = await readRawBody(req);
    event = await paddle.webhooks.unmarshal(rawBody, webhookSecret, signature);
  } catch (err) {
    console.warn('[Paddle Webhook] Signature verification failed:', err);
    return sendJson(res, 400, { error: 'Invalid webhook signature.' });
  }

  try {
    switch (event.eventType) {
      case EventName.SubscriptionCreated:
      case EventName.SubscriptionActivated:
      case EventName.SubscriptionUpdated:
      case EventName.SubscriptionPastDue:
      case EventName.SubscriptionPaused:
      case EventName.SubscriptionCanceled: {
        const sub = event.data as unknown as PaddleSubscriptionPayload;
        const customerId = sub.customerId ? String(sub.customerId) : null;
        const uidResolution = await resolveFirebaseUid(
          sub.customData?.firebaseUid,
          customerId,
        );
        if (uidResolution.conflict) {
          console.error('[Paddle Webhook] Customer UID binding mismatch on subscription event', {
            eventId: event.eventId,
            eventType: event.eventType,
            customerId,
            boundUid: uidResolution.boundUid,
          });
          return sendJson(res, 200, { received: true, outcome: 'rejected_customer_mismatch' });
        }
        const firebaseUid = uidResolution.uid;
        if (!firebaseUid) {
          console.error('[Paddle Webhook] Missing firebaseUid for subscription event', {
            eventId: event.eventId,
            eventType: event.eventType,
            customerId,
            subscriptionId: sub.id || null,
          });
          return sendJson(res, 500, {
            error: 'Unable to process subscription event.',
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
            error: 'Unable to process subscription event.',
          });
        }

        const status =
          event.eventType === EventName.SubscriptionCanceled
            ? 'canceled'
            : event.eventType === EventName.SubscriptionPaused
              ? 'paused'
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
        const uidResolution = await resolveFirebaseUid(
          tx.customData?.firebaseUid,
          customerId,
        );
        if (uidResolution.conflict) {
          console.error('[Paddle Webhook] Customer UID binding mismatch on transaction.completed', {
            eventId: event.eventId,
            eventType: event.eventType,
            customerId,
            boundUid: uidResolution.boundUid,
          });
          return sendJson(res, 200, { received: true, outcome: 'rejected_customer_mismatch' });
        }
        const firebaseUid = uidResolution.uid;
        if (!firebaseUid) {
          console.error('[Paddle Webhook] Missing firebaseUid for transaction.completed', {
            eventId: event.eventId,
            eventType: event.eventType,
            customerId,
            subscriptionId: tx.subscriptionId || null,
          });
          return sendJson(res, 500, {
            error: 'Unable to process transaction event.',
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
            error: 'Unable to process transaction event.',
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
    console.error('[Paddle Webhook] Unhandled error:', err);
    return sendJson(res, 500, { error: 'Internal server error.' });
  }
}
